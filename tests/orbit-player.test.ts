import { afterEach, expect, it, vi } from 'vitest';
import { mountOrbit } from '../scripts/orbit/main.ts';
import { FPS, LENGTH } from '../scripts/orbit/motion.ts';
import type { createWorld } from '../scripts/orbit/world.ts';
import { renderPage } from '../src/render.tsx';

type World = NonNullable<Awaited<ReturnType<typeof createWorld>>>;
type Prime = (width: number, height: number, ss: number, reduced: boolean, signal: AbortSignal) => Promise<void>;
const world = vi.hoisted(() => ({
  prime: vi.fn<Prime>().mockResolvedValue(undefined),
  draw: vi.fn<World['draw']>(),
  dispose: vi.fn(),
}));
const create = vi.hoisted(() =>
  vi.fn<(...args: Parameters<typeof createWorld>) => Promise<typeof world | null>>().mockResolvedValue(world),
);
vi.mock('../scripts/orbit/world.ts', () => ({ createWorld: create }));

let unmount: ReturnType<typeof mountOrbit>;
afterEach(() => {
  unmount?.();
  unmount = undefined;
  for (const key of ['fullscreenEnabled', 'fullscreenElement', 'exitFullscreen']) Reflect.deleteProperty(document, key);
  vi.useRealTimers();
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function press(key: string, target: EventTarget = document.activeElement!) {
  const event = new KeyboardEvent('keydown', { key, cancelable: true, bubbles: true });
  target.dispatchEvent(event);
  return event.defaultPrevented;
}

function audioDevice() {
  const start = vi.fn();
  const stop = vi.fn();
  const gain = { value: 1, setTargetAtTime: vi.fn() };
  const audio = {
    currentTime: 0,
    state: 'running',
    onstatechange: () => {},
    getOutputTimestamp: vi.fn().mockReturnValue({ contextTime: 0, performanceTime: 0 }),
    resume: vi.fn().mockResolvedValue(undefined),
    close: vi.fn(),
    decodeAudioData: vi.fn().mockResolvedValue({ duration: LENGTH }),
    createGain: () => ({ gain, connect: vi.fn(), disconnect: vi.fn() }),
    createBufferSource() { return { context: this, start, stop, connect: vi.fn() }; },
  };
  vi.stubGlobal('AudioContext', class {
    constructor() { return audio; }
  });
  const fetchAudio = vi.fn<typeof fetch>().mockImplementation(() => Promise.resolve(new Response('sound')));
  vi.stubGlobal('fetch', fetchAudio);
  return { audio, start, stop, gain, fetchAudio };
}

async function setup({ mobile = false, reduced = false, fullscreen = false, start = true } = {}) {
  vi.useFakeTimers();
  const viewport = new EventTarget();
  let resize: () => void;
  const disconnect = vi.fn();
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: () => void) { resize = callback; }
    observe() {}
    disconnect = disconnect;
  });
  vi.stubGlobal('visualViewport', viewport);
  const motion = Object.assign(new EventTarget(), { matches: reduced });
  vi.stubGlobal('matchMedia', () => motion);
  const { html } = renderPage('/orbit/', { css: '/site.css', orbit: { script: '/main.js', css: '/orbit.css' } });
  const page = new DOMParser().parseFromString(html, 'text/html');
  document.body.innerHTML = page.body.innerHTML;
  const root = document.getElementById('orbit')!;
  const canvas = root.querySelector('canvas')!;
  const button = (id: string) => root.querySelector<HTMLButtonElement>('#' + id)!;
  const status = root.querySelector('#status')!;
  const size = { width: mobile ? 390 : 1280, height: mobile ? 844 : 720 };
  vi.spyOn(root, 'clientWidth', 'get').mockImplementation(() => size.width);
  vi.spyOn(root, 'clientHeight', 'get').mockImplementation(() => size.height);
  const enter = vi.fn().mockResolvedValue(undefined);
  const exit = vi.fn().mockResolvedValue(undefined);
  if (fullscreen) {
    Object.assign(document, { fullscreenEnabled: true, exitFullscreen: exit });
    Object.assign(root, { requestFullscreen: enter });
  }
  const frames = new Map<number, FrameRequestCallback>();
  let nextId = 0;
  let now = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frames.set(++nextId, callback);
    return nextId;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
  function tick(seconds: number) {
    now += seconds * 1000;
    const callbacks = [...frames.values()];
    frames.clear();
    for (const callback of callbacks) callback(now);
  }
  function advance(seconds: number, audio?: { currentTime: number }) {
    while (seconds > 0) {
      const step = Math.min(1, seconds);
      if (audio) audio.currentTime += step;
      tick(step);
      seconds -= step;
    }
  }
  unmount = mountOrbit();
  expect(root.dataset.state).toBe('loading');
  expect(button('start').hidden || button('silent').hidden).toBe(false);
  await vi.dynamicImportSettled();
  if (start) {
    expect(root.dataset.state).toBe('ready');
    button('silent').click();
  }
  return { page, root, canvas, status, button, tick, advance, size, viewport, motion, resize: () => resize(), disconnect, enter, exit };
}

