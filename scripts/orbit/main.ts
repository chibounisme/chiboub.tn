import './orbit.css';
import map from './mediterranean.png';
import { clamp, duration, ease } from './camera.ts';
import { score } from './music.ts';
import { renderer } from './renderer.ts';
import { story } from './story.ts';
import { measure, typeset } from './type.ts';

const page = document.querySelector<HTMLElement>('body > div')!;
const intro = page.querySelector('article header p:last-child')!;
const button = document.createElement('button');
button.id = 'orbit-trigger';
button.type = 'button';
button.setAttribute('aria-label', 'Play a 3D journey through this CV with sound. Press Space or tap.');
button.setAttribute('aria-keyshortcuts', 'Space');
document.body.append(button);
const events = new AbortController();
const { signal } = events;

function position() {
  const end = intro.lastChild!;
  const range = document.createRange();
  range.setStart(end, end.textContent!.length - 1);
  range.setEnd(end, end.textContent!.length);
  const rect = range.getBoundingClientRect();
  button.style.left = window.scrollX + rect.left + rect.width / 2 - 18 + 'px';
  button.style.top = window.scrollY + rect.bottom - 22 + 'px';
  button.style.setProperty('--hint', clamp(rect.left - 50, 5, window.innerWidth - 104) - rect.left + 16 + 'px');
}

let muted = false;
try {
  muted = localStorage.getItem('orbit.mute') === '1';
} catch { /* Optional preference. */ }

