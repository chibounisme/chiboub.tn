import wide from './media/wide.mp4';
import tall from './media/tall.mp4';
import liteWide from './media/lite.mp4';
import liteTall from './media/lite-tall.mp4';

export type Anchor = { x: number; y: number; height: number };
export type Device = {
  connection?: { saveData?: boolean; downlink?: number };
  hardwareConcurrency?: number;
  deviceMemory?: number;
};

export const OPTICS = 2.1;
export const INTRO = 6.72;
export const OUTRO = 7.12;
export const SETTLE = 0.4;
export const LENGTH = 60;
export const FOV = 46;
export const MASK = [224, 112] as const;
export const GRAIN = 0.046;

export function detailSize(width: number, height: number): [number, number] {
  return width < height ? [288, 384] : [544, 320];
}

export function ease(a: number, b: number, x: number) {
  const p = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return p * p * (3 - 2 * p);
}

export function phase(seconds: number, length = LENGTH) {
  if (seconds >= INTRO && seconds <= length - OUTRO) return 1;
  return Math.max(0, Math.min(1, seconds / INTRO, (length - seconds - SETTLE) / (OUTRO - SETTLE)));
}

export function opacity(progress: number) {
  const t = progress * OPTICS;
  return {
    letter: ease(0.50, 0.76, t) * (1 - ease(0.82, 1.12, t)),
    dots: ease(0.52, 0.78, t) * (1 - ease(1.47, 1.55, t)),
    video: ease(1.54, 1.66, t), canvas: 1 - ease(1.74, 2.10, t),
    paper: ease(0.23, 0.39, t),
  };
}

// Count skipped source frames, even when the compositor presented them but
// the page missed their callbacks. An isolated late frame ages out quickly.
export class Cadence {
  readonly fps: number;
  private previous = -1;
  private debt = 0;
  private presented?: number;

  constructor(fps: number) {
    this.fps = fps;
  }

  sample(time: number, presented?: number) {
    const frame = time * this.fps;
    if (this.previous < 0) {
      this.previous = frame;
    } else {
      const tolerance = 0.002 * this.fps;
      const advance = Math.floor(frame - this.previous + tolerance);
      if (advance < 1) return false;
      this.previous += advance;
      // Follow fractional refresh rates gradually so a rounded clock cannot flip the cadence.
      const error = frame - this.previous;
      if (Math.abs(error) < tolerance) this.previous += error * 0.05;
      const delivered = this.presented && presented ? presented - this.presented : 0;
      const skipped = Math.max(advance, delivered) - 1;
      this.debt = Math.max(0, this.debt + (skipped > 0 ? Math.min(skipped * 2, 3) : -1));
    }
    this.presented = presented;
    return true;
  }

  get slow() {
    return this.debt >= 6;
  }
}

export function preferLite(device: Device, touch: boolean) {
  const { connection, deviceMemory = 0, hardwareConcurrency = 0 } = device;
  const downlink = connection?.downlink ?? 0;
  return Boolean(connection?.saveData || (downlink > 0 && downlink < 8) || (touch && (
    (deviceMemory > 0 && deviceMemory <= 4) ||
    (hardwareConcurrency > 0 && hardwareConcurrency <= 4)
  )));
}

export function filmSource(width: number, height: number, lite: boolean) {
  if (lite) return width < height ? liteTall : liteWide;
  return width < height ? tall : wide;
}

export function fit(width: number, height: number, movieWidth: number, movieHeight: number) {
  if (!movieWidth || !movieHeight) return 'cover';
  return (width < height) === (movieWidth < movieHeight) ? 'cover' : 'contain';
}

export function cover(width: number, height: number, movieWidth: number, movieHeight: number): [number, number] {
  const ratio = (width * movieHeight) / (height * movieWidth);
  const limit = fit(width, height, movieWidth, movieHeight) === 'cover' ? Math.min : Math.max;
  return [limit(1, ratio), limit(1, 1 / ratio)];
}

export function inkTarget(glyph: Anchor & { width: number }) {
  return { x: glyph.x + glyph.width * 0.263, y: glyph.y - glyph.height * 0.303, height: glyph.height };
}

export function pose(progress: number, width: number, height: number, anchor: Anchor) {
  const t = progress * OPTICS;
  const near = Math.min(width, height);
  const diagonal = Math.hypot(width, height);
  const focal = height * 0.5 / Math.tan(FOV * Math.PI / 360);
  const travel = ease(0.16, 0.82, t);
  const drift = ease(0.23, 0.68, t) * (1 - ease(0.91, 1.40, t));
  const arc = ease(0.39, 0.88, t) * (1 - ease(0.94, 1.39, t));
  const x = anchor.x + (width * 0.5 - anchor.x) * travel + near * drift * 0.179;
  const y = height - anchor.y + (anchor.y - height * 0.5) * travel + near * drift * (0.068 - 0.097 * t);
  const pitch = -0.205 * arc;
  const yaw = -0.35 * arc;
  const roll = 0.118 * arc;
  const point = anchor.height * GRAIN * 0.48;
  const stop = Math.log(diagonal * 0.64 / point);
  // Accelerate through the page in photographic stops. Near the grain,
  // release the camera onto the motion already present in the film.
  const u = Math.min(1.2, t / 1.548);
  const exponential = Math.exp(-9 * u);
  const run = (0.75 * (u - (1 - exponential) / 9) + u * u / 3) * ease(0, 0.21, t);
  const zoom = Math.exp(stop * run);
  const radius = point * zoom;
  const distance = focal / (zoom * anchor.height);
  return { x, y, radius, focal, distance, t, pitch, yaw, roll, zoom };
}