it('preloads only the matching coast, describes the film and waits on the lit first frame', async () => {
  const { page, root, canvas, button, tick } = await setup({ start: false });
  const posters = [...page.querySelectorAll('link[rel="preload"][as="image"]')];
  expect(posters.map((link) => link.getAttribute('media'))).toEqual(['(orientation: landscape)', '(orientation: portrait)']);
  expect(posters.map((link) => link.getAttribute('href'))).toEqual([
    expect.stringContaining('coast.webp'), expect.stringContaining('coast-portrait.webp'),
  ]);
  expect(root.querySelector('time')?.dateTime).toBe(`PT${LENGTH}S`);
  expect(root.querySelector('time')?.textContent).toBe(`0:${LENGTH}`);
  expect(canvas.ariaLabel).toMatch(/humpback.*breaches.*overhead/);
  expect(root.textContent).not.toMatch(/lightning|steer|drag/i);
  expect(root.querySelector('video')).toBeNull();
  expect(button('start').textContent).toBe('Play with sound');
  expect(button('silent').textContent).toBe('Play muted');
  expect(world.prime).toHaveBeenCalledWith(1280, 720, 1.5, false, create.mock.calls[0]![1]);
  tick(120);
  expect(root.dataset.state).toBe('ready');
  expect(world.draw).not.toHaveBeenCalled();
});

it('confirms, changes and cancels a queued start while progress remains live', async () => {
  const scene = deferred<typeof world>();
  create.mockReturnValueOnce(scene.promise);
  const { audio, start, fetchAudio } = audioDevice();
  const { root, status, button, tick } = await setup({ start: false });
  const report = create.mock.calls[0]![2];
  expect(fetchAudio).not.toHaveBeenCalled();
  button('start').click();
  expect(audio.resume).toHaveBeenCalledOnce();
  expect(button('start').textContent).toBe('Cancel');
  report('Loading coast and light', 9);
  expect(status.textContent).toContain('Will play with sound');
  expect(root.querySelector('#download')?.textContent).toBe(`9 of ${root.querySelector('#download')?.getAttribute('data-mb')} MB`);
  expect(root.querySelector('#download')?.ariaHidden).toBe('true');
  report('Loading coast and light', 10, true);
  expect(root.querySelector('#download')?.textContent).toBe(`10 of ${root.querySelector('#download')?.getAttribute('data-compact')} MB`);
  button('silent').click();
  expect(fetchAudio.mock.calls[0]![1]?.signal?.aborted).toBe(true);
  report('Preparing the scene');
  expect(status.textContent).toContain('Will play muted');
  expect(status.textContent).toContain('Preparing the scene');
  expect(root.querySelector('#download')?.textContent).toBe('');
  button('silent').click();
  expect(button('silent').textContent).toBe('Play muted');
  scene.resolve(world);
  await vi.advanceTimersByTimeAsync(0);
  tick(12);
  expect(root.dataset.state).toBe('ready');
  expect(start).not.toHaveBeenCalled();
  expect(world.draw).not.toHaveBeenCalled();
});

it('starts once after the last full-size prime, including rotation and motion changes during preflight', async () => {
  const first = deferred<void>();
  const second = deferred<void>();
  world.prime.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
  const { start } = audioDevice();
  const { root, button, status, size, motion, resize, tick } = await setup({ start: false });
  button('start').click();
  expect(status.textContent).toContain('Finishing the first frame');
  Object.assign(size, { width: 390, height: 844 });
  motion.matches = true;
  resize();
  first.resolve();
  await vi.advanceTimersByTimeAsync(0);
  expect(world.prime).toHaveBeenLastCalledWith(390, 844, 2, true, expect.any(AbortSignal));
  expect(root.dataset.state).toBe('loading');
  tick(10);
  expect(start).not.toHaveBeenCalled();
  second.resolve();
  await vi.advanceTimersByTimeAsync(0);
  expect(root.dataset.state).toBe('playing');
  expect(start).toHaveBeenCalledExactlyOnceWith(0, 0);
  expect(world.prime).toHaveBeenCalledTimes(2);
  expect(root.querySelector('#curtain')?.hasAttribute('inert')).toBe(true);
  expect(document.activeElement).toBe(root);
});

