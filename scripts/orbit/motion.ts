export const LENGTH = 60;
export const FADE = 4.8;
const settle = 0.4;

export function ease(a: number, b: number, x: number) {
  const p = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return p * p * (3 - 2 * p);
}

export function phase(seconds: number) {
  if (seconds >= FADE && seconds <= LENGTH - FADE) return 1;
  return Math.max(0, Math.min(1, seconds / FADE, (LENGTH - seconds - settle) / (FADE - settle)));
}

export function radius(progress: number, width: number, height: number) {
  const start = 7;
  const end = Math.hypot(width, height) * 0.56;
  return start * (end / start) ** ease(0, 0.93, progress);
}

export function resolution(width: number, height: number, dpr: number, budget: number) {
  const ratio = Math.min(dpr, Math.sqrt(budget / (width * height)));
  return [Math.ceil(width * ratio), Math.ceil(height * ratio)] as const;
}
