export const LENGTH = 43;
export const FPS = 30;

const shots = [
  { screen: 0, story: 0, rate: 1 },
  { screen: 9, story: 22, rate: 1 },
  { screen: 12, story: 25, rate: 0.4 },
  { screen: 24, story: 29.8, rate: 1 },
] as const;

export function ease(a: number, b: number, x: number) {
  const p = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return p * p * (3 - 2 * p);
}

export function shotAt(seconds: number) {
  if (seconds < shots[1].screen) return 0;
  if (seconds < shots[2].screen) return 1;
  return seconds < shots[3].screen ? 2 : 3;
}

export function worldTime(seconds: number) {
  const { screen, story, rate } = shots[shotAt(seconds)];
  return story + (Math.max(0, Math.min(seconds, LENGTH)) - screen) * rate;
}

export function shutterOpen(seconds: number) {
  return Math.max(shots[shotAt(seconds)].screen, Math.min(seconds, LENGTH) - 0.5 / FPS);
}

export function resolution(width: number, height: number, dpr: number, supersampling: number, maxDimension: number) {
  // Full-size colour, depth and history buffers share an 8K pixel ceiling.
  const budget = 7680 * 4320;
  const ratio = Math.min(Math.max(dpr, supersampling), maxDimension / Math.max(width, height), Math.sqrt(budget / (width * height)));
  const w = width * ratio, h = height * ratio;
  const round = Math.round(w) * Math.round(h) > budget ? Math.floor : Math.round;
  return [Math.max(1, round(w)), Math.max(1, round(h))] as const;
}