it('aborts pending starts on backgrounding, including a back/forward cache round trip', async () => {
  const first = deferred<void>();
  world.prime.mockReturnValueOnce(first.promise);
  const { button, root, tick, advance } = await setup({ start: false });
  const hidden = vi.spyOn(document, 'hidden', 'get');
  button('silent').click();
  hidden.mockReturnValue(true);
  document.dispatchEvent(new Event('visibilitychange'));
  first.resolve();
  await vi.advanceTimersByTimeAsync(0);
  hidden.mockReturnValue(false);
  document.dispatchEvent(new Event('visibilitychange'));
  tick(0);
  expect(root.dataset.state).toBe('ready');
  button('silent').click();
  advance(5);
  window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
  tick(10);
  window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
  tick(0);
  expect(world.draw.mock.lastCall?.[2]).toBe(5);
  expect(button('play').ariaLabel).toBe('Resume');
  expect(world.dispose).not.toHaveBeenCalled();
  button('play').click();
  tick(1);
  expect(world.draw.mock.lastCall?.[2]).toBe(6);
  press(' ');
  hidden.mockReturnValue(true);
  document.dispatchEvent(new Event('visibilitychange'));
  hidden.mockReturnValue(false);
  document.dispatchEvent(new Event('visibilitychange'));
  tick(5);
  expect(root.dataset.state).toBe('paused');
  expect(world.draw.mock.lastCall?.[2]).toBe(6);
});

it('holds the exact endpoint and replays without rebuilding or fetching muted audio', async () => {
  const { fetchAudio } = audioDevice();
  const { root, canvas, button, tick, advance } = await setup({ mobile: true });
  expect(button('fullscreen').hidden).toBe(true);
  advance(LENGTH - 0.01);
  expect(root.dataset.state).toBe('playing');
  expect(world.draw.mock.lastCall?.[2]).toBe((LENGTH * FPS - 1) / FPS);
  tick(0.02);
  tick(8);
  expect(world.draw.mock.lastCall?.[2]).toBe(LENGTH);
  expect(root.dataset.state).toBe('ended');
  expect(button('play').ariaLabel).toBe('Replay');
  expect(button('sound').ariaLabel).toBe('Unmute');
  button('play').click();
  expect(world.draw.mock.lastCall?.[2]).toBe(0);
  advance(LENGTH);
  canvas.click();
  tick(1);
  expect(world.draw.mock.lastCall?.[2]).toBe(1);
  expect(create).toHaveBeenCalledOnce();
  expect(world.prime).toHaveBeenCalledOnce();
  expect(fetchAudio).not.toHaveBeenCalled();
});

it.each([30, 60, 90, 120, 144])('shows each film frame once on a %i Hz display', async (hz) => {
  const { tick, root } = await setup();
  for (let i = 0; i < hz * LENGTH; i++) tick(1 / hz);
  tick(0.001);
  expect(world.draw.mock.calls.map((call) => call[2])).toEqual(
    Array.from({ length: LENGTH * FPS }, (_, i) => (i + 1) / FPS),
  );
  expect(root.dataset.state).toBe('ended');
});

it('keeps quality fixed and never steers, including after a drag or a pointer crossing paused controls', async () => {
  const { root, canvas, button, tick } = await setup({ mobile: true });
  const pointer = (type: string, x: number) => canvas.dispatchEvent(
    new PointerEvent(type, { pointerType: 'touch', clientX: x, clientY: 300 }),
  );
  expect(root.hasAttribute('data-quiet')).toBe(true);
  pointer('pointerdown', 20);
  pointer('pointermove', 350);
  pointer('pointerup', 350);
  canvas.click();
  expect(root.hasAttribute('data-quiet')).toBe(false);
  expect(root.dataset.state).toBe('playing');
  pointer('pointerdown', 80);
  pointer('pointercancel', 80);
  canvas.click();
  expect(root.dataset.state).toBe('playing');
  for (const rate of [20, 24, 30, 60]) {
    for (let i = 0; i < 120; i++) tick(1 / rate);
  }
  pointer('pointerdown', 20);
  pointer('pointerup', 20);
  canvas.click();
  expect(button('play').ariaLabel).toBe('Resume');
  const count = world.draw.mock.calls.length;
  canvas.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', clientX: 22 }));
  tick(0.5);
  expect(world.draw).toHaveBeenCalledTimes(count);
  expect(world.draw.mock.calls.every((call) => call[3] === 2)).toBe(true);
});

