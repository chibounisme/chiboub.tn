import './orbit.css';
import { clamp, domain, Flight, seedOf, smooth, type Cue } from './course.ts';
import { Graphics } from './graphics.ts';
import { instruments } from './hud.ts';
import { Synth } from './synth.ts';
import { secret, Transition } from './transition.ts';

const page = document.querySelector<HTMLElement>('body > div')!;
const article = page.querySelector('article')!;
const seed = seedOf(article.textContent);
const intro = article.querySelector<HTMLElement>('header p:last-child')!;
const { dot, button } = secret(intro);
const whisper = button.firstElementChild as HTMLElement;
const root = document.createElement('div');
root.hidden = true;
root.id = 'home-signal';
root.setAttribute('role', 'region');
root.setAttribute('aria-label', 'Home Signal');
root.innerHTML = `
  <canvas id="orbit-type" tabindex="-1" aria-label="Fly through ten rings. Point at a ring, use the arrow keys or WASD to steer. Hold Space to boost. P pauses. M toggles sound."></canvas>
  <button id="orbit-skip" hidden>Skip intro</button>
  <div id="orbit-toolbar" hidden>
    <button id="orbit-audio" aria-label="Mute" title="Sound (M)">
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d="M1 6h3V5h1V4h1V3h2v10H6v-1H5v-1H4v-1H1z"/>
        <path id="orbit-waves" d="M9 5h1v1h1v4h-1v1H9V9h1V7H9zM11 3h1v1h1v1h1v6h-1v1h-1v1h-1v-2h1v-1h1V6h-1V5h-1z"/>
        <path id="orbit-muted" d="M10 5h1v1h1v1h1V6h1V5h1v2h-1v2h1v2h-1v-1h-1V9h-1v1h-1v1h-1V9h1V7h-1z"/>
      </svg>
    </button>
    <button id="orbit-pause" title="Pause (P)" aria-label="Pause">
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3h4v10H3zM9 3h4v10H9z"/></svg>
    </button>
    <button id="orbit-close" title="Return to CV" aria-label="Return to CV">
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 3h2v1h1v1h1v1h1v1h2V6h1V5h1V4h1V3h2v2h-1v1h-1v1h-1v2h1v1h1v1h1v2h-2v-1h-1v-1h-1v-1H9V9H7v1H6v1H5v1H4v1H2v-2h1v-1h1V9h1V7H4V6H3V5H2z"/></svg>
    </button>
  </div>
  <section id="orbit-menu" hidden aria-labelledby="orbit-status">
    <p id="orbit-status" aria-live="polite"></p>
    <h2 id="orbit-title"></h2>
    <p id="orbit-summary"></p>
    <div id="orbit-mixer">
      <label>Music<input id="orbit-music" type="range" min="0" max="100"></label>
      <label>Effects<input id="orbit-fx" type="range" min="0" max="100"></label>
    </div>
    <div id="orbit-actions">
      <button id="orbit-go"></button>
      <button id="orbit-free">Free flight</button>
    </div>
    <button id="orbit-exit">Return to CV</button>
  </section>`;
document.body.append(root);

const el = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>('#orbit-' + id)!;
const canvas = el<HTMLCanvasElement>('type');
const menu = el('menu');
const toolbar = el('toolbar');
const pauseButton = el('pause');
const primary = el('go');
const mixer = el('mixer');
const music = el<HTMLInputElement>('music');
const effects = el<HTMLInputElement>('fx');
const free = el('free');
const skip = el('skip');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const save = (name: string, value: number) => {
  try {
    localStorage.setItem('orbit.' + name, String(value));
  } catch { /* Storage is optional. */ }
};
function read(name: string, fallback = 0) {
  try {
    const n = Number(localStorage.getItem('orbit.' + name) ?? fallback);
    return Number.isFinite(n) ? n : fallback;
  } catch { return fallback; }
}

let audio: AudioContext | undefined;
let synth: Synth | undefined;
let suspendTimer: number | undefined;
let muted = Boolean(read('mute'));
music.value = String(read('music', 62));
effects.value = String(read('fx', 74));

