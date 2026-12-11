export type Point = [number, number];
export interface Outline {
  rings: Point[][];
  hole?: { x: number; y: number; radius: number };
}

function distance(p: Point, a: Point, b: Point) {
  const x = b[0] - a[0];
  const y = b[1] - a[1];
  const u = p[0] - a[0];
  const v = p[1] - a[1];
  const t = Math.max(0, Math.min(1, (u * x + v * y) / (x * x + y * y || 1)));
  return (u - x * t) ** 2 + (v - y * t) ** 2;
}

function simplify(points: Point[], tolerance: number) {
  const result: Point[] = [];
  const visit = (from: number, to: number) => {
    let limit = tolerance * tolerance;
    let split = 0;
    for (let i = from + 1; i < to; i++) {
      const error = distance(points[i]!, points[from]!, points[to]!);
      if (error > limit) {
        split = i;
        limit = error;
      }
    }
    if (split) {
      visit(from, split);
      visit(split, to);
    } else result.push(points[from]!);
  };
  points.push(points[0]!);
  visit(0, points.length - 1);
  return result;
}

function inside([x, y]: Point, ring: Point[]) {
  let result = false;
  let a = ring[ring.length - 1]!;
  for (const b of ring) {
    if ((a[1] > y) !== (b[1] > y) && x < a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1])) result = !result;
    a = b;
  }
  return result;
}

// Find a clear passage even in asymmetric counters such as a, b and e.
function aperture(ring: Point[]) {
  const xs = ring.map(([x]) => x);
  const ys = ring.map(([, y]) => y);
  const x0 = Math.min(...xs);
  const y0 = Math.min(...ys);
  const w = Math.max(...xs) - x0;
  const h = Math.max(...ys) - y0;
  let best = { x: 0, y: 0, radius: 0 };
  for (let i = 1; i < 16; i++) {
    for (let j = 1; j < 16; j++) {
      const p: Point = [x0 + i * w / 16, y0 + j * h / 16];
      if (!inside(p, ring)) continue;
      let d = Infinity;
      let a = ring[ring.length - 1]!;
      for (const b of ring) {
        d = Math.min(d, distance(p, a, b));
        a = b;
      }
      if (d > best.radius ** 2) best = { x: p[0], y: p[1], radius: Math.sqrt(d) };
    }
  }
  return best;
}

// Trace the half-coverage contour. Shared pixel edges give adjacent cells identical vertices.
export function trace(mask: ImageData, em: number, left: number, baseline: number): Outline {
  const { data, width: w, height: h } = mask;
  const edges = new Map<number, number[]>();
  const link = (from: number, to: number) => {
    if (!edges.has(from)) edges.set(from, []);
    if (!edges.has(to)) edges.set(to, []);
    edges.get(from)!.push(to);
    edges.get(to)!.push(from);
  };
  const alpha = (i: number) => data[4 * i + 3]!;
  for (let y = 0; y < h - 1; y++) {
    for (let x = 0; x < w - 1; x++) {
      const i = y * w + x;
      const a = alpha(i) >= 128;
      const b = alpha(i + 1) >= 128;
      const c = alpha(i + w + 1) >= 128;
      const d = alpha(i + w) >= 128;
      if (a === b && a === c && a === d) continue;
      const top = 2 * i;
      const right = top + 3;
      const bottom = 2 * (i + w);
      const side = top + 1;
      if (a !== b) {
        if (c !== d) {
          if (a === d) link(top, bottom);
          else {
            link(top, a ? side : right);
            link(bottom, a ? right : side);
          }
        } else link(top, b !== c ? right : side);
      } else if (c !== d) link(bottom, b !== c ? right : side);
      else link(side, right);
    }
  }
  const rings: Point[][] = [];
  for (const start of edges.keys()) {
    const loop: Point[] = [];
    let id = start;
    do {
      const next = edges.get(id);
      if (!next) break;
      edges.delete(id);
      const i = id >> 1;
      const v = id & 1;
      const k = (127.5 - alpha(i)) / (alpha(i + (v ? w : 1)) - alpha(i));
      const x = i % w + (v ? 0 : k) + 0.5;
      const y = Math.floor(i / w) + (v ? k : 0) + 0.5;
      loop.push([(x - left) / em, (baseline - y) / em]);
      id = edges.has(next[0]!) ? next[0]! : next[1]!;
    } while (id !== start);
    const path = simplify(loop, 0.41 / em);
    if (path.length > 2) rings.push(path);
  }
  const shape: Outline = { rings };
  for (const ring of rings) {
    const cutout = rings.some((other) => ring !== other && inside(ring[0]!, other));
    let area = 0;
    let a = ring[ring.length - 1]!;
    for (const b of ring) {
      area += a[0] * b[1] - b[0] * a[1];
      a = b;
    }
    if ((area < 0) !== cutout) ring.reverse();
    if (cutout) {
      const hole = aperture(ring);
      if (!shape.hole || hole.radius > shape.hole.radius) shape.hole = hole;
    }
  }
  return shape;
}

export function outlineReader() {
  const canvas = document.createElement('canvas');
  const c = canvas.getContext('2d', { willReadFrequently: true })!;
  const cache = new Map<string, Outline>();
  return (letter: string, style: string, family: string, em: number) => {
    const font = style + ' ' + em + 'px ' + family;
    const key = font + '/' + letter;
    const cached = cache.get(key);
    if (cached) return cached;
    c.font = font;
    const m = c.measureText(letter);
    const left = 3 + Math.ceil(m.actualBoundingBoxLeft);
    const base = 3 + Math.ceil(m.actualBoundingBoxAscent);
    const w = Math.max(6, Math.ceil(left + m.actualBoundingBoxRight) + 3);
    const h = Math.max(6, Math.ceil(base + m.actualBoundingBoxDescent) + 3);
    if (canvas.width < w) canvas.width = w;
    if (canvas.height < h) canvas.height = h;
    c.clearRect(0, 0, w, h);
    c.font = font;
    c.fillText(letter, left, base);
    const outline = trace(c.getImageData(0, 0, w, h), em, left, base);
    cache.set(key, outline);
    return outline;
  };
}
