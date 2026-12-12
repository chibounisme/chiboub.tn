import * as THREE from 'three';

type Point = THREE.Vector2;
type Vertex = { xy: Point; neighbors: Vertex[]; seen?: boolean };
type Bitmap = Pick<ImageData, 'width' | 'height' | 'data'>;

function simplify(points: Point[], first: number, last: number, out: Point[]) {
  const a = points[first]!;
  const b = points[last]!;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let error = 0.29 * Math.hypot(dx, dy);
  let far = first;
  for (let i = first + 1; i < last; i++) {
    const d = Math.abs(dx * (points[i]!.y - a.y) - dy * (points[i]!.x - a.x));
    if (d > error) {
      error = d;
      far = i;
    }
  }
  if (far === first) out.push(a);
  else {
    simplify(points, first, far, out);
    simplify(points, far, last, out);
  }
}

// Trace the 50% coverage contour of the actual browser font, including
// counters. An edge shared by two raster cells gets one vertex.
function outline({ width, height, data }: Bitmap) {
  const graph = new Map<number, Vertex>();
  function vertex(id: number, x: number, y: number) {
    if (!graph.has(id)) graph.set(id, { xy: new THREE.Vector2(x, -y), neighbors: [] });
    return graph.get(id)!;
  }
  for (let y = 0; y < height - 1; y++) {
    for (let x = 0; x < width - 1; x++) {
      const i = x + y * width;
      const a = data[4 * i + 3]!;
      const b = data[4 * (i + 1) + 3]!;
      const c = data[4 * (i + width + 1) + 3]!;
      const d = data[4 * (i + width) + 3]!;
      if (Math.min(a, b, c, d) >= 128 || Math.max(a, b, c, d) < 128) continue;
      const edges = [];
      if ((a < 128) !== (b < 128)) edges.push(vertex(2 * i, x + (127.5 - a) / (b - a), y));
      if ((b < 128) !== (c < 128)) edges.push(vertex(2 * (i + 1) + 1, x + 1, y + (127.5 - b) / (c - b)));
      if ((c < 128) !== (d < 128)) edges.push(vertex(2 * (i + width), x + (127.5 - d) / (c - d), y + 1));
      if ((d < 128) !== (a < 128)) edges.push(vertex(2 * i + 1, x, y + (127.5 - a) / (d - a)));
      for (let j = 0; j < edges.length; j += 2) {
        const left = edges[j]!;
        const right = edges[j + 1]!;
        left.neighbors.push(right);
        right.neighbors.push(left);
      }
    }
  }
  const rings = [];
  for (const v of graph.values()) {
    if (v.seen) continue;
    const ring = [];
    let current: Vertex | undefined = v;
    while (current && !current.seen) {
      ring.push(current.xy);
      current.seen = true;
      current = current.neighbors.find((other) => !other.seen);
    }
    if (ring.length < 10) continue;
    const mid = Math.floor(ring.length / 2);
    const simple: Point[] = [];
    ring.push(ring[0]!);
    simplify(ring, 0, mid, simple);
    simplify(ring, mid, ring.length - 1, simple);
    if (simple.length >= 3) rings.push(simple);
  }
  if (!rings.length) throw new Error('No letter outline');
  const area = (r: Point[]) => Math.abs(THREE.ShapeUtils.area(r));
  rings.sort((a, b) => area(b) - area(a));
  return rings;
}

function distanceAlong(ring: Point[], x: number, y: number) {
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!;
    const b = ring[(i + 1) % ring.length]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const cross = x * dy - y * dx;
    if (Math.abs(cross) < 1e-7) continue;
    const d = (a.x * dy - a.y * dx) / cross;
    const s = (a.x * y - a.y * x) / cross;
    if (d > 0 && s >= -1e-6 && s <= 1.000001) return d;
  }
  throw new Error('The letter counter is not centered');
}

function roundStroke(rings: Point[][]) {
  const slices = 160;
  const tube = 28;
  const positions = [];
  const faces = [];
  for (let i = 0; i < slices; i++) {
    const angle = Math.PI * 2 * i / slices;
    const x = Math.cos(angle);
    const y = Math.sin(angle);
    const outer = distanceAlong(rings[0]!, x, y);
    const inner = distanceAlong(rings[1]!, x, y);
    for (let j = 0; j < tube; j++) {
      const phi = Math.PI * 2 * j / tube;
      const r = 0.5 * (outer + inner + (outer - inner) * Math.cos(phi));
      positions.push(x * r, y * r, 0.116 * (Math.sin(phi) - 1));
      const a = i * tube;
      const b = (i + 1) % slices * tube;
      const k = (j + 1) % tube;
      faces.push(a + j, b + j, b + k, a + j, b + k, a + k);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}

export function solid(bitmap: Bitmap, aspect: number) {
  const rings = outline(bitmap);
  const bounds = new THREE.Box2().setFromPoints(rings[0]!);
  const size = bounds.getSize(new THREE.Vector2());
  const center = bounds.getCenter(new THREE.Vector2());
  for (const ring of rings) {
    for (const point of ring) {
      point.sub(center);
      point.x *= aspect / size.x;
      point.y /= size.y;
    }
  }
  if (rings.length === 2) return roundStroke(rings);
  const shape = new THREE.Shape(rings[0]);
  shape.holes = rings.slice(1).map((r) => new THREE.Path(r));
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.18, bevelSegments: 5, bevelThickness: 0.022, bevelSize: 0.012,
  });
  geometry.translate(0, 0, -0.202);
  return geometry;
}
