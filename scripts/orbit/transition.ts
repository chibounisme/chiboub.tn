import { Cadence, LENGTH, OUTRO, ease, phase, radius } from './motion.ts';
import type { createWorld } from './world.ts';

export function transition(root: HTMLElement, video: HTMLVideoElement, signal: AbortSignal) {
  const canvas = root.querySelector('canvas')!;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const byFrame = typeof video.requestVideoFrameCallback === 'function';
  let world: ReturnType<typeof createWorld> = null;
  let ready = false;
  let cadence = new Cadence(60);
  let frame: number | undefined;
  let raf = 0;
  let timer: number | undefined;

  function release() {
    world?.dispose();
    world = null;
    ready = false;
    canvas.hidden = true;
  }

  async function prepare() {
    try {
      const { createWorld } = await import('./world.ts');
      if (signal.aborted || reduced.matches) return;
      world = createWorld(canvas, video);
      await world?.prepare();
      ready = !!world;
    } catch {
      release();
    }
  }

  function display(progress: number, returning: boolean) {
    if (progress === 1 || reduced.matches) {
      canvas.hidden = true;
      video.style.clipPath = '';
      video.style.opacity = String(ease(0, 0.2, progress));
      return;
    }
    const width = root.clientWidth || window.innerWidth;
    const height = root.clientHeight || window.innerHeight;
    const size = radius(progress, width, height);
    if (world && ready && (!canvas.hidden || returning || progress < 0.15)) {
      try {
        if (world.draw(width, height, size, progress, returning, cadence.slow)) {
          canvas.hidden = false;
          canvas.style.opacity = String(1 - ease(0.94, 1, progress));
          video.style.clipPath = '';
          video.style.opacity = '1';
          return;
        }
      } catch {
        // The same aperture can follow the video clock without WebGL.
      }
      release();
    }
    canvas.hidden = true;
    video.style.opacity = '1';
    video.style.clipPath = `circle(${size}px at 50% 50%)`;
  }

  function stop() {
    clearTimeout(timer);
    cancelAnimationFrame(raf);
    if (frame !== undefined) video.cancelVideoFrameCallback(frame);
    frame = undefined;
  }

  function tick(metadata?: VideoFrameCallbackMetadata) {
    if (signal.aborted || document.hidden || root.hasAttribute('data-native') || video.readyState < 2) return;
    const time = metadata?.mediaTime ?? video.currentTime;
    const length = Number.isFinite(video.duration) ? video.duration : LENGTH;
    const progress = phase(time, length);
    if (cadence.sample(time, metadata?.presentedFrames) || progress === 1) {
      display(progress, time > length / 2);
    }
    if (video.paused || video.ended || (progress === 0 && time > 0)) return;
    const untilExit = length - OUTRO - time;
    if (progress === 1 && untilExit > 0.18) {
      // Let the compositor play the middle without frame callbacks.
      stop();
      timer = window.setTimeout(redraw, (untilExit - 0.13) * 1000);
      return;
    }
    if (byFrame && frame === undefined) {
      frame = video.requestVideoFrameCallback((_, next) => {
        frame = undefined;
        clearTimeout(timer);
        cancelAnimationFrame(raf);
        tick(next);
      });
      // A compositor may stop sending callbacks while the canvas covers the video.
      timer = window.setTimeout(tick, 2200 / cadence.fps);
    } else {
      raf = requestAnimationFrame(() => tick());
    }
  }

  function redraw() {
    stop();
    cadence = new Cadence(cadence.fps);
    tick();
  }

  if (!reduced.matches) void prepare();
  window.addEventListener('resize', redraw, { signal });
  reduced.addEventListener('change', redraw, { signal });
  video.addEventListener('webkitbeginfullscreen', () => {
    root.setAttribute('data-native', '');
    stop();
    video.style.clipPath = '';
    video.style.opacity = '1';
  }, { signal });
  video.addEventListener('webkitendfullscreen', () => {
    root.removeAttribute('data-native');
    redraw();
  }, { signal });
  video.addEventListener('seeked', redraw, { signal });
  video.addEventListener('playing', redraw, { signal });
  video.addEventListener('pause', stop, { signal });
  video.addEventListener('waiting', stop, { signal });
  video.addEventListener('ended', stop, { signal });
  signal.addEventListener('abort', () => {
    stop();
    release();
  });
  return (lite: boolean) => {
    stop();
    cadence = new Cadence(lite ? 30 : 60);
  };
}
