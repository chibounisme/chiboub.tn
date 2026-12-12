import { afterEach, expect, it, vi } from 'vitest';
import { mountFilm } from '../scripts/orbit/main.ts';
import { INTRO, LENGTH, OUTRO, phase, radius } from '../scripts/orbit/motion.ts';
import { renderPage } from '../src/render.tsx';

const world = vi.hoisted(() => ({
  prepare: vi.fn().mockResolvedValue(undefined),
  draw: vi.fn(() => true),
  dispose: vi.fn(),
}));
vi.mock('../scripts/orbit/world.ts', () => ({ createWorld: () => world }));

let unmount: ReturnType<typeof mountFilm>;
afterEach(() => {
  unmount?.();
  unmount = undefined;
  for (const key of ['fullscreenEnabled', 'fullscreenElement', 'exitFullscreen']) Reflect.deleteProperty(document, key);
  vi.useRealTimers();
});

function press(key: string) {
  window.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true }));
}

function setup({ portrait = false, reduced = false, saveData = false, blocked = false, native = false, standard = false } = {}) {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', (query: string) => Object.assign(new EventTarget(), {
    matches: query.includes('reduced-motion') && reduced,
  }));
  vi.stubGlobal('navigator', { connection: { saveData } });
  vi.stubGlobal('innerWidth', portrait ? 390 : 1280);
  vi.stubGlobal('innerHeight', portrait ? 844 : 720);
  const { html } = renderPage('/orbit/', { css: '/site.css', orbit: { script: '/main.js', css: '/orbit.css' } });
  document.body.innerHTML = new DOMParser().parseFromString(html, 'text/html').body.innerHTML;
  const root = document.getElementById('orbit')!;
  const video = root.querySelector('video')!;
  const canvas = root.querySelector('canvas')!;
  const button = (id: string) => root.querySelector<HTMLButtonElement>('#' + id)!;

  const media = HTMLMediaElement.prototype;
  const paused = vi.spyOn(media, 'paused', 'get').mockReturnValue(true);
  const ready = vi.spyOn(media, 'readyState', 'get').mockReturnValue(4);
  vi.spyOn(media, 'duration', 'get').mockReturnValue(LENGTH);
  vi.spyOn(media, 'load').mockImplementation(() => {});
  const play = vi.spyOn(media, 'play').mockImplementation(() => {
    paused.mockReturnValue(false);
    return Promise.resolve();
  });
  if (blocked) play.mockRejectedValueOnce(new DOMException('Blocked', 'NotAllowedError'));
  const pause = vi.spyOn(media, 'pause').mockImplementation(() => {
    paused.mockReturnValue(true);
  });
  const send = (type: string) => video.dispatchEvent(new Event(type));
  const enter = vi.fn();
  const exit = vi.fn();
  if (native) Object.assign(video, { webkitEnterFullscreen: enter, webkitExitFullscreen: exit });
  if (standard) {
    Object.assign(document, { fullscreenEnabled: true, exitFullscreen: exit });
    Object.assign(root, { requestFullscreen: enter });
  }
  let pending: VideoFrameRequestCallback | undefined;
  let frames = 0;
  video.requestVideoFrameCallback = (callback) => {
    pending = callback;
    return ++frames;
  };
  video.cancelVideoFrameCallback = () => {
    pending = undefined;
  };
  function present(time: number) {
    const callback = pending!;
    pending = undefined;
    video.currentTime = time;
    callback(0, { mediaTime: time, presentedFrames: frames } as VideoFrameCallbackMetadata);
  }
  unmount = mountFilm();
  return { root, canvas, video, button, play, pause, ready, send, present, enter, exit, pending: () => !!pending };
}

it('automatically requests a single muted portrait film and reveals controls on playback', () => {
  const { root, video, play, send, button } = setup({ portrait: true });
  expect(play).toHaveBeenCalledOnce();
  expect(video.muted).toBe(true);
  expect(video.src).toMatch(/\/tall.mp4$/);
  expect(root.dataset.state).toBe('loading');
  expect(button('controls').hidden).toBe(true);
  send('playing');
  expect(root.dataset.state).toBe('playing');
  expect(button('controls').hidden).toBe(false);
  expect(button('fullscreen').hidden).toBe(true);
  expect(video.style.clipPath).toContain('circle(7px');
  vi.advanceTimersByTime(5000);
  expect(root.hasAttribute('data-quiet')).toBe(true);
  root.click();
  expect(root.hasAttribute('data-quiet')).toBe(false);
  expect(video.muted).toBe(false);
  send('volumechange');
  expect(button('sound').getAttribute('aria-label')).toBe('Mute');
  press('m');
  expect(video.muted).toBe(true);
  button('sound').click();
  expect(video.muted).toBe(false);
});

it('offers a user gesture if muted autoplay is blocked, without retrying the network', async () => {
  const { video, play, button, root } = setup({ blocked: true });
  await Promise.resolve();
  expect(root.dataset.state).toBe('blocked');
  expect(button('start').textContent).toBe('Play film');
  expect(video.src).toMatch(/\/wide.mp4$/);
  button('start').click();
  expect(video.muted).toBe(false);
  expect(play).toHaveBeenCalledTimes(2);
  expect(button('start').hidden).toBe(true);
});

it('shows a play button if autoplay stays pending with enough video buffered', () => {
  const { root, button, play } = setup();
  vi.advanceTimersByTime(18000);
  expect(play).toHaveBeenCalledOnce();
  expect(root.dataset.state).toBe('blocked');
  expect(button('start').hidden).toBe(false);
});