function volume(initial = false) {
  synth?.volume(music.valueAsNumber / 100, effects.valueAsNumber / 100, muted, initial);
  el('audio').setAttribute('aria-label', muted ? 'Unmute' : 'Mute');
  root.querySelector('#orbit-waves')!.setAttribute('opacity', muted ? '0' : '1');
  root.querySelector('#orbit-muted')!.setAttribute('opacity', muted ? '1' : '0');
}

function wake() {
  clearTimeout(suspendTimer);
  try {
    if (!audio) {
      audio = new AudioContext();
      synth = new Synth(audio);
      volume(true);
    }
    if (audio.state !== 'running') void audio.resume().catch(() => {});
  } catch {
    el('audio').hidden = true;
    mixer.hidden = true;
  }
}

function closeSound() {
  clearTimeout(suspendTimer);
  synth?.stop();
  void audio?.close().catch(() => {});
  audio = synth = undefined;
}

function toggleSound() {
  muted = !muted;
  save('mute', Number(muted));
  if (!muted && state === 'running') wake();
  volume();
}
volume();

type State = 'document' | 'enter' | 'running' | 'paused' | 'won' | 'exit';
let state: State = 'document';
let graphics: Graphics;
let game: Flight;
let transition: Transition | undefined;
let elapsed = 0;
let last = 0;
let animation = 0;
let focusBefore: HTMLElement | null = null;
let scrollBefore = 0;
let touch = matchMedia('(pointer: coarse)').matches;
let unlocked = Boolean(read('freeFlight'));
const keys = new Set<string>();
const fingers = new Set<number>();

function positionHint() {
  const d = dot.getBoundingClientRect();
  const x = clamp(d.left - whisper.offsetWidth / 2, 8, window.innerWidth - whisper.offsetWidth - 8);
  whisper.style.left = Math.round(x - d.left + 9) + 'px';
}

function cue(event: Cue) {
  if (event === 'home') synth?.stop();
  const pan = clamp((game.gateX - game.x) * 0.18, -0.8, 0.8);
  synth?.cue(event, pan, game.count);
}

function clearControls() {
  keys.clear();
  fingers.clear();
  game.release();
}

function hidePanels() {
  menu.hidden = toolbar.hidden = skip.hidden = true;
}

function schedule() {
  if (!animation) animation = requestAnimationFrame(frame);
}

function play() {
  root.style.removeProperty('opacity');
  page.style.visibility = 'hidden';
  hidePanels();
  transition = undefined;
  graphics.world.cam.portal.fill(0);
  toolbar.hidden = pauseButton.hidden = false;
  canvas.focus({ preventScroll: true });
  save('intro3d', 1);
  state = 'running';
  last = performance.now();
  synth?.start();
  schedule();
}

function launch() {
  if (state !== 'document') return;
  wake();
  scrollBefore = window.scrollY;
  focusBefore = document.activeElement as HTMLElement | null;
  root.hidden = false;
  state = 'enter';
  hidePanels();
  skip.hidden = !read('intro3d');
  game = new Flight(seed, false, cue);
  graphics = new Graphics(canvas, seed, () => {
    if (state === 'running') pause();
  });
  graphics.world.cam.reduced = reduce.matches;
  transition = new Transition(page, dot, seed, graphics.width, graphics.height);
  page.inert = true;
  page.style.visibility = 'hidden';
  document.documentElement.classList.add('orbit-active');
  canvas.focus({ preventScroll: true });
  elapsed = 0;
  last = performance.now();
  synth?.cue(reduce.matches ? 'spark' : 'unfold');
  frame(last);
}

function restore() {
  cancelAnimationFrame(animation);
  animation = 0;
  clearControls();
  state = 'document';
  transition = undefined;
  graphics.dispose();
  root.style.removeProperty('opacity');
  closeSound();
  root.hidden = true;
  document.documentElement.classList.remove('orbit-active');
  page.style.removeProperty('visibility');
  page.inert = false;
  window.scrollTo(0, scrollBefore);
  const target = focusBefore && focusBefore !== document.body ? focusBefore : button;
  target.focus({ preventScroll: true });
  positionHint();
}

