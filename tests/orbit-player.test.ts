import { afterEach, expect, it, vi } from 'vitest';
import { mountOrbit } from '../scripts/orbit/main.ts';
import { LENGTH } from '../scripts/orbit/motion.ts';
import type { createWorld } from '../scripts/orbit/world.ts';
import { renderPage } from '../src/render.tsx';

type World = NonNullable<Awaited<ReturnType<typeof createWorld>>>;
const world = vi.hoisted(() => ({ draw: vi.fn<World['draw']>(), dispose: vi.fn() }));
const create = vi.hoisted(() => vi.fn().mockResolvedValue(world));
vi.mock('../scripts/orbit/world.ts', () => ({ createWorld: create }));

let unmount: ReturnType<typeof mountOrbit>;
afterEach(() => {
  unmount?.();
  unmount = undefined;
  for (const key of ['fullscreenEnabled', 'fullscreenElement', 'exitFullscreen']) Reflect.deleteProperty(document, key);
  vi.useRealTimers();
});

function press(key: string) {
  window.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true }));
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
  vi.stubGlobal('matchMedia', () => ({ matches: reduced }));
  const { html } = renderPage('/orbit/', { css: '/site.css', orbit: { script: '/main.js', css: '/orbit.css' } });
  document.body.innerHTML = new DOMParser().parseFromString(html, 'text/html').body.innerHTML;
  const root = document.getElementById('orbit')!;
  const canvas = root.querySelector('canvas')!;
  const button = (id: string) => root.querySelector<HTMLButtonElement>('#' + id)!;
  const size = { width: mobile ? 390 : 1280, height: mobile ? 844 : 720 };
  vi.spyOn(root, 'clientWidth', 'get').mockImplementation(() => size.width);
  vi.spyOn(root, 'clientHeight', 'get').mockImplementation(() => size.height);
  const enter = vi.fn().mockResolvedValue(undefined);
  const exit = vi.fn().mockResolvedValue(undefined);
  if (fullscreen) {
    Object.assign(document, { fullscreenEnabled: true, exitFullscreen: exit });
    Object.assign(root, { requestFullscreen: enter });
  }
  let frame: FrameRequestCallback | undefined;
  let now = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  vi.stubGlobal('requestAnimationFrame', (next: FrameRequestCallback) => {
    frame = next;
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', () => {
    frame = undefined;
  });
  function tick(seconds: number) {
    now += seconds * 1000;
    const draw = frame;
    frame = undefined;
    draw?.(now);
  }
  unmount = mountOrbit();
  expect(root.dataset.state).toBe('loading');
  await vi.dynamicImportSettled();
  if (start) {
    expect(root.dataset.state).toBe('ready');
    button('silent').click();
  }
  return { root, canvas, button, tick, size, viewport, resize: () => resize(), disconnect, enter, exit };
}

it('reports asset progress and clears the download count before the first frame', async () => {
  const loading: string[][] = [];
  create.mockImplementationOnce((_canvas, _signal, report: Parameters<typeof createWorld>[2]) => {
    for (const [stage, size] of [['Loading islands and light', 9], ['Preparing the first frame']] as const) {
      report(stage, size);
      loading.push([document.getElementById('status')!.textContent, document.getElementById('download')!.textContent]);
    }
    return Promise.resolve(world);
  });
  const { root } = await setup({ start: false });
  expect(loading).toEqual([['Loading islands and light', '9 MB'], ['Preparing the first frame', '']]);
  expect(root.dataset.state).toBe('ready');
});

it('waits for a deliberate start even after resizing, a tab switch and GPU recovery', async () => {
  const fetchAudio = vi.fn();
  vi.stubGlobal('fetch', fetchAudio);
  const { root, canvas, button, tick, size, resize } = await setup({ start: false });
  expect(button('start').textContent).toBe('Play with sound');
  expect(root.querySelector('#notice')?.textContent).toContain('0:30');
  expect(button('silent').hidden).toBe(false);
  tick(120);
  expect(world.draw).toHaveBeenCalledOnce();
  size.width = 960;
  resize();
  tick(1);
  expect(world.draw.mock.lastCall?.slice(0, 3)).toEqual([960, 720, 0]);
  document.dispatchEvent(new Event('visibilitychange'));
  canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
  canvas.dispatchEvent(new Event('webglcontextrestored'));
  await vi.dynamicImportSettled();
  tick(30);
  expect(root.dataset.state).toBe('ready');
  expect(world.draw.mock.calls.every((call) => call[2] === 0)).toBe(true);
  expect(fetchAudio).not.toHaveBeenCalled();
  button('silent').click();
  tick(1);
  expect(root.dataset.state).toBe('playing');
  expect(world.draw.mock.lastCall?.[2]).toBe(1);
  canvas.click();
  expect(button('sound').ariaLabel).toBe('Unmute');
  expect(fetchAudio).not.toHaveBeenCalled();
});