it('reframes at the held instant through mobile bars and rotation, respecting a user pause', async () => {
  const { root, size, tick, advance, resize, viewport } = await setup({ mobile: true });
  advance(12);
  Object.assign(size, { width: 844, height: 390 });
  resize();
  tick(3);
  expect(world.draw.mock.lastCall?.slice(0, 3)).toEqual([844, 390, 12]);
  tick(1);
  expect(world.draw.mock.lastCall?.[2]).toBe(13);
  press(' ');
  size.height = 340;
  viewport.dispatchEvent(new Event('resize'));
  tick(4);
  expect(world.draw.mock.lastCall?.slice(0, 3)).toEqual([844, 340, 13]);
  tick(2);
  expect(root.dataset.state).toBe('paused');
  press(' ');
  tick(1);
  expect(world.draw.mock.lastCall?.[2]).toBe(14);
  expect(create).toHaveBeenCalledOnce();
});

it('uses the current viewport for supersampling after entering and leaving fullscreen', async () => {
  const { size, tick, resize } = await setup();
  for (const [width, height, scale] of [[960, 540, 2], [2560, 1440, 1], [1280, 720, 1.5]] as const) {
    Object.assign(size, { width, height });
    resize();
    tick(0);
    expect(world.draw.mock.lastCall).toEqual([width, height, 0, scale, false]);
  }
});

it('holds a start through a collapsed viewport and resumes only after a visible frame', async () => {
  const { audio, start } = audioDevice();
  const { root, size, button, resize, tick } = await setup({ start: false });
  size.width = 0;
  resize();
  button('start').click();
  await vi.advanceTimersByTimeAsync(0);
  expect(audio.resume).toHaveBeenCalledOnce();
  expect(start).not.toHaveBeenCalled();
  tick(2);
  expect(world.draw).not.toHaveBeenCalled();
  size.width = 1024;
  resize();
  tick(1);
  expect(root.dataset.state).toBe('playing');
  expect(world.draw.mock.lastCall?.slice(0, 3)).toEqual([1024, 720, 0]);
  expect(start).toHaveBeenCalledExactlyOnceWith(0, 0);
});

it('routes shortcuts only through the player, leaves buttons native and tolerates fullscreen denial', async () => {
  const { root, button, enter, exit } = await setup({ fullscreen: true });
  expect(press(' ', window)).toBe(false);
  expect(press(' ', button('sound'))).toBe(false);
  press('f', document.body);
  expect(enter).not.toHaveBeenCalled();
  expect(root.dataset.state).toBe('playing');
  expect(press(' ')).toBe(true);
  expect(root.dataset.state).toBe('paused');
  enter.mockRejectedValueOnce(new Error('blocked'));
  press('f');
  await vi.advanceTimersByTimeAsync(0);
  expect(button('fullscreen').ariaLabel).toBe('Enter fullscreen');
  button('fullscreen').click();
  expect(enter).toHaveBeenCalledTimes(2);
  Object.assign(document, { fullscreenElement: root });
  document.dispatchEvent(new Event('fullscreenchange'));
  expect(button('fullscreen').ariaLabel).toBe('Exit fullscreen');
  button('fullscreen').click();
  expect(exit).toHaveBeenCalledOnce();
  button('play').click();
  press('Escape');
  expect(root.dataset.state).toBe('playing');
  Object.assign(document, { fullscreenElement: null });
  document.dispatchEvent(new Event('fullscreenchange'));
  press('Escape');
  expect(root.dataset.state).toBe('paused');
});

it('applies reduced motion before play and at the same instant on a preference change', async () => {
  const { root, motion, tick, advance } = await setup({ reduced: true });
  expect(world.prime.mock.lastCall?.[3]).toBe(true);
  advance(8);
  await vi.advanceTimersByTimeAsync(5000);
  expect(root.hasAttribute('data-quiet')).toBe(false);
  expect(world.draw).toHaveBeenLastCalledWith(1280, 720, 8, 1.5, true);
  motion.matches = false;
  motion.dispatchEvent(new Event('change'));
  tick(0.2);
  expect(world.draw).toHaveBeenLastCalledWith(1280, 720, 8, 1.5, false);
  await vi.advanceTimersByTimeAsync(5000);
  expect(root.hasAttribute('data-quiet')).toBe(true);
  motion.matches = true;
  motion.dispatchEvent(new Event('change'));
  tick(0);
  expect(root.hasAttribute('data-quiet')).toBe(false);
});