function exit() {
  if (state === 'exit' || state === 'document') return;
  wake();
  hidePanels();
  clearControls();
  transition = new Transition(page, dot, seed, graphics.width, graphics.height);
  synth?.stop();
  synth?.cue(reduce.matches ? 'spark' : 'fold');
  elapsed = state === 'enter' ? Math.max(0, 1 - elapsed / 3.85) * 1.88 : 0;
  state = 'exit';
  last = performance.now();
  schedule();
}

function restart(endless: boolean) {
  wake();
  clearControls();
  game = new Flight(seed, endless, cue);
  play();
  cue('spark');
}

function showMenu(mode: 'paused' | 'won') {
  state = mode;
  const won = mode === 'won';
  menu.hidden = toolbar.hidden = false;
  menu.classList.toggle('received', won);
  pauseButton.hidden = true;
  const name = game.endless ? 'Free flight' : 'Home Signal';
  el('status').textContent = won ? 'Tunis, Tunisia    /    36.80° N   10.18° E' : name + '    /    TN 216';
  el('title').textContent = won ? 'Signal received' : 'Flight paused';
  if (won) {
    unlocked = true;
    save('freeFlight', 1);
    save('signalBest', Math.max(game.score, read('signalBest')));
  }
  const score = game.score + ' points   ·   ' + game.perfect + ' centred   ·   Best ' + read('signalBest');
  const controls = touch ? 'Touch a ring to steer. Hold a second finger to boost.' : 'Point at a ring or use WASD or the arrow keys. Hold Space to boost.';
  const progress = game.endless ? game.count + ' rings' : game.count + ' of ' + domain.length + ' letters';
  el('summary').textContent = won ? score : progress + '   ·   ' + game.score + ' points\n' + controls;
  mixer.hidden = won || !synth;
  free.hidden = !unlocked || game.endless;
  primary.textContent = won ? 'Fly again' : 'Resume';
  primary.focus({ preventScroll: true });
}

function pause() {
  if (state === 'running' && !game.home) {
    clearControls();
    showMenu('paused');
    synth?.cue('pause');
    suspendTimer = window.setTimeout(() => {
      if (state === 'paused') void audio?.suspend().catch(() => {});
    }, document.hidden ? 0 : 180);
  } else if (state === 'paused' && !document.hidden) {
    wake();
    state = 'running';
    last = performance.now();
    pauseButton.hidden = false;
    menu.hidden = true;
    canvas.focus({ preventScroll: true });
    synth?.cue('resume');
    schedule();
  }
}

function interlude() {
  const forward = state === 'enter';
  const duration = forward ? 3.85 : 1.88;
  const t = clamp(elapsed / (reduce.matches ? 0.25 : duration));
  const p = forward ? t : 1 - t;
  if (t >= 1) {
    if (forward) play();
    else restore();
    return;
  }
  const { cam } = graphics.world;
  if (reduce.matches) {
    graphics.hud.clearRect(0, 0, graphics.width, graphics.height);
    root.style.opacity = String(p);
    page.style.visibility = 'visible';
    graphics.paint(game, 0, 0);
  } else {
    transition?.draw(graphics.hud, cam.portal, p);
    graphics.paint(game, smooth((1 - p) / 0.29), 0);
  }
}

function render(dt: number) {
  graphics.paint(game, 0, dt);
  instruments(graphics.hud, game, graphics.world.cam, graphics.width, graphics.height, touch);
}

function frame(now: number) {
  animation = 0;
  const dt = clamp((now - last) / 1000, 0, 0.12);
  last = now;
  elapsed += dt;
  if (state === 'enter' || state === 'exit') interlude();
  else if (state === 'running') {
    game.advance(dt);
    if (!game.home) synth?.schedule(game);
    render(dt);
    if (game.home && game.since >= 2.9) showMenu('won');
  }
  if (state === 'running' || state === 'enter' || state === 'exit') schedule();
}

