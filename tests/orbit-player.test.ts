import { afterEach, expect, it, vi } from 'vitest';
import { mountPortal } from '../scripts/orbit/main.ts';
import { INTRO, LENGTH, SETTLE } from '../scripts/orbit/motion.ts';
import { findAnchor } from '../scripts/orbit/paper.ts';
import { renderPage } from '../src/render.tsx';

let unmount: ReturnType<typeof mountPortal>;
afterEach(() => {
  unmount?.();
  unmount = undefined;
  vi.useRealTimers();
  localStorage.removeItem('orbit.mute');
});

function press(key: string) {
  window.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true }));
}

function setup({ reduced = false, saveData = false } = {}) {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', (q: string) => Object.assign(new EventTarget(), {
    matches: q.includes('reduced-motion') && reduced,
  }));
  vi.stubGlobal('navigator', { connection: { saveData } });
  vi.stubGlobal('innerWidth', 1280);
  vi.stubGlobal('innerHeight', 720);
  const { html } = renderPage('/cv/', { css: '/site.css' });
  document.body.innerHTML = new DOMParser().parseFromString(html, 'text/html').body.innerHTML;
  const page = document.querySelector<HTMLElement>('body > div')!;
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  const media = HTMLMediaElement.prototype;
  const play = vi.spyOn(media, 'play').mockResolvedValue();
  const pause = vi.spyOn(media, 'pause').mockImplementation(() => {});
  vi.spyOn(media, 'load').mockImplementation(() => {});
  vi.spyOn(media, 'paused', 'get').mockReturnValue(false);
  vi.spyOn(media, 'duration', 'get').mockReturnValue(LENGTH);
  const ready = vi.spyOn(media, 'readyState', 'get').mockReturnValue(4);
  const world = {
    prepare: vi.fn().mockResolvedValue(undefined),
    dispose: vi.fn(),
    cancel: vi.fn(),
    draw: vi.fn(() => true),
    ready: true,
    anchor: findAnchor(innerWidth, innerHeight),
  };
  const listen = vi.spyOn(document, 'addEventListener');
  const buildWorld = vi.fn((_canvas: HTMLCanvasElement, _video: HTMLVideoElement) => world);
  unmount = mountPortal(buildWorld);
  const trigger = document.querySelector<HTMLButtonElement>('#tide-glint')!;
  const click = listen.mock.calls.find(([type]) => type === 'click')![1] as EventListener;
  function tap(target: Element, detail = 1, pointerType = 'mouse', metaKey = false) {
    const preventDefault = vi.fn();
    click({ target, detail, pointerType, metaKey, isTrusted: true, button: 0, preventDefault, stopPropagation: vi.fn() } as unknown as MouseEvent);
    return preventDefault;
  }
  function start() {
    press(' ');
    return document.querySelector('video')!;
  }
  return { page, play, pause, ready, world, buildWorld, trigger, tap, start };
}

it('starts at the second o in Boo and can find a visible letter farther down the CV', () => {
  const { page } = setup();
  const paragraph = page.querySelector('article > header > p:last-of-type')!;
  const role = page.querySelector('h4')!;
  vi.spyOn(paragraph, 'getBoundingClientRect').mockReturnValue(new DOMRect(20, -300, 330, 120));
  vi.spyOn(role, 'getBoundingClientRect').mockReturnValue(new DOMRect(20, 375, 200, 24));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    measureText: () => ({
      actualBoundingBoxAscent: 9, actualBoundingBoxDescent: 0,
      fontBoundingBoxAscent: 12, fontBoundingBoxDescent: 3,
    }),
  } as unknown as CanvasRenderingContext2D);
  const range = document.createRange();
  range.getBoundingClientRect = () => new DOMRect(50, range.startContainer.parentElement === role ? 375 : -300, 8, 18);
  vi.spyOn(document, 'createRange').mockReturnValue(range);
  const intro = findAnchor(390, 844);
  expect(intro.node?.parentElement).toBe(paragraph);
  expect(intro.letters.slice(0, 3).map((g) => g.ch)).toEqual(['o', 'o', 'B']);
  expect(findAnchor(390, 844, true).node?.parentElement).toBe(role);
});