it('distinguishes unsupported WebGL, interrupted transfers and graphics errors, then retries', async () => {
  create.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error('offline'));
  const { root, status, button } = await setup({ start: false });
  expect(root.dataset.state).toBe('error');
  expect(status.textContent).toContain('WebGL 2');
  expect(button('silent').hidden).toBe(true);
  button('start').click();
  await vi.dynamicImportSettled();
  expect(status.textContent).toContain('download');
  expect(create.mock.calls[1]![1].aborted).toBe(true);
  world.prime.mockRejectedValueOnce(new Error('full')).mockRejectedValueOnce(new Error('reduced'));
  button('start').click();
  await vi.dynamicImportSettled();
  expect(status.textContent).toContain('graphics');
  expect(world.dispose).toHaveBeenCalledTimes(2);
  expect(create).toHaveBeenCalledTimes(4);
  button('start').click();
  await vi.dynamicImportSettled();
  expect(root.dataset.state).toBe('ready');
});

it('reduces allocations behind the poster once, then retains that setting through playback and replay', async () => {
  world.prime.mockRejectedValueOnce(new Error('out of memory'));
  const { advance, button, canvas } = await setup();
  expect(create).toHaveBeenNthCalledWith(1, canvas, expect.any(AbortSignal), expect.any(Function), false);
  expect(create).toHaveBeenNthCalledWith(2, canvas, expect.any(AbortSignal), expect.any(Function), true);
  expect(create.mock.calls[0]![1].aborted).toBe(true);
  expect(world.dispose).toHaveBeenCalledOnce();
  expect(world.dispose.mock.invocationCallOrder[0]).toBeLessThan(create.mock.invocationCallOrder[1]!);
  expect(world.prime.mock.calls.map((call) => call.slice(0, 3))).toEqual([[1280, 720, 1.5], [960, 540, 1]]);
  advance(LENGTH);
  button('play').click();
  advance(2);
  expect(world.draw.mock.calls.every((call) => call[0] === 960 && call[1] === 540 && call[3] === 1)).toBe(true);
  expect(create).toHaveBeenCalledTimes(2);
});

it('preserves a deliberate start through a single reduced-memory graphics retry', async () => {
  const graphics = deferred<void>();
  create.mockImplementationOnce(async (_canvas, _signal, report) => {
    report('Preparing graphics');
    await graphics.promise;
    throw new Error('allocation');
  });
  const { root, canvas, button } = await setup({ start: false });
  button('silent').click();
  graphics.resolve();
  await vi.dynamicImportSettled();
  expect(create).toHaveBeenCalledTimes(2);
  expect(create).toHaveBeenLastCalledWith(canvas, expect.any(AbortSignal), expect.any(Function), true);
  expect(root.dataset.state).toBe('playing');
  expect(button('sound').ariaLabel).toBe('Unmute');
});

it('stops the score on a failed draw and restores the last completed frame on retry', async () => {
  const { audio, start, stop } = audioDevice();
  const { root, button, tick, advance } = await setup({ start: false });
  button('start').click();
  await vi.advanceTimersByTimeAsync(0);
  advance(9, audio);
  world.draw.mockImplementationOnce(() => {
    throw new Error('graphics');
  });
  audio.currentTime = 9.2;
  tick(0.2);
  expect(root.dataset.state).toBe('error');
  expect(stop).toHaveBeenCalledOnce();
  expect(world.dispose).toHaveBeenCalledOnce();
  audio.currentTime = 12;
  button('start').click();
  await vi.dynamicImportSettled();
  expect(world.draw.mock.lastCall?.[2]).toBe(9);
  expect(button('play').ariaLabel).toBe('Resume');
  button('play').click();
  await vi.advanceTimersByTimeAsync(0);
  expect(start).toHaveBeenLastCalledWith(12, 9);
});

