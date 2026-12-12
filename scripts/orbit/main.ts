import { filmSource, preferLite } from './motion.ts';
import { transition } from './transition.ts';

type SafariVideo = HTMLVideoElement & {
  webkitEnterFullscreen?: () => void;
  webkitExitFullscreen?: () => void;
};

export function mountFilm() {
  const root = document.getElementById('orbit')!;
  if (!root) return;
  const video = root.querySelector<SafariVideo>('video')!;
  const status = document.getElementById('status')!;
  const controls = document.getElementById('controls')!;
  const start = document.getElementById('start')!;
  const play = document.getElementById('play')!;
  const sound = document.getElementById('sound')!;
  const fullscreen = document.getElementById('fullscreen')!;
  const events = new AbortController();
  const { signal } = events;
  const resetTransition = transition(root, video, signal);
  const standard = document.fullscreenEnabled && !!root.requestFullscreen;
  fullscreen.hidden = !standard && !video.webkitEnterFullscreen;
  let idle: number | undefined;
  let watchdog: number | undefined;
  let wanted = true;
  let attempt = 0;
  let lite = false;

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
    play.setAttribute('aria-label', next === 'paused' ? 'Play' : 'Pause');
    reveal();
  }

  function pause() {
    attempt++;
    clearTimeout(watchdog);
    video.autoplay = false;
    video.pause();
  }

  function prompt(next: string, message: string, action: string) {
    wanted = false;
    pause();
    state(next, message, action);
  }

  function fallback() {
    if (!wanted) return;
    if (lite) prompt('error', 'Could not load the film', 'Try again');
    else load(true, video.currentTime);
  }

  function watchBuffer() {
    clearTimeout(watchdog);
    watchdog = window.setTimeout(() => {
      if (document.hidden || !wanted) return;
      if (video.readyState < 3) fallback();
      else if (video.paused || controls.hidden) prompt('blocked', '', 'Play film');
    }, 18000);
  }

  function resume() {
    if (document.hidden || !wanted) return;
    const id = ++attempt;
    watchBuffer();
    video.play().catch((error: unknown) => {
      if (signal.aborted || id !== attempt || document.hidden) return;
      if (error instanceof DOMException && error.name === 'NotAllowedError') {
        if (video.muted) prompt('blocked', '', 'Play film');
        else {
          video.muted = true;
          resume();
        }
      } else fallback();
    });
  }

  function load(light: boolean, time = 0) {
    lite = light;
    resetTransition(lite);
    const source = filmSource(root.clientWidth || innerWidth, root.clientHeight || innerHeight, lite);
    if (video.getAttribute('src') !== source || video.error || root.dataset.state === 'error') video.src = source;
    if (time || video.currentTime) video.currentTime = time;
    state('loading', 'Loading');
    resume();
  }

  function startFilm() {
    wanted = true;
    if (root.dataset.state === 'blocked') {
      video.muted = false;
      state('loading', 'Loading');
      resume();
    } else {
      load(preferLite(navigator, matchMedia('(pointer:coarse)').matches));
    }
  }

  function togglePlayback() {
    if (!start.hidden) return startFilm();
    if (controls.hidden) return;
    wanted = !wanted;
    if (wanted) resume();
    else {
      pause();
      state('paused');
    }
  }

  function toggleSound() {
    video.muted = !video.muted;
    reveal();
  }

  function syncFullscreen() {
    const active = document.fullscreenElement || root.hasAttribute('data-native');
    fullscreen.setAttribute('aria-label', active ? 'Exit fullscreen' : 'Enter fullscreen');
    reveal();
  }

  async function toggleFullscreen() {
    if (fullscreen.hidden || controls.hidden) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (root.hasAttribute('data-native')) video.webkitExitFullscreen?.();
      else if (standard) await root.requestFullscreen();
      else video.webkitEnterFullscreen?.();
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

  function unmount() {
    events.abort();
    pause();
    clearTimeout(idle);
    video.removeAttribute('src');
    video.load();
  }

  video.addEventListener('playing', () => {
    clearTimeout(watchdog);
    if (document.hidden || video.paused) return;
    wanted = true;
    state('playing');
  }, { signal });
  video.addEventListener('waiting', () => {
    if (!wanted || document.hidden) return;
    if (!controls.hidden) state('buffering', 'Buffering');
    watchBuffer();
  }, { signal });
  video.addEventListener('pause', () => {
    if (document.hidden || !video.paused || video.ended || controls.hidden) return;
    wanted = false;
    state('paused');
  }, { signal });
  video.addEventListener('volumechange', () => {
    sound.setAttribute('aria-label', video.muted ? 'Unmute' : 'Mute');
  }, { signal });
  video.addEventListener('ended', () => prompt('ended', '', 'Replay'), { signal });
  video.addEventListener('error', () => {
    if (video.error) fallback();
  }, { signal });
  video.addEventListener('webkitbeginfullscreen', syncFullscreen, { signal });
  video.addEventListener('webkitendfullscreen', syncFullscreen, { signal });
  document.addEventListener('fullscreenchange', syncFullscreen, { signal });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
    else resume();
  }, { signal });
  window.addEventListener('pagehide', (event) => {
    if (!event.persisted) unmount();
  }, { signal });
  window.addEventListener('keydown', key, { signal });
  root.addEventListener('pointermove', reveal, { signal });
  root.addEventListener('focusin', reveal, { signal });
  root.addEventListener('click', (event) => {
    if (event.target instanceof Element && event.target.closest('button')) return;
    if (!start.hidden) startFilm();
    else if (!controls.hidden && video.muted) toggleSound();
    else reveal();
  }, { signal });
  start.addEventListener('click', startFilm, { signal });
  play.addEventListener('click', togglePlayback, { signal });
  sound.addEventListener('click', toggleSound, { signal });
  fullscreen.addEventListener('click', () => void toggleFullscreen(), { signal });

  video.muted = true;
  video.autoplay = !document.hidden;
  startFilm();
  return unmount;
}

const unmount = mountFilm();
if (unmount) import.meta.hot?.dispose(unmount);