const flightKeys = ['Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
function steer() {
  const held = (a: string, b: string) => Number(keys.has(a) || keys.has(b));
  game.horizontal = held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft');
  game.vertical = held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown');
  game.boosting = keys.has('Space') || fingers.size > 1;
}

function keyDown(e: KeyboardEvent) {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) {
    if (e.repeat && state === 'running' && flightKeys.includes(e.code)) e.preventDefault();
    return;
  }
  if (state === 'document') {
    if (e.code === 'Space' && (e.target === document.body || e.target === button)) {
      e.preventDefault();
      launch();
    }
    return;
  }
  if (e.target instanceof HTMLInputElement && !['KeyM', 'KeyP', 'Escape'].includes(e.code)) return;
  if (e.target instanceof HTMLButtonElement && e.code === 'Space') return;
  if (e.code === 'KeyM') toggleSound();
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (state === 'won' || state === 'enter' || game.home) exit();
    else pause();
    return;
  }
  if (e.code === 'KeyR' && (state === 'won' || state === 'paused' || state === 'running')) {
    restart(game.endless);
    return;
  }
  if (!flightKeys.includes(e.code)) return;
  e.preventDefault();
  if (state === 'enter' && e.code === 'Space' && !skip.hidden) play();
  else if (state === 'running' && !game.home) {
    if (e.code !== 'Space') game.pointer = false;
    keys.add(e.code);
    steer();
  }
}

function keyUp(e: KeyboardEvent) {
  if (keys.delete(e.code)) steer();
}

function point(e: PointerEvent) {
  if (state !== 'running' || game.home) return;
  if (e.pointerType !== 'mouse' && !fingers.has(e.pointerId)) return;
  if (fingers.size && fingers.values().next().value !== e.pointerId) return;
  touch = e.pointerType === 'touch';
  graphics.world.cam.steer(game, e.clientX / graphics.height, e.clientY / graphics.height);
}

function release(e: PointerEvent) {
  if (fingers.delete(e.pointerId)) steer();
}

button.addEventListener('click', launch);
el('audio').addEventListener('click', () => {
  toggleSound();
  if (state === 'running') canvas.focus({ preventScroll: true });
});
skip.addEventListener('click', play);
pauseButton.addEventListener('click', pause);
primary.addEventListener('click', () => {
  if (state === 'won') restart(false);
  else pause();
});
free.addEventListener('click', () => restart(true));
el('close').addEventListener('click', exit);
el('exit').addEventListener('click', exit);
for (const input of [music, effects]) {
  input.addEventListener('input', () => {
    save(input === music ? 'music' : 'fx', input.valueAsNumber);
    volume();
  });
}
canvas.addEventListener('pointerdown', (e) => {
  if (state !== 'running' || game.home || e.button !== 0) return;
  e.preventDefault();
  fingers.add(e.pointerId);
  canvas.setPointerCapture(e.pointerId);
  point(e);
  steer();
});
canvas.addEventListener('pointermove', point);
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('lostpointercapture', release);

const events = new AbortController();
const { signal } = events;
window.addEventListener('keydown', keyDown, { signal });
window.addEventListener('keyup', keyUp, { signal });
window.addEventListener('resize', () => {
  positionHint();
  if (state === 'document') return;
  graphics.fit();
  if (transition) transition = new Transition(page, dot, seed, graphics.width, graphics.height);
  if (state === 'paused' || state === 'won') render(0);
}, { signal });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (state === 'running') pause();
    void audio?.suspend().catch(() => {});
  } else if (state !== 'document' && state !== 'paused') wake();
}, { signal });
window.addEventListener('blur', () => {
  if (state === 'running') pause();
}, { signal });
window.addEventListener('pagehide', () => {
  if (state !== 'document') restore();
}, { signal });
positionHint();
if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    events.abort();
    if (state !== 'document') restore();
    root.remove();
    dot.replaceWith('.');
  });
}
