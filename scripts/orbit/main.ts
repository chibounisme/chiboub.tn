import './orbit.css';
import { type Anchor, type Device, Cadence, LENGTH, OPTICS, OUTRO, ease, filmSource, fit, opacity, phase, pose, preferLite } from './motion.ts';
import { findAnchor } from './paper.ts';
import type { createWorld } from './world.ts';

const playLabel = 'Play Reverse Tide, a one-minute film with sound, camera motion and lightning';

type Stage = {
  video: HTMLVideoElement;
  canvas: HTMLCanvasElement;
  world: ReturnType<typeof createWorld>;
  source: string;
  layout: string;
};

function layoutKey() {
  return [window.innerWidth, window.innerHeight, window.devicePixelRatio, window.scrollX, window.scrollY].join('/');
}

function lightDevice() {
  return preferLite(navigator, matchMedia('(pointer:coarse)').matches);
}

function sourceFor(lite: boolean) {
  return filmSource(window.innerWidth, window.innerHeight, lite);
}

function stageFilm(): Stage {
  const video = document.createElement('video');
  video.playsInline = true;
  video.controls = false;
  video.disablePictureInPicture = true;
  video.disableRemotePlayback = true;
  video.preload = 'metadata';
  try {
    video.muted = localStorage.getItem('orbit.mute') === '1';
  } catch { /* Optional preference. */ }
  const canvas = document.createElement('canvas');
  canvas.hidden = true;
  return { video, canvas, world: null, source: '', layout: '' };
}

function discard(stage: Stage) {
  stage.video.pause();
  stage.video.removeAttribute('src');
  stage.video.load();
  stage.world?.dispose();
  stage.world = null;
}

function livePaper(page: HTMLElement, screen: HTMLElement, origin: Anchor) {
  const { transform, transformOrigin, willChange } = page.style;
  const rect = page.getBoundingClientRect();
  const pivot = (origin.x - rect.left) + 'px ' + (origin.y - rect.top) + 'px';
  let moving = false;
  return function move(p?: ReturnType<typeof pose>, light = 0) {
    if (!p) {
      if (moving) {
        Object.assign(page.style, { transform, transformOrigin, willChange });
        screen.style.removeProperty('--light');
        screen.style.removeProperty('--aim');
      }
      moving = false;
      return;
    }
    if (!moving) {
      page.style.transformOrigin = pivot;
      page.style.willChange = 'transform';
      moving = true;
    }
    const top = window.innerHeight - p.y;
    const x = p.x - origin.x;
    const y = top - origin.y;
    const zoom = p.zoom <= 16 ? p.zoom : 16 + 58 * (1 - Math.exp((16 - p.zoom) / 58));
    page.style.transform = `translate3d(${x}px,${y}px,0) perspective(${p.focal}px) rotateX(${-p.pitch}rad) rotateY(${p.yaw}rad) rotateZ(${-p.roll}rad) scale(${zoom})`;
    screen.style.setProperty('--light', String(light));
    screen.style.setProperty('--aim', `translate3d(${p.x - 45}px,${top - 45}px,0) rotate(-5deg)`);
  };
}

