import { afterEach, expect, it, vi } from 'vitest';
import { mountOrbit } from '../scripts/orbit/main.ts';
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

async function setup({ mobile = false, reduced = false, fullscreen = false } = {}) {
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
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduced-motion') ? reduced : mobile }));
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
  return { root, canvas, button, tick, size, viewport, resize: () => resize(), disconnect, enter, exit };
}

it('holds the final frame until manual replay without reloading the world', async () => {
  const { root, canvas, button, tick, resize } = await setup({ mobile: true });
  expect(create).toHaveBeenCalledWith(canvas, expect.any(AbortSignal), true);
  expect(root.querySelector('video')).toBeNull();
  expect(root.dataset.state).toBe('playing');
  expect(button('sound').ariaLabel).toBe('Unmute');
  expect(button('fullscreen').hidden).toBe(true);
  expect(world.draw).toHaveBeenCalledWith(390, 844, 0, 0, 0, expect.any(Number), false);
  tick(10);
  tick(24.2);
  tick(17.8);
  tick(8.2);
  tick(121.25);
  expect(world.draw.mock.calls.map((call) => call[2])).toEqual([0, 10, 34.2, 52, 60]);
  expect(root.dataset.state).toBe('ended');
  expect(button('start').hidden).toBe(true);
  expect(button('play').ariaLabel).toBe('Replay');
  resize();
  tick(1);
  expect(world.draw.mock.lastCall?.[2]).toBe(60);
  button('play').click();
  tick(0);
  expect(world.draw.mock.lastCall?.[2]).toBe(0);
  expect(root.dataset.state).toBe('playing');
  tick(60);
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
  tick(60);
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
  const { root, button } = await setup();
  expect(root.dataset.state).toBe('error');
  expect(root.textContent).toContain('WebGL 2');
  button('start').click();
  await vi.dynamicImportSettled();
  expect(root.dataset.state).toBe('error');
  button('start').click();
  await vi.dynamicImportSettled();
  expect(root.dataset.state).toBe('playing');
});

it('reduces the actual drawing size on slow frames, then recovers without slowing the clock', async () => {
  const { canvas, size, tick } = await setup();
  canvas.width = size.width;
  canvas.height = size.height;
  for (let i = 0; i < 432; i++) tick(1 / 60);
  for (let i = 0; i < 36; i++) tick(1 / 30);
  const reduced = world.draw.mock.lastCall![5];
  expect(reduced).toBeLessThan(canvas.width * canvas.height);
  expect(world.draw.mock.lastCall?.[2]).toBeCloseTo(8.4);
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
    decodeAudioData: vi.fn().mockResolvedValue({ duration: 60 }),
    createGain: () => ({ gain, connect: vi.fn(), disconnect: vi.fn() }),
    createBufferSource() { return Object.assign(source, { context: this }); },
  };
  vi.stubGlobal('AudioContext', class {
    constructor() { return audio; }
  });
  const load = vi.fn().mockResolvedValue({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(1)) });
  vi.stubGlobal('fetch', load);
  const { canvas, tick, button } = await setup();
  expect(load).not.toHaveBeenCalled();
  tick(8);
  canvas.click();
  tick(0.5);
  await vi.advanceTimersByTimeAsync(0);
  expect(source.start).toHaveBeenCalledWith(0, 8.5);
  expect(gain.value).toBe(0);
  expect(gain.setTargetAtTime).toHaveBeenCalledWith(1, 0, 0.003);
  expect(source).not.toMatchObject({ loop: true });
  expect(button('sound').ariaLabel).toBe('Mute');
  audio.currentTime = 3.5;
  tick(4);
  expect(world.draw.mock.lastCall?.[2]).toBe(12);
  expect(source.start).toHaveBeenCalledOnce();
  expect(source.stop).not.toHaveBeenCalled();
  audio.state = 'interrupted';
  audio.onstatechange();
  expect(source.stop).toHaveBeenLastCalledWith(3.5);
  tick(2);
  expect(world.draw.mock.lastCall?.[2]).toBe(14);
  audio.state = 'running';
  audio.onstatechange();
  expect(source.start).toHaveBeenLastCalledWith(0, 14);
  press(' ');
  expect(gain.setTargetAtTime).toHaveBeenLastCalledWith(0, 3.5, 0.003);
  expect(source.stop).toHaveBeenLastCalledWith(3.524);
  tick(10);
  audio.currentTime += 10;
  press(' ');
  expect(source.start).toHaveBeenLastCalledWith(0, 14);
  audio.currentTime += 46;
  tick(46);
  expect(button('play').ariaLabel).toBe('Replay');
  const starts = source.start.mock.calls.length;
  tick(60);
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
  const { canvas, button, tick } = await setup();
  canvas.click();
  await vi.advanceTimersByTimeAsync(0);
  expect(button('sound').ariaLabel).toBe('Unmute');
  tick(20);
  expect(world.draw.mock.lastCall?.[2]).toBe(20);
});