it('holds the final frame until manual replay without reloading the world', async () => {
  const { root, canvas, button, tick, resize } = await setup({ mobile: true });
  expect(create).toHaveBeenCalledWith(canvas, expect.any(AbortSignal), expect.any(Function));
  expect(root.querySelector('video')).toBeNull();
  expect(root.dataset.state).toBe('playing');
  expect(button('sound').ariaLabel).toBe('Unmute');
  expect(button('fullscreen').hidden).toBe(true);
  expect(world.draw).toHaveBeenCalledWith(390, 844, 0, 0, 0, expect.any(Number), false);
  tick(10);
  tick(8);
  tick(11.99);
  expect(root.dataset.state).toBe('playing');
  tick(0.02);
  tick(1);
  expect(world.draw.mock.calls.map((call) => call[2])).toEqual([0, 10, 18, 899 / 30, 30]);
  expect(root.dataset.state).toBe('ended');
  expect(button('start').hidden).toBe(true);
  expect(button('play').ariaLabel).toBe('Replay');
  resize();
  tick(1);
  expect(world.draw.mock.lastCall?.[2]).toBe(LENGTH);
  button('play').click();
  tick(0);
  expect(world.draw.mock.lastCall?.[2]).toBe(0);
  expect(root.dataset.state).toBe('playing');
  tick(LENGTH);
  canvas.click();
  tick(1);
  expect(world.draw.mock.lastCall?.[2]).toBe(1);
  expect(button('sound').ariaLabel).toBe('Unmute');
  expect(create).toHaveBeenCalledTimes(1);
});

it('fits browser bar changes and rotation at the same time, even when paused', async () => {
  const { root, size, tick, resize, viewport } = await setup({ mobile: true });
  tick(23);
  press(' ');
  expect(root.dataset.state).toBe('paused');
  size.height = 664;
  viewport.dispatchEvent(new Event('resize'));
  tick(1);
  expect(world.draw.mock.lastCall?.slice(0, 3)).toEqual([390, 664, 23]);
  size.width = 844;
  size.height = 390;
  resize();
  tick(4);
  expect(world.draw.mock.lastCall?.slice(0, 3)).toEqual([844, 390, 23]);
  press(' ');
  tick(1);
  expect(world.draw.mock.lastCall?.slice(0, 3)).toEqual([844, 390, 24]);
  expect(create).toHaveBeenCalledTimes(1);
});

it('suspends in the background, restores the context at the same point and cleans up on exit', async () => {
  const { canvas, root, tick, disconnect } = await setup();
  tick(12);
  const hidden = vi.spyOn(document, 'hidden', 'get');
  hidden.mockReturnValue(true);
  document.dispatchEvent(new Event('visibilitychange'));
  tick(20);
  hidden.mockReturnValue(false);
  document.dispatchEvent(new Event('visibilitychange'));
  tick(1);
  expect(world.draw.mock.lastCall?.[2]).toBe(13);
  expect(canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))).toBe(false);
  expect(root.dataset.state).toBe('loading');
  tick(10);
  canvas.dispatchEvent(new Event('webglcontextrestored'));
  await vi.dynamicImportSettled();
  tick(1);
  expect(world.draw.mock.lastCall?.[2]).toBe(14);
  window.dispatchEvent(new PageTransitionEvent('pagehide'));
  expect(disconnect).toHaveBeenCalledOnce();
  expect(world.dispose).toHaveBeenCalledTimes(2);
  tick(1);
  expect(world.draw.mock.lastCall?.[2]).toBe(14);
});

it('reacts to a touch drag without turning on audio and eases back to center', async () => {
  const { canvas, button, tick } = await setup({ mobile: true });
  const pointer = (type: string, clientX: number) => canvas.dispatchEvent(
    new PointerEvent(type, { pointerType: 'touch', clientX, clientY: 300 }),
  );
  pointer('pointerdown', 20);
  pointer('pointermove', 350);
  tick(0.1);
  const offset = world.draw.mock.lastCall?.[3];
  expect(offset).toBeGreaterThan(0);
  expect(offset).toBeLessThan(1);
  pointer('pointerup', 350);
  canvas.click();
  expect(button('sound').ariaLabel).toBe('Unmute');
  tick(1);
  expect(world.draw.mock.lastCall?.[3]).toBeCloseTo(0);
  tick(LENGTH);
  const draws = world.draw.mock.calls.length;
  pointer('pointerdown', 300);
  pointer('pointermove', 10);
  pointer('pointerup', 10);
  canvas.click();
  tick(1);
  expect(world.draw).toHaveBeenCalledTimes(draws);
  expect(button('play').ariaLabel).toBe('Replay');
});