function openFilm(trigger: HTMLButtonElement, stage: Stage, initial: Anchor, finished: () => void) {
  const page = document.querySelector<HTMLElement>('body > div')!;
  const root = document.documentElement;
  const saved = { x: window.scrollX, y: window.scrollY, focus: document.activeElement };
  const events = new AbortController();
  const options = { signal: events.signal };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const screen = document.createElement('div');
  const { video, canvas } = stage;
  screen.id = 'tide-film';
  screen.setAttribute('role', 'dialog');
  screen.setAttribute('aria-modal', 'true');
  screen.setAttribute('aria-keyshortcuts', 'Space M Escape');
  screen.setAttribute('aria-label', 'Reverse Tide. Space to pause or resume, M for sound, Escape or tap to exit.');
  screen.tabIndex = -1;
  video.preload = 'auto';
  let world = !reduced.matches && stage.layout === layoutKey() ? stage.world : null;
  if (!world) stage.world?.cancel();
  let origin: Anchor | null = world?.anchor ?? initial;
  const movePaper = livePaper(page, screen, origin);
  page.inert = true;
  root.dataset.tideFilm = window.innerWidth > root.clientWidth ? 'gutter' : 'full';
  const sound = document.createElement('button');
  sound.type = 'button';
  sound.hidden = !video.muted;
  sound.textContent = 'Turn on sound';
  screen.append(video, canvas, sound);
  document.body.append(screen);

  let closed = false;
  let wanted = true;
  const byPresentation = typeof video.requestVideoFrameCallback === 'function' && typeof video.cancelVideoFrameCallback === 'function';
  let recovering = false;
  let cadence: Cadence;
  let lastTime = -1;
  let timer: number | undefined, watchdog: number | undefined, mediaFrame: number | undefined;
  let raf = 0;
  let attempt = 0;
  let onLite = false;

  function frameVideo() {
    // Keep the decoder and audio clock alive through rotations.
    const mode = fit(window.innerWidth, window.innerHeight, video.videoWidth, video.videoHeight);
    video.style.objectFit = mode;
    video.style.backgroundColor = mode === 'contain' ? 'black' : 'transparent';
  }

  function cancelFrame() {
    cancelAnimationFrame(raf);
    clearTimeout(timer);
    recovering = false;
    if (mediaFrame !== undefined) {
      video.cancelVideoFrameCallback(mediaFrame);
      mediaFrame = undefined;
    }
  }

  function release() {
    if (world && !world.ready) world.cancel();
    world = null;
    canvas.hidden = true;
    movePaper();
  }

  function clearClip() {
    if (video.style.clipPath) video.style.clipPath = '';
    if (video.style.transform) video.style.transform = '';
  }

  function stop(failed = false) {
    if (closed) return;
    closed = true;
    events.abort();
    cancelFrame();
    clearTimeout(watchdog);
    release();
    discard(stage);
    screen.remove();
    delete root.dataset.tideFilm;
    page.inert = false;
    if (saved.focus instanceof HTMLElement && saved.focus.isConnected) saved.focus.focus({ preventScroll: true });
    if (saved.x !== window.scrollX || saved.y !== window.scrollY) {
      window.scrollTo({ left: saved.x, top: saved.y, behavior: 'instant' });
    }
    if (failed) trigger.setAttribute('aria-label', 'Film unavailable. Retry playback.');
    finished();
  }

  function display(t: number, duration: number, progress: number) {
    if (progress === 0) {
      clearClip();
      movePaper();
      canvas.hidden = true;
      video.style.opacity = '0';
      return;
    }
    if (progress === 1) {
      canvas.hidden = true;
      clearClip();
      movePaper();
      video.style.opacity = '1';
      return;
    }
    const alpha = opacity(progress);
    if (world) {
      try {
        if (origin && alpha.paper < 1) {
          movePaper(pose(progress, window.innerWidth, window.innerHeight, origin), 0.62);
          if (alpha.paper === 0) {
            canvas.hidden = true;
            video.style.opacity = '0';
            return;
          }
        } else movePaper();
        if (world.ready && world.draw(progress, t > duration / 2, cadence.slow)) {
          if (video.style.opacity !== String(alpha.video)) video.style.opacity = String(alpha.video);
          if (canvas.hidden) canvas.hidden = false;
          const glass = String(alpha.canvas * alpha.paper);
          if (canvas.style.opacity !== glass) canvas.style.opacity = glass;
          return;
        }
      } catch {
        // The native video can continue if the GPU or the page texture fails.
      }
      release();
    }
    if (origin && !reduced.matches && progress * OPTICS < 1.54) {
      const { innerWidth: w, innerHeight: h } = window;
      const p = pose(progress, w, h, origin);
      movePaper(p, 0.63 + 0.37 * ease(0.15, 0.67, p.t));
      const r = p.radius;
      const zoom = 1 - 0.96 * Math.max(0, 1 - 2 * r / Math.min(w, h)) ** 2;
      video.style.transform = `translate3d(${p.x - w / 2}px,${h / 2 - p.y}px,0) scale(${zoom})`;
      video.style.clipPath = `circle(${r / zoom}px at 50% 50%)`;
      video.style.opacity = String(ease(0.08, 0.86, p.t));
    } else {
      clearClip();
      movePaper();
      video.style.opacity = String(ease(0, reduced.matches ? 0.15 : 0.68, progress));
    }
  }

  function presented(_: number, frame: VideoFrameCallbackMetadata) {
    mediaFrame = undefined;
    clearTimeout(timer);
    recovering = false;
    tick(frame);
  }

  function tick(frame?: VideoFrameCallbackMetadata) {
    cancelAnimationFrame(raf);
    if (closed || document.hidden || video.readyState < 2) return cancelFrame();
    const t = Math.max(lastTime, frame?.mediaTime ?? video.currentTime);
    const duration = Number.isFinite(video.duration) ? video.duration : LENGTH;
    const progress = phase(t, duration);
    if (lastTime !== t && (cadence.sample(t, frame?.presentedFrames) || progress === 0 || progress === 1)) {
      display(t, duration, progress);
      lastTime = t;
    }
    if (video.paused || video.ended || !wanted || (progress === 0 && t > 0)) return cancelFrame();
    const untilExit = duration - OUTRO - t;
    if (progress === 1 && untilExit > 0.18) {
      // The native compositor owns every frame between the two transitions.
      cancelFrame();
      cadence = new Cadence(cadence.fps);
      timer = window.setTimeout(tick, (untilExit - 0.13) * 1000);
      return;
    }
    if (byPresentation && mediaFrame === undefined) {
      clearTimeout(timer);
      mediaFrame = video.requestVideoFrameCallback(presented);
      // Some compositors suspend presentation callbacks at zero opacity.
      // Leave that callback armed so the first real frame takes over again.
      timer = window.setTimeout(() => {
        recovering = true;
        tick();
      }, 2200 / cadence.fps);
    }
    if (!byPresentation || recovering) raf = requestAnimationFrame(() => tick());
  }

  function invalidate() {
    frameVideo();
    cadence = new Cadence(cadence.fps);
    lastTime = -1;
    tick();
  }

  function fallback() {
    release();
    invalidate();
  }

  function watchBuffer() {
    clearTimeout(watchdog);
    if (video.readyState >= 3 || !wanted || document.hidden) return;
    watchdog = window.setTimeout(() => {
      if (video.readyState < 3 && !document.hidden && wanted) nextSource();
    }, 18000);
  }

  function play() {
    if (closed || !wanted || document.hidden) return;
    const id = attempt;
    watchBuffer();
    video.play().catch((error: unknown) => {
      if (closed || !wanted || document.hidden || id !== attempt) return;
      if (error instanceof DOMException && error.name === 'NotAllowedError' && !video.muted) {
        video.muted = true;
        sound.hidden = false;
        play();
      } else {
        nextSource();
      }
    });
  }

  function nextSource() {
    if (closed) return;
    if (onLite) return stop(true);
    onLite = attempt > 0 || lightDevice();
    attempt++;
    const resumeAt = Math.max(0, lastTime, video.currentTime || 0);
    cancelFrame();
    cadence = new Cadence(onLite ? 30 : 60);
    lastTime = -1;
    clearTimeout(watchdog);
    const source = sourceFor(onLite);
    if (source !== stage.source || video.error) video.src = source;
    else if (video.readyState >= 1) frameVideo();
    stage.source = source;
    if (resumeAt > 0) video.currentTime = resumeAt;
    play();
  }

  function pause() {
    attempt++;
    clearTimeout(watchdog);
    video.pause();
    cancelFrame();
    cadence = new Cadence(cadence.fps);
  }

  function mute(muted: boolean) {
    video.muted = muted;
    sound.hidden = !muted;
    try {
      localStorage.setItem('orbit.mute', muted ? '1' : '0');
    } catch { /* Optional preference. */ }
  }

  function key(e: KeyboardEvent) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.code === 'Space' || e.key === ' ') {
      if (e.target === sound) return;
      e.preventDefault();
      if (e.repeat) return;
      wanted = !wanted;
      if (wanted) play();
      else pause();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      stop();
    } else if (e.key.toLowerCase() === 'm' && !e.repeat) {
      e.preventDefault();
      mute(!video.muted);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      if (!sound.hidden) sound.focus({ preventScroll: true });
    }
  }

  video.addEventListener('error', () => {
    if (video.error) nextSource();
  }, options);
  video.addEventListener('ended', () => stop(), options);
  video.addEventListener('waiting', watchBuffer, options);
  video.addEventListener('loadedmetadata', frameVideo, options);
  video.addEventListener('loadeddata', () => tick(), options);
  video.addEventListener('playing', () => {
    clearTimeout(watchdog);
    tick();
  }, options);
  video.addEventListener('seeked', invalidate, options);
  video.addEventListener('timeupdate', () => {
    if (video.paused || (mediaFrame === undefined && canvas.hidden && video.duration - video.currentTime < OUTRO + 0.3)) tick();
  }, options);
  sound.addEventListener('click', (event) => {
    event.stopPropagation();
    mute(false);
    screen.focus({ preventScroll: true });
    if (wanted && video.paused) play();
  }, options);
  screen.addEventListener('click', () => stop(), options);
  window.addEventListener('resize', () => {
    if (stage.layout !== layoutKey()) {
      origin = null;
      release();
    }
    invalidate();
  }, options);
  window.addEventListener('pagehide', () => stop(), options);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
    else if (wanted) play();
    else invalidate();
  }, options);
  reduced.addEventListener('change', fallback, options);
  canvas.addEventListener('webglcontextlost', fallback, options);
  nextSource();
  screen.focus({ preventScroll: true });
  return { stop, key };
}