it('restores the held frame with an explicit resume, aborts obsolete work and disposes once per world', async () => {
  const { canvas, root, button, tick, advance, disconnect } = await setup();
  advance(12);
  expect(canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))).toBe(false);
  expect(root.dataset.state).toBe('error');
  expect(create.mock.calls[0]![1].aborted).toBe(true);
  tick(10);
  canvas.dispatchEvent(new Event('webglcontextrestored'));
  await vi.dynamicImportSettled();
  expect(world.draw.mock.lastCall?.[2]).toBe(12);
  expect(root.dataset.state).toBe('paused');
  button('play').click();
  tick(1);
  expect(world.draw.mock.lastCall?.[2]).toBe(13);
  window.dispatchEvent(new PageTransitionEvent('pagehide'));
  expect(disconnect).toHaveBeenCalledOnce();
  expect(world.dispose).toHaveBeenCalledTimes(2);
  tick(1);
  expect(world.draw.mock.lastCall?.[2]).toBe(13);
});

it('discards an obsolete preflight and does not trigger its pending start on recovery', async () => {
  const first = deferred<void>();
  world.prime.mockReturnValueOnce(first.promise);
  const { button, canvas, root, status } = await setup({ start: false });
  button('silent').click();
  canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
  create.mock.calls[0]![2]('stale progress', 100);
  expect(status.textContent).not.toMatch(/stale/);
  expect(world.prime.mock.calls[0]![4].aborted).toBe(true);
  canvas.dispatchEvent(new Event('webglcontextrestored'));
  await vi.dynamicImportSettled();
  first.resolve();
  await vi.advanceTimersByTimeAsync(0);
  expect(root.dataset.state).toBe('ready');
  expect(world.dispose).toHaveBeenCalledOnce();
  expect(world.draw).not.toHaveBeenCalled();
});

it('freezes on an audio interruption and resumes the same cue only on request', async () => {
  const { audio, start, stop, gain, fetchAudio } = audioDevice();
  const { root, button, tick, advance } = await setup({ start: false });
  button('start').click();
  tick(2);
  expect(world.draw).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(0);
  expect(start).toHaveBeenCalledExactlyOnceWith(0, 0);
  expect(gain.value).toBe(0);
  expect(gain.setTargetAtTime).toHaveBeenCalledWith(1, 0, 0.003);
  advance(7, audio);
  // Web Audio advances in blocks of 128 samples at 48 kHz.
  for (let i = 1; i <= 60; i++) {
    audio.currentTime = 7 + Math.floor((i * 800 - 144) / 128) * 128 / 48000;
    tick(i === 1 ? 1 / 60 - 0.003 : 1 / 60);
    expect(world.draw.mock.lastCall?.[2]).toBe((210 + Math.floor(i / 2)) / 30);
  }
  audio.currentTime = 8;
  tick(0.003);
  press('m');
  expect(stop).toHaveBeenLastCalledWith(8.024);
  tick(0.5);
  audio.currentTime = 8.5;
  press('m');
  await vi.advanceTimersByTimeAsync(0);
  expect(start).toHaveBeenLastCalledWith(8.5, 8.5);
  expect(button('sound').ariaLabel).toBe('Mute');
  advance(3.5, audio);
  expect(world.draw.mock.lastCall?.[2]).toBe(12);
  audio.state = 'interrupted';
  audio.onstatechange();
  expect(stop).toHaveBeenLastCalledWith(12);
  expect(root.dataset.state).toBe('paused');
  expect(button('play').ariaLabel).toBe('Retry sound');
  expect(button('sound').ariaLabel).toBe('Resume muted');
  audio.state = 'running';
  audio.onstatechange();
  audio.currentTime = 16;
  tick(4);
  expect(world.draw.mock.lastCall?.[2]).toBe(12);
  expect(start).toHaveBeenCalledTimes(2);
  button('play').click();
  await vi.advanceTimersByTimeAsync(0);
  expect(start).toHaveBeenLastCalledWith(16, 12);
  advance(LENGTH - 12, audio);
  expect(button('play').ariaLabel).toBe('Replay');
  expect(button('sound').ariaLabel).toBe('Mute');
  button('play').click();
  await vi.advanceTimersByTimeAsync(0);
  expect(start).toHaveBeenLastCalledWith(LENGTH + 4, 0);
  expect(start).toHaveBeenCalledTimes(4);
  expect(fetchAudio).toHaveBeenCalledOnce();
  expect(audio.decodeAudioData).toHaveBeenCalledOnce();
});