it('supports fullscreen on the entire scene and honors reduced motion', async () => {
  const { button, canvas, tick, enter, exit } = await setup({ fullscreen: true, reduced: true });
  press('f');
  expect(enter).toHaveBeenCalledOnce();
  Object.assign(document, { fullscreenElement: canvas.parentElement });
  document.dispatchEvent(new Event('fullscreenchange'));
  expect(button('fullscreen').ariaLabel).toBe('Exit fullscreen');
  canvas.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', clientX: 12 }));
  tick(1);
  expect(world.draw).toHaveBeenLastCalledWith(1280, 720, 1, 0, 0, expect.any(Number), true);
  button('fullscreen').click();
  expect(exit).toHaveBeenCalledOnce();
});

it('offers a retry for missing WebGL or a failed model load', async () => {
  create.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error('offline'));
  const { root, button } = await setup({ start: false });
  expect(root.dataset.state).toBe('error');
  expect(root.textContent).toContain('WebGL 2');
  button('start').click();
  await vi.dynamicImportSettled();
  expect(root.dataset.state).toBe('error');
  button('start').click();
  await vi.dynamicImportSettled();
  expect(root.dataset.state).toBe('ready');
});

it.each([30, 60, 90, 120, 144])('shows each film frame once on a %i Hz display', async (hz) => {
  const { tick, root } = await setup();
  for (let i = 0; i < hz * LENGTH; i++) tick(1 / hz);
  tick(0.001);
  expect(world.draw.mock.calls.map((call) => call[2])).toEqual(Array.from({ length: 901 }, (_, i) => i / 30));
  expect(root.dataset.state).toBe('ended');
});

it('adjusts extra supersampling without slowing the clock or undersampling', async () => {
  const { tick } = await setup();
  expect(world.draw.mock.lastCall?.[5]).toBe(1);
  for (let i = 0; i < 216; i++) tick(1 / 30);
  const high = world.draw.mock.lastCall![5];
  for (let i = 0; i < 12; i++) tick(1 / 24);
  expect(world.draw.mock.lastCall![5]).toBeLessThan(high);
  for (let i = 0; i < 48; i++) tick(1 / 20);
  const reduced = world.draw.mock.lastCall![5];
  expect(reduced).toBe(1);
  expect(world.draw.mock.lastCall?.[2]).toBeCloseTo(10.1);
  for (let i = 0; i < 144; i++) tick(1 / 60);
  expect(world.draw.mock.lastCall?.[5]).toBeGreaterThan(reduced);
});