it('uses the video clock at both edges, sleeps through the middle and releases on navigation', async () => {
  const { video, canvas, send, present, pending } = setup();
  await vi.dynamicImportSettled();
  send('playing');
  expect(canvas.hidden).toBe(false);
  present(2.4);
  expect(world.draw).toHaveBeenLastCalledWith(1280, 720, radius(0.5, 1280, 720), 0.5, false, false);
  present(INTRO);
  expect(canvas.hidden).toBe(true);
  expect(pending()).toBe(false);
  video.currentTime = LENGTH - OUTRO - 0.13;
  vi.advanceTimersByTime((video.currentTime - INTRO) * 1000 + 1);
  expect(pending()).toBe(true);
  present(57);
  expect(canvas.hidden).toBe(false);
  expect(world.draw).toHaveBeenLastCalledWith(1280, 720, radius(phase(57), 1280, 720), phase(57), true, false);
  window.dispatchEvent(new PageTransitionEvent('pagehide'));
  expect(world.dispose).toHaveBeenCalledOnce();
  expect(pending()).toBe(false);
  expect(video.hasAttribute('src')).toBe(false);
  expect(vi.getTimerCount()).toBe(0);
  unmount = undefined;
});

it('keeps the same decoder on rotation and chooses the new layout for replay', () => {
  const { send, video, play, button, root } = setup({ saveData: true });
  send('playing');
  video.currentTime = 2;
  vi.stubGlobal('innerWidth', 390);
  vi.stubGlobal('innerHeight', 844);
  window.dispatchEvent(new Event('resize'));
  expect(video.src).toMatch(/\/lite.mp4$/);
  expect(video.currentTime).toBe(2);
  expect(video.style.clipPath).toContain(String(radius(phase(2), 390, 844)));
  send('ended');
  expect(root.dataset.state).toBe('ended');
  expect(button('start').textContent).toBe('Replay');
  button('start').click();
  expect(video.src).toMatch(/\/lite-tall.mp4$/);
  expect(video.currentTime).toBe(0);
  expect(play).toHaveBeenCalledTimes(2);
});

it('uses a fade instead of zooming for reduced motion', async () => {
  const { video, canvas, send, present } = setup({ reduced: true });
  await vi.dynamicImportSettled();
  send('playing');
  present(0.48);
  expect(Number(video.style.opacity)).toBeCloseTo(0.5);
  expect(video.style.clipPath).toBe('');
  expect(canvas.hidden).toBe(true);
  expect(world.prepare).not.toHaveBeenCalled();
});

it('falls back to the same circular opening on GPU failure', async () => {
  const { video, canvas, send, present } = setup();
  await vi.dynamicImportSettled();
  send('playing');
  world.draw.mockReturnValueOnce(false);
  present(1.2);
  expect(canvas.hidden).toBe(true);
  expect(video.style.clipPath).toContain(String(radius(phase(1.2), 1280, 720)));
  present(INTRO);
  expect(video.style.clipPath).toBe('');
  expect(world.dispose).toHaveBeenCalledOnce();
});

it('pauses in a background tab and respects a manual pause on return', () => {
  const { send, root, play, pause, button } = setup();
  const hidden = vi.spyOn(document, 'hidden', 'get');
  const visibility = (value: boolean) => {
    hidden.mockReturnValue(value);
    document.dispatchEvent(new Event('visibilitychange'));
  };
  send('playing');
  visibility(true);
  expect(pause).toHaveBeenCalledOnce();
  visibility(false);
  expect(play).toHaveBeenCalledTimes(2);
  send('playing');
  press(' ');
  expect(button('play').getAttribute('aria-label')).toBe('Play');
  visibility(true);
  visibility(false);
  expect(play).toHaveBeenCalledTimes(2);
  button('play').click();
  expect(play).toHaveBeenCalledTimes(3);
  send('playing');
  press('Escape');
  expect(root.dataset.state).toBe('paused');
});

it('tries the lighter movie once at the current position and offers retry on a second stall', () => {
  const { ready, send, video, root, button, play } = setup({ portrait: true });
  send('playing');
  video.currentTime = 11;
  ready.mockReturnValue(1);
  send('waiting');
  expect(root.dataset.state).toBe('buffering');
  vi.advanceTimersByTime(18000);
  expect(video.src).toMatch(/\/lite-tall.mp4$/);
  expect(video.currentTime).toBe(11);
  vi.advanceTimersByTime(18000);
  expect(root.dataset.state).toBe('error');
  expect(button('start').textContent).toBe('Try again');
  button('start').click();
  expect(video.currentTime).toBe(0);
  expect(play).toHaveBeenCalledTimes(3);
});

it('enters iPhone video fullscreen only on request and restores the transition on exit', () => {
  const { video, button, send, enter, exit } = setup({ native: true });
  send('playing');
  expect(enter).not.toHaveBeenCalled();
  button('fullscreen').click();
  expect(enter).toHaveBeenCalledOnce();
  send('webkitbeginfullscreen');
  expect(video.style.clipPath).toBe('');
  expect(button('fullscreen').getAttribute('aria-label')).toBe('Exit fullscreen');
  press('f');
  expect(exit).toHaveBeenCalledOnce();
  send('webkitendfullscreen');
  expect(video.style.clipPath).toContain('circle');
});

it('uses the whole player for standard fullscreen', () => {
  const { root, button, send, enter, exit } = setup({ standard: true });
  send('playing');
  press('F');
  expect(enter).toHaveBeenCalledOnce();
  Object.assign(document, { fullscreenElement: root });
  document.dispatchEvent(new Event('fullscreenchange'));
  expect(button('fullscreen').getAttribute('aria-label')).toBe('Exit fullscreen');
  button('fullscreen').click();
  expect(exit).toHaveBeenCalledOnce();
});
