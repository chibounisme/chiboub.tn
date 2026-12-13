import { flightClock } from './clock.ts';
import { FPS, LENGTH } from './motion.ts';
import type { createWorld } from './world.ts';

const FRAME_MS = 1000 / FPS;

export function mountOrbit() {
  const root = document.getElementById('orbit')!;
  if (!root) return;
  const canvas = root.querySelector('canvas')!;
  const curtain = document.getElementById('curtain')!;
  const status = document.getElementById('status')!;
  const download = document.getElementById('download')!;
  const controls = document.getElementById('controls')!;
  const feedback = document.getElementById('feedback')!;
  const start = document.getElementById('start')!;
  const silent = document.getElementById('silent')!;
  const play = document.getElementById('play')!;
  const sound = document.getElementById('sound')!;
  const fullscreen = document.getElementById('fullscreen')!;
  const events = new AbortController();
  const { signal } = events;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const clock = flightClock(signal, () => {
    if (soundLoad || pending === true || (audible && playback === 'playing')) interrupt('Sound interrupted.');
  });
  fullscreen.hidden = !document.fullscreenEnabled || !root.requestFullscreen;

  let world: Awaited<ReturnType<typeof createWorld>> = null;
  let sceneLoad: AbortController;
  let soundLoad: AbortController | undefined;
  let playback: 'ready' | 'playing' | 'paused' | 'ended' = 'ready';
  let pending: boolean | undefined;
  let resumeAfterSound = false;
  let audible = false;
  let stage = '';
  let sceneError = '';
  let soundError = '';
  let idle: number | undefined;
  let frame = 0;
  let resizeFrame = 0;
  let origin = 0;
  let presented = 0;
  let width = 0;
  let height = 0;
  let density = 0;
  let reduced = motion.matches;
  let supersampling = 1;
  let fallback = false;

  function reveal() {
    clearTimeout(idle);
    root.removeAttribute('data-quiet');
    if (playback === 'playing' && !reduced) {
      idle = window.setTimeout(() => root.setAttribute('data-quiet', ''), 1800);
    }
  }

  function update() {
    const active = !!world && playback !== 'ready';
    const retry = !!sceneError;
    root.dataset.state = world ? playback : 'loading';
    if (retry) root.dataset.state = 'error';
    curtain.toggleAttribute('inert', active);
    controls.hidden = !active;
    if (!active) {
      const canChoose = !retry && playback === 'ready';
      start.hidden = !canChoose && !retry;
      silent.hidden = !canChoose;
      start.toggleAttribute('data-cancel', pending === true);
      start.textContent = pending ? 'Cancel' : 'Play with sound';
      if (retry) start.textContent = 'Try again';
      silent.textContent = pending === false ? 'Cancel' : 'Play muted';
      let choice = soundError;
      if (pending !== undefined) choice = pending ? 'Will play with sound' : 'Will play muted';
      status.textContent = [choice, sceneError || stage || (soundLoad && 'Preparing sound')].filter(Boolean).join(' · ');
      return;
    }

    let action = 'Pause';
    if (playback === 'paused') action = 'Resume';
    if (playback === 'ended') action = 'Replay';
    let volume = audible ? 'Mute' : 'Unmute';
    if (soundLoad || soundError) {
      action = soundLoad ? 'Cancel' : 'Retry sound';
      volume = playback === 'ended' ? 'Replay muted' : 'Resume muted';
    }
    feedback.textContent = soundLoad ? 'Preparing sound' : soundError;
    play.setAttribute('aria-label', action);
    play.querySelector('span')!.textContent = action === 'Pause' ? '' : action;
    sound.setAttribute('aria-label', volume);
    sound.querySelector('span')!.textContent = playback === 'playing' ? '' : volume;
    reveal();
  }

  function cancelChoice() {
    soundLoad?.abort();
    soundLoad = undefined;
    pending = undefined;
  }

  function freeze(seconds = clock.time()) {
    cancelAnimationFrame(frame);
    frame = 0;
    clock.pause(seconds * FPS - presented > FPS ? presented / FPS : seconds);
  }

  function hold(seconds?: number) {
    freeze(seconds);
    if (playback === 'playing') playback = 'paused';
  }

  function interrupt(message = '') {
    hold();
    cancelChoice();
    soundError = message;
    update();
  }

  function release() {
    hold(presented / FPS);
    cancelChoice();
    cancelAnimationFrame(resizeFrame);
    resizeFrame = 0;
    sceneLoad?.abort();
    world = null;
    clearTimeout(idle);
    root.removeAttribute('data-quiet');
    soundError = '';
    download.textContent = '';
  }

  function failed(message: string) {
    const focus = controls.contains(document.activeElement) || curtain.contains(document.activeElement);
    release();
    sceneError = message;
    update();
    if (focus) start.focus({ preventScroll: true });
  }

  function measure() {
    const scale = fallback ? 0.75 : 1;
    const w = Math.round(root.clientWidth * scale);
    const h = Math.round(root.clientHeight * scale);
    if (w === width && h === height && density === devicePixelRatio && reduced === motion.matches) return false;
    width = w;
    height = h;
    supersampling = fallback || !w || !h ? 1 : Math.min(2, Math.max(1, Math.sqrt(1920 * 1080 / (w * h))));
    density = devicePixelRatio;
    reduced = motion.matches;
    return true;
  }

  function paint(index: number) {
    if (!world) return false;
    try {
      world.draw(width, height, index / FPS, supersampling, reduced);
      presented = index;
      return true;
    } catch {
      fallback = true;
      failed('Could not render the scene.');
      return false;
    }
  }

  function draw(now: number) {
    frame = 0;
    if (!world || playback !== 'playing' || document.hidden) return;
    const seconds = clock.time();
    // Filter Web Audio block jitter, resyncing after a quarter frame of drift.
    const startTime = now - seconds * 1000;
    if (Math.abs(startTime - origin) > FRAME_MS / 4) origin = startTime;
    const position = Math.max(0, now - origin) / FRAME_MS;
    const index = seconds === LENGTH ? LENGTH * FPS : Math.min(LENGTH * FPS - 1, Math.floor(position + 0.125));
    if (index - presented > FPS) {
      hold(presented / FPS);
      update();
      feedback.textContent = 'Playback paused to keep the picture in sync.';
      return;
    }
    if (index > presented && !paint(index)) return;
    if (seconds === LENGTH) {
      hold();
      playback = 'ended';
      update();
    } else frame = requestAnimationFrame(draw);
  }

  function begin() {
    if (!world || pending === undefined || soundLoad || document.hidden || resizeFrame || !width || !height) return;
    const selected = pending;
    pending = undefined;
    const opening = playback === 'ready' || playback === 'ended';
    if (playback === 'ended') {
      clock.pause(0);
      if (!paint(0)) return;
    }
    try {
      clock.play(selected);
    } catch {
      return interrupt('Sound unavailable.');
    }
    audible = selected;
    origin = performance.now() - clock.time() * 1000;
    playback = 'playing';
    if (opening) root.focus({ preventScroll: true });
    update();
    if (opening && !reduced) root.setAttribute('data-quiet', '');
    frame = requestAnimationFrame(draw);
  }

  async function choose(withSound: boolean, run = true) {
    if (document.hidden || sceneError) return;
    cancelChoice();
    hold();
    soundError = '';
    if (run) pending = withSound;
    if (withSound) {
      resumeAfterSound = run;
      const request = new AbortController();
      soundLoad = request;
      update();
      try {
        await clock.prepare(request.signal);
      } catch {
        if (!request.signal.aborted) interrupt('Sound unavailable.');
        return;
      }
      if (request.signal.aborted) return;
      soundLoad = undefined;
    }
    if (!run) audible = withSound;
    update();
    begin();
  }

  function togglePlayback() {
    if (playback === 'ready') return;
    if (playback === 'playing' || soundLoad) interrupt();
    else if (soundError) void choose(true, resumeAfterSound);
    else void choose(audible);
  }

  function toggleSound(resumeMuted = false) {
    if (soundLoad || soundError) void choose(false, resumeMuted);
    else void choose(!audible, playback === 'playing');
  }

  function report(message: string, mb?: number, compact?: boolean) {
    if (message !== stage) {
      stage = message;
      update();
    }
    const total = compact ? download.dataset.compact : download.dataset.mb;
    download.textContent = mb ? `${mb} of ${total} MB` : '';
  }

  async function load(): Promise<void> {
    sceneLoad?.abort();
    sceneLoad = new AbortController();
    const { signal } = sceneLoad;
    sceneError = '';
    stage = 'Loading coast and light';
    update();
    try {
      const { createWorld } = await import('./world.ts');
      if (signal.aborted) return;
      const scene = await createWorld(canvas, signal, (message, mb, compact) => {
        if (!signal.aborted) report(message, mb, compact);
      }, fallback);
      if (signal.aborted) return scene?.dispose();
      if (!scene) return failed('WebGL 2 is unavailable on this device.');
      signal.addEventListener('abort', () => scene.dispose(), { once: true });
      report('Finishing the first frame');
      measure();
      while (!signal.aborted) {
        if (!width || !height) {
          await new Promise(requestAnimationFrame);
          if (signal.aborted) return;
          measure();
          continue;
        }
        await scene.prime(width, height, supersampling, reduced, signal);
        if (signal.aborted || !measure()) break;
      }
      if (signal.aborted) return;
      world = scene;
      if (presented && !paint(presented)) return;
      stage = '';
      update();
      if (playback !== 'ready' && !document.hidden) root.focus({ preventScroll: true });
      begin();
    } catch {
      if (signal.aborted) return;
      if (!fallback && (stage === 'Preparing graphics' || stage === 'Finishing the first frame')) {
        fallback = true;
        return load();
      }
      failed(stage.startsWith('Loading') ? 'Could not download the scene.' : 'Could not prepare the graphics.');
    }
  }

  function reframe(force = false) {
    if (!world || document.hidden || (!measure() && !force)) return;
    if (playback === 'playing') freeze();
    if (resizeFrame || !width || !height) return;
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0;
      if (document.hidden || !width || !height || !paint(presented)) return;
      if (playback === 'playing') pending = audible;
      begin();
    });
  }

  function resize() {
    reframe();
  }

  function syncFullscreen() {
    fullscreen.setAttribute('aria-label', document.fullscreenElement ? 'Exit fullscreen' : 'Enter fullscreen');
    reveal();
    resize();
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
    if (event.key === 'Escape' && !document.fullscreenElement) return suspend();
    if (controls.hidden) return;
    if (event.key === ' ' || event.code === 'Space') {
      if (event.target instanceof HTMLButtonElement) return;
      event.preventDefault();
      togglePlayback();
    } else if (event.key.toLowerCase() === 'm') toggleSound();
    else if (event.key.toLowerCase() === 'f') void toggleFullscreen();
  }

  function suspend() {
    if (playback === 'playing' || pending !== undefined || soundLoad) interrupt();
  }

  const observer = new ResizeObserver(resize);
  observer.observe(root);
  motion.addEventListener('change', resize, { signal });
  window.visualViewport?.addEventListener('resize', resize, { signal });
  window.addEventListener('resize', resize, { signal });
  document.addEventListener('fullscreenchange', syncFullscreen, { signal });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) suspend();
    else reframe(true);
  }, { signal });
  window.addEventListener('pagehide', (event) => {
    if (event.persisted) suspend();
    else unmount();
  }, { signal });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) reframe(true);
  }, { signal });
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    fallback = true;
    failed('Graphics interrupted. Waiting for recovery.');
  }, { signal });
  canvas.addEventListener('webglcontextrestored', () => {
    if (!world) void load();
  }, { signal });

  let down: PointerEvent | undefined;
  let dragged = false;
  canvas.addEventListener('pointerdown', (event) => {
    dragged = !!down;
    down = event;
  }, { signal });
  canvas.addEventListener('pointermove', (event) => {
    if (down && Math.hypot(event.clientX - down.clientX, event.clientY - down.clientY) > 6) dragged = true;
    reveal();
  }, { signal });
  canvas.addEventListener('pointerup', () => {
    down = undefined;
  }, { signal });
  canvas.addEventListener('pointercancel', () => {
    down = undefined;
    dragged = true;
  }, { signal });
  canvas.addEventListener('click', () => {
    if (dragged || controls.hidden) return;
    root.focus({ preventScroll: true });
    togglePlayback();
  }, { signal });
  root.addEventListener('keydown', key, { signal });
  root.addEventListener('focusin', reveal, { signal });
  controls.addEventListener('pointerenter', () => clearTimeout(idle), { signal });
  controls.addEventListener('pointerleave', reveal, { signal });
  start.addEventListener('click', () => {
    if (sceneError) void load();
    else if (pending === true) interrupt();
    else void choose(true);
  }, { signal });
  silent.addEventListener('click', () => {
    if (pending === false) interrupt();
    else void choose(false);
  }, { signal });
  play.addEventListener('click', togglePlayback, { signal });
  sound.addEventListener('click', () => toggleSound(true), { signal });
  fullscreen.addEventListener('click', () => void toggleFullscreen(), { signal });

  function unmount() {
    release();
    observer.disconnect();
    events.abort();
  }

  void load();
  return unmount;
}

const unmount = mountOrbit();
if (unmount) import.meta.hot?.dispose(unmount);
