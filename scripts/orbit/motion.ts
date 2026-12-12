import wide from './media/wide.mp4';
import tall from './media/tall.mp4';
import liteWide from './media/lite.mp4';
import liteTall from './media/lite-tall.mp4';

export type Device = {
  connection?: { saveData?: boolean; downlink?: number };
  hardwareConcurrency?: number;
  deviceMemory?: number;
};

export const INTRO = 4.8;
export const OUTRO = 4.8;
export const SETTLE = 0.4;
export const LENGTH = 60;

export function ease(a: number, b: number, x: number) {
  const p = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return p * p * (3 - 2 * p);
}

export function phase(seconds: number, length = LENGTH) {
  if (seconds >= INTRO && seconds <= length - OUTRO) return 1;
  return Math.max(0, Math.min(1, seconds / INTRO, (length - seconds - SETTLE) / (OUTRO - SETTLE)));
}

export function radius(progress: number, width: number, height: number) {
  const start = 7;
  const end = Math.hypot(width, height) * 0.56;
  return start * (end / start) ** ease(0, 0.93, progress);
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

export function cover(width: number, height: number, movieWidth: number, movieHeight: number): [number, number] {
  const ratio = (width * movieHeight) / (height * movieWidth);
  return [Math.min(1, ratio), Math.min(1, 1 / ratio)];
}