export function mountPortal(buildWorld?: typeof createWorld) {
  const intro = document.querySelector('article > header > p:last-of-type');
  if (!intro) return;
  const events = new AbortController();
  const options = { signal: events.signal };
  const trigger = document.createElement('button');
  trigger.id = 'tide-glint';
  trigger.type = 'button';
  trigger.setAttribute('aria-keyshortcuts', 'Space');
  trigger.setAttribute('aria-label', playLabel);
  document.body.append(trigger);

  const device: Device = navigator;
  let player: ReturnType<typeof openFilm> | null = null;
  let stage: Stage | null = null;
  let cancelIdle: (() => void) | undefined;
  let debounce: number | undefined;
  let anchor: Anchor;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  function prepareMedia() {
    if (player || document.hidden || device.connection?.saveData) return;
    stage ??= stageFilm();
    const source = sourceFor(lightDevice());
    if (source === stage.source) return;
    stage.video.src = source;
    stage.source = source;
  }

  async function prepareScene() {
    cancelIdle = undefined;
    if (player || document.hidden || reduced.matches || events.signal.aborted) return;
    const next = stage ??= stageFilm();
    const key = layoutKey();
    if (next.layout === key) return;
    next.layout = key;
    try {
      const create = buildWorld ?? (await import('./world.ts')).createWorld;
      if (stage !== next || next.layout !== key) return;
      next.world ??= create(next.canvas, next.video);
      await next.world?.prepare();
    } catch {
      next.world?.dispose();
      next.world = null;
    }
  }

  function cancelPreparation() {
    clearTimeout(debounce);
    cancelIdle?.();
    cancelIdle = undefined;
  }

  function schedule() {
    cancelPreparation();
    if (player || document.hidden || reduced.matches || events.signal.aborted) return;
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(() => void prepareScene(), { timeout: 160 });
      cancelIdle = () => window.cancelIdleCallback(id);
    } else {
      const id = window.setTimeout(() => void prepareScene(), 16);
      cancelIdle = () => clearTimeout(id);
    }
  }

  function moved() {
    if (player || document.hidden || reduced.matches) return;
    cancelPreparation();
    debounce = window.setTimeout(schedule, 140);
  }

  function resetStage() {
    cancelPreparation();
    if (stage) discard(stage);
    stage = null;
  }

  function pin() {
    if (player) return;
    const a = findAnchor(window.innerWidth, window.innerHeight);
    anchor = { x: a.x + window.scrollX, y: a.y + window.scrollY, height: a.height };
    trigger.style.left = anchor.x + 'px';
    trigger.style.top = anchor.y + 'px';
  }

  function start() {
    if (player || document.hidden) return;
    cancelPreparation();
    trigger.setAttribute('aria-label', playLabel);
    const current = stage ?? stageFilm();
    let origin = { ...anchor, x: anchor.x - window.scrollX, y: anchor.y - window.scrollY };
    const { innerWidth: w, innerHeight: h } = window;
    const visible = origin.y > 14 && origin.y < h - 14 && origin.x > 8 && origin.x < w - 8;
    if (!visible && !reduced.matches) {
      const prepared = current.layout === layoutKey() ? current.world?.anchor : null;
      origin = prepared ?? findAnchor(w, h, true);
    }
    stage = null;
    player = openFilm(trigger, current, origin, () => {
      player = null;
      pin();
      schedule();
    });
  }

  function interactive(target: EventTarget | null) {
    return target instanceof Element && target !== trigger && target.closest('a,button,input,textarea,select,[contenteditable="true"]');
  }

  function keydown(event: KeyboardEvent) {
    if (player) return player.key(event);
    if (event.defaultPrevented || event.repeat || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
    if (event.code !== 'Space' && event.key !== ' ') return;
    if (interactive(event.target)) return;
    event.preventDefault();
    start();
  }

  function launchOnClick(event: MouseEvent & { pointerType?: string; sourceCapabilities?: { firesTouchEvents: boolean } | null }) {
    if (player || document.hidden || !event.isTrusted || event.defaultPrevented) return;
    if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const keyboard = event.detail === 0 && !event.pointerType && !event.sourceCapabilities?.firesTouchEvents;
    if (keyboard && interactive(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    start();
  }

  document.addEventListener('click', launchOnClick, { ...options, capture: true });
  for (const intent of ['pointerenter', 'pointerdown', 'focus']) {
    trigger.addEventListener(intent, prepareMedia, options);
  }
  window.addEventListener('keydown', keydown, options);
  window.addEventListener('resize', () => {
    pin();
    moved();
  }, options);
  window.addEventListener('scroll', moved, { ...options, passive: true });
  window.addEventListener('pagehide', resetStage, options);
  window.addEventListener('pageshow', schedule, options);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) resetStage();
    else schedule();
  }, options);
  reduced.addEventListener('change', () => {
    if (reduced.matches) resetStage();
    else schedule();
  }, options);
  let measured = false;
  const observer = typeof ResizeObserver === 'function'
    ? new ResizeObserver(() => {
        if (!measured) {
          measured = true;
          return;
        }
        pin();
        if (stage) stage.layout = '';
        moved();
      })
    : null;
  observer?.observe(intro);
  pin();
  schedule();
  return () => {
    observer?.disconnect();
    events.abort();
    resetStage();
    player?.stop();
    trigger.remove();
  };
}

const unmount = mountPortal();
if (unmount) import.meta.hot?.dispose(unmount);