let current: ReturnType<typeof play> | undefined;
function play() {
  const previous = document.activeElement;
  const x = window.scrollX;
  const y = window.scrollY;
  const canvas = document.createElement('canvas');
  canvas.id = 'orbit-film';
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'button');
  const label = 'Tap or press Escape to return to the CV. Space pauses the film. M toggles sound.';
  canvas.setAttribute('aria-label', label);
  canvas.setAttribute('aria-keyshortcuts', 'Escape Space Enter M');
  document.body.append(canvas);
  document.documentElement.classList.add('orbit-active');
  page.inert = true;
  button.hidden = true;
  canvas.focus({ preventScroll: true });
  const view = canvas.getBoundingClientRect();
  let scale = Math.min(2.25, Math.max(1.25, devicePixelRatio), Math.sqrt(1900000 / (view.width * view.height)));
  function fit() {
    canvas.width = Math.max(1, Math.round(view.width * scale));
    canvas.height = Math.max(1, Math.round(view.height * scale));
  }

  let audio: AudioContext | undefined;
  let volume: AudioParam | undefined;
  try {
    audio = new AudioContext();
    void audio.resume().catch(() => {});
  } catch { /* Visuals can play silently. */ }
  let film: ReturnType<typeof renderer> | undefined;
  let gl: WebGLRenderingContext | null = null;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduced) {
    try {
      fit();
      gl = canvas.getContext('webgl', { alpha: false, depth: false, antialias: false });
      if (gl) {
        const scene = typeset(measure(page, view), view.width, view.height);
        if (scene) {
          film = renderer(gl, { ...scene, chapters: story(page.querySelector('article')!) });
          film.draw(0);
          const atlas = document.createElement('img');
          atlas.onload = () => {
            if (canvas.isConnected) film?.mapEarth(atlas);
          };
          atlas.src = map;
        }
      }
    } catch {
      film?.dispose();
      film = undefined;
    }
  }
  let length = duration;
  if (!film) {
    length = reduced ? 3.2 : 6.4;
    document.documentElement.classList.add('orbit-light');
    if (!reduced) {
      page.style.transformOrigin = '50% ' + (y + view.height * 0.35) + 'px';
      document.documentElement.classList.add('orbit-dolly');
    }
  }
  const lead = audio ? 0.28 : 0;
  const start = (audio?.currentTime ?? 0) + lead;
  let clock = performance.now() + lead * 1000;
  if (audio) {
    try {
      volume = score(audio, start, length);
      volume.value = muted ? 0 : 1;
    } catch {
      void audio.close().catch(() => {});
      audio = undefined;
    }
  }
  const paused = document.createElement('div');
  paused.id = 'orbit-paused';
  paused.setAttribute('role', 'status');
  paused.textContent = 'Paused · Tap or Space to resume';
  let elapsed = -lead;
  let synced = false;
  let deadline = clock + 500;
  let animation = 0;
  let frames = 0;
  let last = 0;
  let exit: number | undefined;
  let exitOpacity = 0;
  function restore() {
    cancelAnimationFrame(animation);
    paused.remove();
    canvas.remove();
    film?.dispose();
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    void audio?.close().catch(() => {});
    document.documentElement.classList.remove('orbit-active', 'orbit-light', 'orbit-dolly');
    if (!film && !reduced) page.style.removeProperty('transform-origin');
    page.inert = false;
    button.hidden = false;
    current = undefined;
    window.scrollTo(x, y);
    if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
    position();
  }
  function volumeTo(value: number, fade: number) {
    if (audio && volume) volume.setTargetAtTime(value, audio.currentTime, fade);
  }
  function suspend() {
    if (!film) return restore();
    if (paused.isConnected || exit !== undefined) return;
    cancelAnimationFrame(animation);
    void audio?.suspend().catch(() => {});
    canvas.setAttribute('aria-label', paused.textContent);
    document.body.append(paused);
  }
  function toggle() {
    if (!film) return stop();
    if (exit !== undefined) return;
    if (!paused.isConnected) return suspend();
    paused.remove();
    canvas.setAttribute('aria-label', label);
    frames = 0;
    clock = performance.now() - elapsed * 1000;
    synced = false;
    deadline = performance.now() + 950;
    void audio?.resume().catch(() => {});
    animation = requestAnimationFrame(frame);
  }
  function stop() {
    if (exit !== undefined) return;
    if (paused.isConnected) {
      paused.remove();
      animation = requestAnimationFrame(frame);
    }
    exit = performance.now();
    exitOpacity = Number(canvas.style.opacity);
    volumeTo(0, 0.052);
  }
  function frame(now: number) {
    if (audio?.state === 'running') {
      synced = true;
      elapsed = Math.max(elapsed, audio.currentTime - start);
    } else if (!audio || !film) {
      elapsed = (now - clock) / 1000;
    } else if (synced && exit === undefined) {
      return suspend();
    } else if (now > deadline) {
      void audio.close().catch(() => {});
      audio = undefined;
      elapsed = Math.max(0, elapsed);
      clock = now - elapsed * 1000;
    }
    if (elapsed >= length || (exit !== undefined && now - exit >= 430)) {
      restore();
      return;
    }
    if (exit !== undefined) {
      canvas.style.opacity = String(exitOpacity * (1 - ease(0, 430, now - exit)));
    } else if (film) {
      if (frames === 0) last = now;
      if (++frames === 24) {
        if (now - last > 575 && canvas.width * canvas.height > 580000) {
          scale *= 0.8;
          fit();
        }
        frames = 0;
      }
      if (elapsed >= 0) {
        try {
          film.draw(elapsed);
        } catch {
          restore();
          return;
        }
        canvas.style.opacity = String(ease(0, 0.4, elapsed) * (1 - ease(length - 0.43, length, elapsed)));
      }
    } else if (elapsed > length - 0.78) volumeTo(0, 0.105);
    animation = requestAnimationFrame(frame);
  }
  function mute() {
    if (exit !== undefined) return;
    muted = !muted;
    volumeTo(muted ? 0 : 1, 0.024);
    try {
      localStorage.setItem('orbit.mute', muted ? '1' : '0');
    } catch { /* Optional preference. */ }
  }
  canvas.addEventListener('click', () => paused.isConnected ? toggle() : stop());
  canvas.addEventListener('webglcontextlost', () => {
    if (canvas.isConnected) restore();
  });
  animation = requestAnimationFrame(frame);
  return { stop, restore, mute, toggle, suspend };
}

function launch() {
  if (!current) current = play();
}

position();
button.addEventListener('click', launch);
window.addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.defaultPrevented) return;
  const target = event.target;
  const interactive = target instanceof Element && target !== button && target.closest('a, button, input, select, textarea, [contenteditable]');
  if (event.code === 'Space' && !interactive) {
    event.preventDefault();
    if (!event.repeat) {
      if (current) current.toggle();
      else launch();
    }
  }
  if (current && !event.repeat) {
    if (event.code === 'Escape' || event.code === 'Enter') current.stop();
    if (event.code === 'KeyM') current.mute();
  }
}, { signal });
window.addEventListener('resize', () => {
  current?.stop();
  position();
}, { signal });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) current?.suspend();
}, { signal });
window.addEventListener('pagehide', () => current?.restore(), { signal });
if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    events.abort();
    current?.restore();
    button.remove();
  });
}
