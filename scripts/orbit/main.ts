import { flightClock } from './clock.ts';
import { FPS, LENGTH } from './motion.ts';
import type { createWorld } from './world.ts';

const FRAME_MS = 1000 / FPS;

export function mountOrbit() {
  const root = document.getElementById('orbit')!;
  if (!root) return;
  const canvas = root.querySelector('canvas')!;
  const status = document.getElementById('status')!;
  const download = document.getElementById('download')!;
  const controls = document.getElementById('controls')!;
  const start = document.getElementById('start')!;
  const silent = document.getElementById('silent')!;
  const play = document.getElementById('play')!;
  const sound = document.getElementById('sound')!;
  const fullscreen = document.getElementById('fullscreen')!;
  const events = new AbortController();
  const { signal } = events;
  const clock = flightClock(signal);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  fullscreen.hidden = !document.fullscreenEnabled || !root.requestFullscreen;
  let world: Awaited<ReturnType<typeof createWorld>> = null;
  let idle: number | undefined;
  let attempt = 0;
  let wanted: boolean | undefined;
  let audible = false;
  let frame = 0;
  let previous = 0;
  let origin = 0;
  let presented = -1;
  let sample = 0;
  let frames = 0;
  let supersampling = 1;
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

  function state(next: string, message = '') {
    root.dataset.state = next;
    status.textContent = message;
    download.textContent = '';
    start.hidden = next !== 'ready' && next !== 'error';
    start.textContent = next === 'error' ? 'Try again' : 'Play with sound';
    silent.hidden = next !== 'ready' && next !== 'starting';
    controls.hidden = next !== 'playing' && next !== 'paused' && next !== 'ended';
    if (next === 'ended') play.setAttribute('aria-label', 'Replay');
    else play.setAttribute('aria-label', next === 'paused' ? 'Play' : 'Pause');
    reveal();
  }

  function queue() {
    if (!frame && !document.hidden && world) frame = requestAnimationFrame(draw);
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    clock.play(false);
  }

  function resume() {
    if (!world || document.hidden || !wanted) return;
    previous = performance.now();
    const seconds = clock.time();
    origin = previous - seconds * 1000;
    sample = Math.floor(seconds * FPS);
    fast = frames = 0;
    clock.play(true);
    state('playing');
    queue();
  }

  function draw(now: number) {
    frame = 0;
    if (!world || document.hidden) return;
    const seconds = clock.time();
    // Ignore Web Audio block jitter, resyncing after a quarter frame of drift.
    const startTime = now - seconds * 1000;
    if (!wanted || Math.abs(startTime - origin) > FRAME_MS / 4) origin = startTime;
    const position = Math.max(0, now - origin) / FRAME_MS;
    const index = seconds === LENGTH ? LENGTH * FPS : Math.min(LENGTH * FPS - 1, Math.floor(position + 0.125));
    if (wanted && index === presented) return queue();
    presented = index;
    const elapsed = Math.max(0, now - previous);
    previous = now;
    const smoothing = 1 - Math.exp(-elapsed / 160);
    x += (targetX - x) * smoothing;
    y += (targetY - y) * smoothing;
    const width = root.clientWidth;
    const height = root.clientHeight;
    if (wanted && width && height && ++frames === 12) {
      const skipped = index - sample - frames;
      fast = seconds >= 4.5 && skipped === 0 ? fast + 1 : 0;
      if (skipped >= 2) {
        supersampling = Math.max(1, supersampling - 0.25);
      } else if (fast === 6) {
        supersampling = Math.min(2, supersampling + 0.25);
        fast = 0;
      }
      frames = 0;
      sample = index;
    }
    if (width && height) world.draw(width, height, index / FPS, x, y, supersampling, reduced);
    if (wanted && seconds === LENGTH) {
      wanted = false;
      stop();
      state('ended');
    } else if (wanted || Math.abs(targetX - x) + Math.abs(targetY - y) > 0.001) queue();
  }

  async function load() {
    const id = ++attempt;
    state('loading', 'Loading the scene');
    try {
      const { createWorld } = await import('./world.ts');
      if (signal.aborted || id !== attempt) return;
      const scene = await createWorld(canvas, signal, (message, mb) => {
        if (signal.aborted || id !== attempt) return;
        if (status.textContent !== message) status.textContent = message;
        download.textContent = mb ? `${mb} MB` : '';
      });
      if (signal.aborted || id !== attempt) return scene?.dispose();
      if (!scene) return state('error', 'WebGL 2 is unavailable');
      world = scene;
      draw(performance.now());
      if (wanted === undefined) state('ready');
      else if (wanted) resume();
      else state(clock.time() === LENGTH ? 'ended' : 'paused');
    } catch {
      if (signal.aborted || id !== attempt) return;
      world?.dispose();
      world = null;
      state('error', 'Could not load the scene');
    }
  }

  async function begin(withSound: boolean) {
    const id = attempt;
    if (withSound) {
      state('starting', 'Preparing sound');
      await setSound(true);
      if (id !== attempt || signal.aborted || wanted !== undefined) return;
      if (!audible) return state('ready', 'Sound unavailable. Try again or play muted.');
    } else if (audible) void setSound(false);
    wanted = true;
    resume();
  }

  function togglePlayback() {
    if (!world) {
      if (!start.hidden) void load();
      return;
    }
    if (wanted === undefined) {
      if (root.dataset.state === 'ready') void begin(true);
      return;
    }
    if (!wanted && clock.time() === LENGTH) {
      clock.play(false, 0);
      supersampling = 1;
      x = y = targetX = targetY = 0;
    }
    wanted = !wanted;
    if (wanted) resume();
    else {
      stop();
      state(clock.time() === LENGTH ? 'ended' : 'paused');
    }
  }

  async function setSound(enabled: boolean) {
    audible = enabled;
    sound.setAttribute('aria-label', audible ? 'Mute' : 'Unmute');
    await clock.sound(audible).catch(() => {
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
    } else if (event.key.toLowerCase() === 'm' && !controls.hidden) void setSound(!audible);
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
    if (wanted === undefined && audible) void setSound(false);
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
    else reveal();
  }, { signal });
  root.addEventListener('focusin', reveal, { signal });
  start.addEventListener('click', togglePlayback, { signal });
  silent.addEventListener('click', () => void begin(false), { signal });
  play.addEventListener('click', togglePlayback, { signal });
  sound.addEventListener('click', () => void setSound(!audible), { signal });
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