it('enters from the live CV and restores the original scroll, focus and text', () => {
  const { page, start, trigger, play, pause } = setup();
  const original = page.innerHTML;
  const restore = vi.fn();
  vi.stubGlobal('scrollTo', restore);
  vi.stubGlobal('scrollY', 175);
  trigger.focus();
  const video = start();
  expect(page.inert).toBe(true);
  expect(video.playsInline).toBe(true);
  expect(video.muted).toBe(false);
  expect(play).toHaveBeenCalledOnce();
  video.currentTime = 2;
  video.dispatchEvent(new Event('playing'));
  const transform = () => page.style.transform.replace(/\d+\.\d+/g, (n) => Number(n).toFixed(8));
  const forward = transform();
  expect(forward).toContain('perspective');
  expect(video.style.clipPath).toContain('circle');
  press(' ');
  expect(pause).toHaveBeenCalledOnce();
  press(' ');
  expect(play).toHaveBeenCalledTimes(2);
  press('m');
  expect(video.muted).toBe(true);
  video.currentTime = LENGTH - SETTLE - 2;
  video.dispatchEvent(new Event('seeked'));
  expect(transform()).toBe(forward);
  vi.stubGlobal('scrollY', 0);
  press('Escape');
  expect(page.style.transform).toBe('');
  expect(page.inert).toBe(false);
  expect(document.activeElement).toBe(trigger);
  expect(restore).toHaveBeenCalledWith({ left: 0, top: 175, behavior: 'instant' });
  expect(page.innerHTML).toBe(original);
  expect(document.querySelector('video')).toBeNull();
  expect(start().muted).toBe(true);
});

it('starts on primary clicks and touch, preserving modified and keyboard links', () => {
  const { tap, play, page } = setup();
  const link = page.querySelector('a')!;
  expect(tap(link, 0, '')).not.toHaveBeenCalled();
  expect(tap(link, 1, 'mouse', true)).not.toHaveBeenCalled();
  page.click();
  expect(play).not.toHaveBeenCalled();
  for (const target of [link, page, document.body, page.querySelector('h1')!]) {
    expect(tap(target, 0, 'touch')).toHaveBeenCalledOnce();
    document.querySelector<HTMLElement>('#tide-film')!.click();
    expect(document.querySelector('video')).toBeNull();
  }
  expect(tap(link)).toHaveBeenCalledOnce();
  expect(play).toHaveBeenCalledTimes(5);
});

it('uses submitted frame timestamps and leaves the middle to the native player', async () => {
  const { start, world, buildWorld } = setup();
  await vi.advanceTimersByTimeAsync(30);
  expect(world.prepare).toHaveBeenCalledOnce();
  const video = buildWorld.mock.calls[0]![1];
  let pending: VideoFrameRequestCallback | undefined;
  video.requestVideoFrameCallback = (fn) => {
    pending = fn;
    return 1;
  };
  video.cancelVideoFrameCallback = () => {
    pending = undefined;
  };
  expect(start()).toBe(video);
  video.dispatchEvent(new Event('playing'));
  function present(mediaTime: number, presentedFrames: number) {
    const fn = pending!;
    pending = undefined;
    fn(0, { mediaTime, presentedFrames } as VideoFrameCallbackMetadata);
  }
  present(INTRO / 2, 1);
  expect(world.draw).toHaveBeenCalledWith(0.5, false, false);
  expect(video.currentTime).toBe(0);
  present(10, 2);
  expect(pending).toBeUndefined();
  expect(video.style.opacity).toBe('1');
  expect(document.querySelector('canvas')?.hidden).toBe(true);
  video.currentTime = LENGTH - SETTLE - INTRO / 2;
  video.dispatchEvent(new Event('timeupdate'));
  expect(world.draw).toHaveBeenLastCalledWith(expect.closeTo(0.5), true, false);
  video.dispatchEvent(new Event('ended'));
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(world.dispose).toHaveBeenCalledOnce();
});