it('uses fresh, plausible output timestamps without reversing the picture on a route change', async () => {
  const { audio } = audioDevice();
  const { button, tick } = await setup({ start: false });
  button('start').click();
  await vi.advanceTimersByTimeAsync(0);
  audio.currentTime = 1;
  tick(1);
  audio.currentTime = 2;
  audio.getOutputTimestamp.mockReturnValue({ contextTime: 1.78, performanceTime: 1980 });
  tick(1);
  expect(world.draw.mock.lastCall?.[2]).toBe(1.8);
  audio.currentTime += 0.2;
  tick(0.2);
  expect(world.draw.mock.lastCall?.[2]).toBe(2);
  audio.currentTime += 0.1;
  audio.getOutputTimestamp.mockReturnValue({ contextTime: 1.85, performanceTime: 2300 });
  tick(0.1);
  expect(world.draw.mock.lastCall?.[2]).toBe(2);
});

it('holds the last visible moment instead of skipping the landing after a long stall', async () => {
  const { audio, start, stop } = audioDevice();
  const { button, advance, tick } = await setup({ start: false });
  button('start').click();
  await vi.advanceTimersByTimeAsync(0);
  advance(16, audio);
  audio.currentTime = 20;
  tick(4);
  expect(stop).toHaveBeenCalledOnce();
  expect(world.draw.mock.lastCall?.[2]).toBe(16);
  expect(button('play').ariaLabel).toBe('Resume');
  button('play').click();
  await vi.advanceTimersByTimeAsync(0);
  expect(start).toHaveBeenLastCalledWith(20, 16);
  advance(1, audio);
  expect(world.draw.mock.lastCall?.[2]).toBe(17);
});

it('resumes a stalled interruption at the last visible cue on the first attempt', async () => {
  const { audio, start } = audioDevice();
  const { root, button, advance } = await setup({ start: false });
  button('start').click();
  await vi.advanceTimersByTimeAsync(0);
  advance(0.5, audio);
  audio.currentTime = 4;
  audio.state = 'interrupted';
  audio.onstatechange();
  audio.state = 'running';
  button('play').click();
  await vi.advanceTimersByTimeAsync(0);
  expect(start).toHaveBeenLastCalledWith(4, 0.5);
  advance(0.5, audio);
  expect(root.dataset.state).toBe('playing');
  expect(world.draw.mock.lastCall?.[2]).toBe(1);
});

it('lets the viewer change to muted during decoding without a late unmute', async () => {
  const { audio, start } = audioDevice();
  const decoding = deferred<{ duration: number }>();
  audio.decodeAudioData.mockReturnValueOnce(decoding.promise);
  const { root, button, tick } = await setup({ start: false });
  button('start').click();
  await vi.advanceTimersByTimeAsync(0);
  expect(root.querySelector('#status')?.textContent).toContain('Preparing sound');
  button('silent').click();
  tick(0.5);
  decoding.resolve({ duration: LENGTH });
  await vi.advanceTimersByTimeAsync(0);
  tick(0.5);
  expect(start).not.toHaveBeenCalled();
  expect(button('sound').ariaLabel).toBe('Unmute');
  expect(world.draw.mock.lastCall?.[2]).toBe(1);
});

it('cancels a queued sound start if the device suspends after decoding but before the picture is ready', async () => {
  const first = deferred<void>();
  world.prime.mockReturnValueOnce(first.promise);
  const { audio, start, fetchAudio } = audioDevice();
  const { root, button, status } = await setup({ start: false });
  button('start').click();
  await vi.advanceTimersByTimeAsync(0);
  audio.state = 'suspended';
  audio.onstatechange();
  audio.state = 'running';
  audio.onstatechange();
  first.resolve();
  await vi.advanceTimersByTimeAsync(0);
  expect(root.dataset.state).toBe('ready');
  expect(status.textContent).toContain('Sound interrupted');
  expect(start).not.toHaveBeenCalled();
  button('start').click();
  await vi.advanceTimersByTimeAsync(0);
  expect(start).toHaveBeenCalledExactlyOnceWith(0, 0);
  expect(fetchAudio).toHaveBeenCalledOnce();
});

it.each(['paused', 'ended'])('preserves the %s state on a late sound toggle or retry', async (state) => {
  const { audio, start } = audioDevice();
  const { button, root, advance } = await setup();
  advance(state === 'ended' ? LENGTH : 2);
  if (state === 'paused') button('play').click();
  const resume = deferred<void>();
  audio.resume.mockReturnValueOnce(resume.promise);
  press('m');
  press('m');
  resume.resolve();
  await vi.advanceTimersByTimeAsync(0);
  expect(root.dataset.state).toBe(state);
  audio.resume.mockRejectedValueOnce(new Error('blocked'));
  press('m');
  await vi.advanceTimersByTimeAsync(0);
  expect(button('play').ariaLabel).toBe('Retry sound');
  button('play').click();
  await vi.advanceTimersByTimeAsync(0);
  expect(button('sound').ariaLabel).toBe('Mute');
  expect(root.dataset.state).toBe(state);
  expect(start).not.toHaveBeenCalled();
});

