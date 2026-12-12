import { flightClock } from './clock.ts';
import { LENGTH } from './motion.ts';
import type { createWorld } from './world.ts';

export function mountOrbit() {
  const root = document.getElementById('orbit')!;
  if (!root) return;
  const canvas = root.querySelector('canvas')!;
  const status = document.getElementById('status')!;
  const controls = document.getElementById('controls')!;
  const start = document.getElementById('start')!;
  const play = document.getElementById('play')!;
  const sound = document.getElementById('sound')!;
  const fullscreen = document.getElementById('fullscreen')!;
  const events = new AbortController();
  const { signal } = events;
  const clock = flightClock(signal);
  const mobile = matchMedia('(pointer: coarse)').matches;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  fullscreen.hidden = !document.fullscreenEnabled || !root.requestFullscreen;
  let world: Awaited<ReturnType<typeof createWorld>> = null;
  let idle: number | undefined;
  let attempt = 0;
  let wanted = true;
  let audible = false;
  let frame = 0;
  let previous = 0;
  let sample = 0;
  let frames = 0;
  const limit = mobile ? 1200000 : 3686400;
  let budget = mobile ? 850000 : 2073600;
  let fast = 0;
  let x = 0;
  let y = 0;
  let targetX = 0;
  let targetY = 0;
  let dragged = false;
  let touch: PointerEvent | undefined;

  function reveal() {
    clearTimeout(idle);
    root.removeAttribute('data-quiet');
    if (root.dataset.state === 'playing') {
      idle = window.setTimeout(() => root.setAttribute('data-quiet', ''), 4800);
    }
  }

  function state(next: string, message = '', action = '') {
    root.dataset.state = next;
    status.textContent = message;
    start.hidden = !action;
    start.textContent = action;
    controls.hidden = next === 'loading' || !!action;
    if (next === 'ended') play.setAttribute('aria-label', 'Replay');
    else play.setAttribute('aria-label', next === 'paused' ? 'Play' : 'Pause');
    reveal();
  }

  function queue() {
    if (!frame && !document.hidden && world && !controls.hidden) frame = requestAnimationFrame(draw);
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    clock.play(false);
  }

  function resume() {
    if (!world || document.hidden || !wanted) return;
    previous = sample = performance.now();
    fast = frames = 0;
    clock.play(true);
    state('playing');
    queue();
  }

  function draw(now: number) {
    frame = 0;
    if (!world || document.hidden) return;
    const seconds = clock.time();
    const elapsed = Math.max(0, now - previous);
    previous = now;
    const smoothing = 1 - Math.exp(-elapsed / 160);
    x += (targetX - x) * smoothing;
    y += (targetY - y) * smoothing;
    if (wanted && ++frames >= 36) {
      const duration = now - sample;
      fast = duration < 660 ? fast + 1 : 0;
      if (duration > 900) budget = Math.max(320000, Math.floor(canvas.width * canvas.height * 0.73));
      if (fast === 4) {
        budget = Math.min(limit, Math.ceil(budget * 1.25));
        fast = 0;
      }
      frames = 0;
      sample = now;
    }
    const width = root.clientWidth;
    const height = root.clientHeight;
    if (width && height) world.draw(width, height, seconds, x, y, budget, reduced);
    if (wanted && seconds === LENGTH) {
      wanted = false;
      stop();
      state('ended');
    } else if (wanted || Math.abs(targetX - x) + Math.abs(targetY - y) > 0.001) queue();
  }

  async function load() {
    const id = ++attempt;
    state('loading', 'Loading');
    try {
      const { createWorld } = await import('./world.ts');
      if (signal.aborted || id !== attempt) return;
      const scene = await createWorld(canvas, signal, mobile);
      if (signal.aborted || id !== attempt) return scene?.dispose();
      if (!scene) return state('error', 'WebGL 2 is unavailable', 'Try again');
      world = scene;
      draw(performance.now());
      if (wanted) resume();
      else state(clock.time() === LENGTH ? 'ended' : 'paused');
    } catch {
      if (signal.aborted || id !== attempt) return;
      world?.dispose();
      world = null;
      state('error', 'Could not load the scene', 'Try again');
    }
  }

  function togglePlayback() {
    if (!world) {
      if (!start.hidden) void load();
      return;
    }
    if (!wanted && clock.time() === LENGTH) {
      clock.play(false, 0);
      x = y = targetX = targetY = 0;
    }
    wanted = !wanted;
    if (wanted) resume();
    else {
      stop();
      state(clock.time() === LENGTH ? 'ended' : 'paused');
    }
  }

  function toggleSound() {
    audible = !audible;
    sound.setAttribute('aria-label', audible ? 'Mute' : 'Unmute');
    void clock.sound(audible).catch(() => {
      audible = false;
      sound.setAttribute('aria-label', 'Unmute');
    });
    reveal();
  }

  function syncFullscreen() {
    fullscreen.setAttribute('aria-label', document.fullscreenElement ? 'Exit fullscreen' : 'Enter fullscreen');
    reveal();
    queue();
  }

  async function toggleFullscreen() {
    if (fullscreen.hidden || controls.hidden) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await root.requestFullscreen();
    } catch {
      syncFullscreen();
    }
  }

  function key(event: KeyboardEvent) {
    if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
    if (event.key === ' ' || event.code === 'Space') {
      if (event.target instanceof HTMLButtonElement) return;
      event.preventDefault();
      togglePlayback();
    } else if (event.key.toLowerCase() === 'm' && !controls.hidden) toggleSound();
    else if (event.key.toLowerCase() === 'f') void toggleFullscreen();
    else if (event.key === 'Escape' && wanted && !document.fullscreenElement) togglePlayback();
  }

  function look(event: PointerEvent) {
    reveal();
    if (touch && Math.hypot(event.clientX - touch.clientX, event.clientY - touch.clientY) > 6) dragged = true;
    if (reduced || controls.hidden || root.dataset.state === 'ended' || (!touch && event.pointerType !== 'mouse')) return;
    const dx = event.clientX - (touch?.clientX ?? root.clientWidth / 2);
    const dy = event.clientY - (touch?.clientY ?? root.clientHeight / 2);
    targetX = Math.max(-1, Math.min(1, 2 * dx / root.clientWidth));
    targetY = Math.max(-1, Math.min(1, -2 * dy / root.clientHeight));
    queue();
  }

  function center() {
    touch = undefined;
    if (root.dataset.state === 'ended') return;
    targetX = targetY = 0;
    queue();
  }

  const resize = new ResizeObserver(queue);
  resize.observe(root);
  window.visualViewport?.addEventListener('resize', queue, { signal });
  window.addEventListener('resize', queue, { signal });
  document.addEventListener('fullscreenchange', syncFullscreen, { signal });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else if (wanted) resume();
    else queue();
  }, { signal });
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    attempt++;
    stop();
    world?.dispose();
    world = null;
    state('loading', 'Restoring scene');
  }, { signal });
  canvas.addEventListener('webglcontextrestored', () => void load(), { signal });
  window.addEventListener('keydown', key, { signal });
  canvas.addEventListener('pointerdown', (event) => {
    dragged = false;
    if (event.pointerType !== 'mouse') touch = event;
  }, { signal });
  canvas.addEventListener('pointermove', look, { signal });
  canvas.addEventListener('pointerleave', center, { signal });
  canvas.addEventListener('pointercancel', center, { signal });
  canvas.addEventListener('pointerup', () => {
    if (touch) center();
  }, { signal });
  canvas.addEventListener('click', () => {
    if (root.dataset.state === 'ended' && !dragged) togglePlayback();
    else if (!controls.hidden && !audible && !dragged) toggleSound();
    else reveal();
  }, { signal });
  root.addEventListener('focusin', reveal, { signal });
  start.addEventListener('click', togglePlayback, { signal });
  play.addEventListener('click', togglePlayback, { signal });
  sound.addEventListener('click', toggleSound, { signal });
  fullscreen.addEventListener('click', () => void toggleFullscreen(), { signal });
  window.addEventListener('pagehide', (event) => {
    if (!event.persisted) unmount();
  }, { signal });

  function unmount() {
    events.abort();
    resize.disconnect();
    clearTimeout(idle);
    cancelAnimationFrame(frame);
    world?.dispose();
    world = null;
  }

  void load();
  return unmount;
}

const unmount = mountOrbit();
if (unmount) import.meta.hot?.dispose(unmount);