it('joins the score after decoding, follows audio time and resumes in sync after a call', async () => {
  const source = { start: vi.fn(), connect: vi.fn(), disconnect: vi.fn(), stop: vi.fn() };
  const gain = { value: 1, setTargetAtTime: vi.fn() };
  const audio = {
    currentTime: 0,
    state: 'running',
    onstatechange: () => {},
    resume: vi.fn().mockResolvedValue(undefined),
    close: vi.fn(),
    decodeAudioData: vi.fn().mockResolvedValue({ duration: LENGTH }),
    createGain: () => ({ gain, connect: vi.fn(), disconnect: vi.fn() }),
    createBufferSource() { return Object.assign(source, { context: this }); },
  };
  vi.stubGlobal('AudioContext', class {
    constructor() { return audio; }
  });
  const load = vi.fn().mockResolvedValue({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(1)) });
  vi.stubGlobal('fetch', load);
  const { root, tick, button } = await setup({ start: false });
  expect(load).not.toHaveBeenCalled();
  press(' ');
  expect(root.dataset.state).toBe('starting');
  tick(2);
  expect(world.draw.mock.lastCall?.[2]).toBe(0);
  await vi.advanceTimersByTimeAsync(0);
  expect(source.start).toHaveBeenCalledWith(0, 0);
  expect(root.dataset.state).toBe('playing');
  audio.currentTime = 7;
  tick(7);
  // Start between refreshes. Web Audio advances in blocks of 128 samples at 48 kHz.
  for (let frame = 1; frame <= 60; frame++) {
    audio.currentTime = 7 + Math.floor((frame * 800 - 144) / 128) * 128 / 48000;
    tick(frame === 1 ? 1 / 60 - 0.003 : 1 / 60);
    expect(world.draw.mock.lastCall![2]).toBe((210 + Math.floor(frame / 2)) / 30);
  }
  audio.currentTime = 8;
  tick(0.003);
  press('m');
  tick(0.5);
  audio.currentTime = 8.5;
  press('m');
  await vi.advanceTimersByTimeAsync(0);
  expect(source.start).toHaveBeenCalledWith(0, 8.5);
  expect(gain.value).toBe(0);
  expect(gain.setTargetAtTime).toHaveBeenCalledWith(1, 0, 0.003);
  expect(source).not.toMatchObject({ loop: true });
  expect(button('sound').ariaLabel).toBe('Mute');
  audio.currentTime = 12;
  tick(4);
  expect(world.draw.mock.lastCall?.[2]).toBe(12);
  expect(source.start).toHaveBeenCalledTimes(2);
  expect(source.stop).toHaveBeenCalledOnce();
  audio.state = 'interrupted';
  audio.onstatechange();
  expect(source.stop).toHaveBeenLastCalledWith(12);
  tick(2);
  expect(world.draw.mock.lastCall?.[2]).toBe(14);
  audio.state = 'running';
  audio.onstatechange();
  expect(source.start).toHaveBeenLastCalledWith(0, 14);
  press(' ');
  expect(gain.setTargetAtTime).toHaveBeenLastCalledWith(0, 12, 0.003);
  expect(source.stop).toHaveBeenLastCalledWith(12.024);
  tick(10);
  audio.currentTime += 10;
  press(' ');
  expect(source.start).toHaveBeenLastCalledWith(0, 14);
  audio.currentTime += LENGTH - 14;
  tick(LENGTH - 14);
  expect(button('play').ariaLabel).toBe('Replay');
  const starts = source.start.mock.calls.length;
  tick(LENGTH);
  expect(source.start).toHaveBeenCalledTimes(starts);
  press(' ');
  expect(source.start).toHaveBeenLastCalledWith(0, 0);
  press('m');
  tick(1);
  expect(button('sound').ariaLabel).toBe('Unmute');
  expect(world.draw.mock.lastCall?.[2]).toBe(1);
  expect(load).toHaveBeenCalledOnce();
});

it('continues rendering muted if sound is unavailable', async () => {
  vi.stubGlobal('AudioContext', undefined);
  const { button, tick } = await setup();
  button('sound').click();
  await vi.advanceTimersByTimeAsync(0);
  expect(button('sound').ariaLabel).toBe('Unmute');
  tick(20);
  expect(world.draw.mock.lastCall?.[2]).toBe(20);
});

it('keeps the silent choice available if audio is blocked', async () => {
  vi.stubGlobal('AudioContext', undefined);
  const { root, button, tick } = await setup({ start: false });
  button('start').click();
  await vi.advanceTimersByTimeAsync(0);
  expect(root.dataset.state).toBe('ready');
  expect(root.querySelector('#status')?.textContent).toMatch(/Sound unavailable/);
  expect(button('silent').hidden).toBe(false);
  button('silent').click();
  tick(1);
  expect(world.draw.mock.lastCall?.[2]).toBe(1);
  expect(button('sound').ariaLabel).toBe('Unmute');
});

it('lets viewers play muted while the score decodes without unmuting when it finishes', async () => {
  let finish: () => void;
  const decode = new Promise<{ duration: number }>((resolve) => {
    finish = () => resolve({ duration: LENGTH });
  });
  const source = vi.fn();
  vi.stubGlobal('AudioContext', class {
    state = 'running';
    resume = vi.fn().mockResolvedValue(undefined);
    decodeAudioData = () => decode;
    createBufferSource = source;
    close = vi.fn();
  });
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(1)) }));
  const { root, button, tick } = await setup({ start: false });
  button('start').click();
  await vi.advanceTimersByTimeAsync(0);
  expect(root.dataset.state).toBe('starting');
  expect(button('silent').hidden).toBe(false);
  button('silent').click();
  tick(0.5);
  finish!();
  await vi.advanceTimersByTimeAsync(0);
  tick(0.5);
  expect(source).not.toHaveBeenCalled();
  expect(root.dataset.state).toBe('playing');
  expect(button('sound').ariaLabel).toBe('Unmute');
  expect(world.draw.mock.lastCall?.[2]).toBe(1);
});
