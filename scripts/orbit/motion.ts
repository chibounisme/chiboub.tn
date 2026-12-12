export const LENGTH = 60;

export function ease(a: number, b: number, x: number) {
  const p = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return p * p * (3 - 2 * p);
}

export function orbitTime(seconds: number) {
  return seconds > LENGTH / 2 ? seconds - LENGTH : seconds;
}

export function eclipseAmount(s: number) {
  return ease(-4.54, -1.64, s) * ease(4.31, 1.83, s);
}

export function resolution(width: number, height: number, dpr: number, budget: number) {
  const ratio = Math.min(dpr, Math.sqrt(budget / (width * height)));
  return [Math.ceil(width * ratio), Math.ceil(height * ratio)] as const;
}