it('keeps one clock across rotation and retries a decode failure at the same position', () => {
  const { start, play } = setup();
  const video = start();
  vi.spyOn(video, 'videoWidth', 'get').mockReturnValue(1920);
  vi.spyOn(video, 'videoHeight', 'get').mockReturnValue(1080);
  video.currentTime = 22;
  vi.stubGlobal('innerWidth', 390);
  vi.stubGlobal('innerHeight', 844);
  window.dispatchEvent(new Event('resize'));
  expect(video.style.objectFit).toBe('contain');
  expect(video.src).toMatch(/\/wide\.mp4$/);
  expect(play).toHaveBeenCalledOnce();
  Object.defineProperty(video, 'error', { value: { code: 3 } });
  video.dispatchEvent(new Event('error'));
  expect(video.src).toMatch(/\/lite-tall\.mp4$/);
  expect(video.currentTime).toBe(22);
  expect(play).toHaveBeenCalledTimes(2);
  video.dispatchEvent(new Event('error'));
  expect(document.querySelector('video')).toBeNull();
  expect(start().src).toMatch(/\/tall\.mp4$/);
});

it('respects reduced motion and recovers from blocked audio by user gesture', async () => {
  const { page, start, play, world } = setup({ reduced: true });
  play.mockRejectedValueOnce(new DOMException('Blocked', 'NotAllowedError'));
  await vi.advanceTimersByTimeAsync(100);
  const video = start();
  await Promise.resolve();
  expect(video.muted).toBe(true);
  expect(play).toHaveBeenCalledTimes(2);
  const sound = document.querySelector<HTMLButtonElement>('#tide-film button')!;
  expect(sound.hidden).toBe(false);
  sound.click();
  expect(video.muted).toBe(false);
  video.currentTime = 1;
  video.dispatchEvent(new Event('playing'));
  expect(page.style.transform).toBe('');
  expect(video.style.clipPath).toBe('');
  expect(world.prepare).not.toHaveBeenCalled();
  video.dispatchEvent(new Event('ended'));
  expect(document.documentElement.hasAttribute('data-tide-film')).toBe(false);
});

it('backs off to the smaller file on a stall and unlocks the CV if it also fails', () => {
  const { ready, start, page } = setup();
  ready.mockReturnValue(1);
  const video = start();
  vi.advanceTimersByTime(18000);
  expect(video.src).toMatch(/\/lite\.mp4$/);
  vi.advanceTimersByTime(18000);
  expect(page.inert).toBe(false);
  expect(document.querySelector('video')).toBeNull();
});

it('skips metadata preload for data saver and recovers from a failed GPU warmup', async () => {
  const { trigger, start, world } = setup({ saveData: true });
  const setSource = vi.spyOn(HTMLMediaElement.prototype, 'src', 'set');
  world.prepare.mockRejectedValueOnce(new Error('GPU unavailable'));
  await vi.advanceTimersByTimeAsync(30);
  trigger.focus();
  expect(setSource).not.toHaveBeenCalled();
  expect(world.dispose).toHaveBeenCalledOnce();
  const video = start();
  expect(video.src).toMatch(/\/lite\.mp4$/);
  video.currentTime = 3;
  video.dispatchEvent(new Event('playing'));
  expect(video.style.clipPath).toContain('circle');
});

it('resumes on visibility changes only if playback was running', () => {
  const { start, play, pause } = setup();
  const hidden = vi.spyOn(document, 'hidden', 'get');
  start();
  for (const expected of [2, 2]) {
    hidden.mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(pause).toHaveBeenCalled();
    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(play).toHaveBeenCalledTimes(expected);
    press(' ');
  }
});
