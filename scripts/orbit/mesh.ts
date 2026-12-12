import type { Outline, Point } from './outlines.ts';

export interface Letter {
  shape: Outline;
  x: number;
  y: number;
  em: number;
  ink: number;
}

export const stride = 7;

// Split each horizontal band at all outline crossings. Gaps between pairs are holes.
function face(paths: Point[][], put: (x: number, y: number) => void) {
  const levels = new Set<number>();
  const edges: [Point, Point][] = [];
  for (const path of paths) {
    let a = path[path.length - 1]!;
    for (const b of path) {
      levels.add(b[1]);
      if (b[1] > a[1]) edges.push([a, b]);
      if (a[1] > b[1]) edges.push([b, a]);
      a = b;
    }
  }
  const ys = [...levels].sort((a, b) => a - b);
  const spans: [number, number][] = [];
  for (let i = 1; i < ys.length; i++) {
    const lo = ys[i - 1]!;
    const hi = ys[i]!;
    spans.length = 0;
    for (const [a, b] of edges) {
      if (a[1] > lo || b[1] < hi) continue;
      const k = (b[0] - a[0]) / (b[1] - a[1]);
      spans.push([a[0] + (lo - a[1]) * k, a[0] + (hi - a[1]) * k]);
    }
    spans.sort((a, b) => a[0] + a[1] - b[0] - b[1]);
    for (let j = 1; j < spans.length; j += 2) {
      const a = spans[j - 1]!;
      const b = spans[j]!;
      put(a[0], lo);
      put(b[0], lo);
      put(a[1], hi);
      put(b[0], lo);
      put(b[1], hi);
      put(a[1], hi);
    }
  }
}

function normal(a: Point, b: Point): Point {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const d = Math.sqrt(dx * dx + dy * dy) || 1;
  return [dy / d, -dx / d];
}

export function mesh(letters: Letter[], depth: number, closed = false) {
  const data: number[] = [];
  for (const { shape, x, y, em, ink } of letters) {
    const vertex = (u: number, v: number, z: number, nx: number, ny: number, nz: number) => {
      data.push(x + em * u, y + em * v, z * em, nx, ny, nz, ink);
    };
    const bevel = 0.009;
    const inset: Point[][] = [];
    for (const path of shape.rings) {
      const size = path.length;
      const ns = path.map((p, i) => normal(p, path[(i + 1) % size]!));
      const rim = path.map((p, i) => {
        const a = ns[(i + size - 1) % size]!;
        const b = ns[i]!;
        const dot = a[0] * b[0] + a[1] * b[1];
        const m = 1 / Math.max(0.36, 1 + dot);
        const dx = m * (a[0] + b[0]);
        const dy = m * (a[1] + b[1]);
        return { p, dx, dy, hard: dot < 0.81 };
      });
      inset.push(rim.map(({ p, dx, dy }) => [p[0] - dx * bevel, p[1] - dy * bevel]));
      for (let i = 0; i < size; i++) {
        const edge = ns[i]!;
        const put = (j: number, angle: number, back: boolean) => {
          const { p, dx, dy, hard } = rim[j % size]!;
          const s = Math.sin(angle);
          const c = Math.cos(angle);
          const d = bevel * (1 - s);
          const z = -bevel * (1 - c);
          vertex(p[0] - dx * d, p[1] - dy * d, back ? -depth - z : z,
            (hard ? edge[0] : dx) * s, (hard ? edge[1] : dy) * s, back ? -c : c);
        };
        const strip = (a: number, b: number, before: boolean, after: boolean) => {
          put(i, a, before);
          put(i, b, after);
          put(i + 1, a, before);
          put(i + 1, a, before);
          put(i, b, after);
          put(i + 1, b, after);
        };
        const q = Math.PI * 0.25;
        strip(0, q, false, false);
        strip(q, 2 * q, false, false);
        strip(2 * q, 2 * q, false, true);
        strip(2 * q, 0, true, true);
      }
    }
    if (closed) face(inset, (u, v) => vertex(u, v, -depth, 0, 0, -1));
    face(inset, (u, v) => vertex(u, v, 0, 0, 0, 1));
  }
  return new Float32Array(data);
}
