export const LENGTH = 30;
export const FPS = 30;

export function ease(a: number, b: number, x: number) {
  const p = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return p * p * (3 - 2 * p);
}

export function orbitTime(seconds: number) {
  const time = seconds - LENGTH;
  const remaining = Math.max(0, 1 + time / 1.9);
  return time * 1.56 * (1 - remaining ** 3) ** 2;
}

export function eclipseAmount(s: number) {
  return ease(-4.54, -1.64, s);
}

export function resolution(width: number, height: number, dpr: number, supersampling: number, maxDimension: number) {
  const ratio = Math.min(Math.max(dpr, supersampling), maxDimension / Math.max(width, height));
  return [Math.max(1, Math.round(width * ratio)), Math.max(1, Math.round(height * ratio))] as const;
}