it('keeps sound changes independent of pause and the end hold', async () => {
  const { audio, start } = audioDevice();
  const { root, button, advance } = await setup();
  advance(5);
  button('play').click();
  button('sound').click();
  await vi.advanceTimersByTimeAsync(0);
  expect(root.dataset.state).toBe('paused');
  expect(button('sound').ariaLabel).toBe('Mute');
  expect(start).not.toHaveBeenCalled();
  button('play').click();
  await vi.advanceTimersByTimeAsync(0);
  expect(start).toHaveBeenCalledExactlyOnceWith(0, 5);
  advance(LENGTH - 5, audio);
  button('sound').click();
  expect(button('play').ariaLabel).toBe('Replay');
  expect(button('sound').ariaLabel).toBe('Unmute');
  expect(world.draw.mock.lastCall?.[2]).toBe(LENGTH);
  button('play').click();
  expect(start).toHaveBeenCalledOnce();
  expect(world.draw.mock.lastCall?.[2]).toBe(0);
});

it('allows a stalled sound retry to be canceled or replaced with muted playback', async () => {
  const { audio, start } = audioDevice();
  const { button, tick, root } = await setup();
  tick(1);
  const resume = deferred<void>();
  audio.resume.mockReturnValue(resume.promise);
  button('sound').click();
  expect(button('play').ariaLabel).toBe('Cancel');
  button('play').click();
  expect(root.dataset.state).toBe('paused');
  button('sound').click();
  expect(button('sound').ariaLabel).toBe('Resume muted');
  button('sound').click();
  resume.resolve();
  await vi.advanceTimersByTimeAsync(0);
  tick(1);
  expect(start).not.toHaveBeenCalled();
  expect(world.draw.mock.lastCall?.[2]).toBe(2);
});

it('does not silently advance after a blocked sound choice or an incomplete download', async () => {
  const { audio, start } = audioDevice();
  audio.resume.mockRejectedValueOnce(new Error('blocked'));
  const { root, status, button, tick, advance } = await setup({ start: false });
  button('start').click();
  await vi.advanceTimersByTimeAsync(0);
  expect(root.dataset.state).toBe('ready');
  expect(status.textContent).toMatch(/Sound unavailable/);
  expect(button('silent').hidden).toBe(false);
  button('silent').click();
  advance(5);
  audio.decodeAudioData.mockResolvedValueOnce({ duration: LENGTH / 2 });
  button('sound').click();
  await vi.advanceTimersByTimeAsync(0);
  tick(5);
  expect(start).not.toHaveBeenCalled();
  expect(root.dataset.state).toBe('paused');
  expect(world.draw.mock.lastCall?.[2]).toBe(5);
  button('sound').click();
  tick(1);
  expect(world.draw.mock.lastCall?.[2]).toBe(6);
  expect(button('sound').ariaLabel).toBe('Unmute');
});

it('requires an explicit muted continuation if an interrupted context cannot resume', async () => {
  const { audio, start } = audioDevice();
  const { button, tick, advance, root } = await setup({ start: false });
  button('start').click();
  await vi.advanceTimersByTimeAsync(0);
  advance(9, audio);
  audio.state = 'suspended';
  audio.onstatechange();
  button('play').click();
  await vi.advanceTimersByTimeAsync(0);
  tick(20);
  expect(start).toHaveBeenCalledOnce();
  expect(root.dataset.state).toBe('paused');
  expect(button('sound').ariaLabel).toBe('Resume muted');
  button('sound').click();
  tick(1);
  expect(world.draw.mock.lastCall?.[2]).toBe(10);
});

it('closes the audio device and ignores a late decode when navigating away', async () => {
  const { audio, start } = audioDevice();
  const decoding = deferred<{ duration: number }>();
  audio.decodeAudioData.mockReturnValueOnce(decoding.promise);
  const { button } = await setup({ start: false });
  button('start').click();
  await vi.advanceTimersByTimeAsync(0);
  window.dispatchEvent(new PageTransitionEvent('pagehide'));
  decoding.resolve({ duration: LENGTH });
  await vi.advanceTimersByTimeAsync(0);
  expect(audio.close).toHaveBeenCalledOnce();
  expect(world.dispose).toHaveBeenCalledOnce();
  expect(start).not.toHaveBeenCalled();
});
