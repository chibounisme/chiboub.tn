import { clamp, lerp, radius, smooth, type Flight } from './course.ts';

export type Point = [number, number, number];
export const white = 0xfff3cf;
export const ice = 0x4cdaff;
export const amber = 0xffad41;
export const teal = 0x54ffce;
export const tau = Math.PI * 2;

export class Camera {
  readonly portal = new Float32Array(4);
  aspect = 1;
  depth = 7.6;
  focal = 0.91;
  x = 0;
  y = 1.74;
  time = 0;
  stage = 0;
  phase = 0;
  pan = 0;
  tilt = 0;
  zoom = 1;
  roll = 0;
  flash = 0;
  launch = 0;
  home = 0;
  reduced = false;
  low = false;

  update(game: Flight, aspect: number, launch: number) {
    const motion = this.reduced ? 0 : 1;
    const settle = game.home ? smooth(game.since / 2.9) : 0;
    const hit = game.points ? Math.exp(-game.since * 3.2) : 0;
    this.aspect = aspect;
    this.stage = game.home ? 5 : game.stage;
    this.time = game.time - launch * 1.55;
    this.phase = game.phase;
    this.launch = launch;
    this.home = settle;
    this.flash = motion * Math.max(game.warp * 0.82, launch);
    this.zoom = 1 + motion * (game.thrust * 0.1 + this.flash * 0.27 + hit * 0.046);
    this.depth = 7.6 + launch * motion * 2;
    this.focal = Math.min(0.91, 1.15 * aspect) / this.zoom;
    this.x = game.x * 0.52 * (1 - settle);
    this.y = 1.74 + game.y * 0.52 * (1 - settle);
    this.pan = (0.018 * game.x + 0.021 * Math.sin(this.time * 0.21)) * motion * (1 - settle);
    this.tilt = (0.014 * game.y + 0.018 * Math.sin(this.time * 0.29)) * motion * (1 - settle);
    this.roll = motion * (0.01 * game.vx + 0.017 * Math.sin(this.time * 0.84) + launch * 0.31) * (1 - settle);
  }

  project(x: number, y: number, z: number): Point {
    const f = this.focal / Math.max(0.15, this.depth + z);
    const c = Math.cos(this.roll);
    const s = Math.sin(this.roll);
    return [
      0.5 * this.aspect + f * ((x - this.x) * c - (y - this.y) * s),
      0.435 - f * ((x - this.x) * s + (y - this.y) * c), f,
    ];
  }

  steer(game: Flight, x: number, y: number) {
    const [gx, gy, size] = this.project(game.gateX, game.gateY, game.z);
    if (Math.hypot(x - gx, y - gy) < Math.max(0.056, size * radius * 1.32)) {
      game.aim(game.gateX, game.gateY);
      return;
    }
    const f = this.depth / this.focal;
    const dx = (x - this.aspect / 2) * f;
    const dy = (0.435 - y) * f;
    const c = Math.cos(this.roll);
    const s = Math.sin(this.roll);
    game.aim((dx * c + dy * s) / 0.48, (dy * c - dx * s + 1.74) / 0.48);
  }
}

// Both solid and emissive geometry use the same interleaved vertex layout.
export class Batch {
  data = new Float32Array(8192 * 8);
  length = 0;

  vertex(x: number, y: number, z: number, rgb: number, gain = 1, u = 0, v = 0) {
    const i = this.length;
    if (i === this.data.length) {
      const bigger = new Float32Array(i * 2);
      bigger.set(this.data);
      this.data = bigger;
    }
    const a = this.data;
    a[i] = x;
    a[i + 1] = y;
    a[i + 2] = z;
    a[i + 3] = (rgb >> 16) * gain / 255;
    a[i + 4] = (rgb >> 8 & 255) * gain / 255;
    a[i + 5] = (rgb & 255) * gain / 255;
    a[i + 6] = u;
    a[i + 7] = v;
    this.length += 8;
  }

  hull = false;

  triangle(a: Point, b: Point, c: Point, color: number, k = 1) {
    if (this.hull) {
      const x = b[0] - a[0];
      const y = b[1] - a[1];
      const z = b[2] - a[2];
      const u = c[0] - a[0];
      const v = c[1] - a[1];
      const w = c[2] - a[2];
      const nx = y * w - z * v;
      const ny = z * u - x * w;
      const nz = x * v - y * u;
      const inv = (0.27 * ny > nz ? 1 : -1) / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
      const sun = clamp((-0.65 * nx + 0.74 * ny + 0.17 * nz) * inv);
      const glint = clamp((-0.46 * nx + 0.68 * ny - 0.57 * nz) * inv) ** 16;
      const temp = 0.3 + 0.77 * sun;
      const shine = 126 * glint;
      const red = Math.min(255, (color >> 16) * temp + shine);
      const green = Math.min(255, (color >> 8 & 255) * (temp + 0.08) + shine);
      const blue = Math.min(255, (color & 255) * (temp + 0.21) + shine);
      color = red << 16 | green << 8 | blue;
    }
    this.vertex(...a, color, k);
    this.vertex(...b, color, k);
    this.vertex(...c, color, k);
  }

  quad(a: Point, b: Point, c: Point, d: Point, color: number, k = 1) {
    this.triangle(a, b, c, color, k);
    this.triangle(a, c, d, color, k);
  }

  line(a: Point, b: Point, width: number, color: number, gain = 1, end = gain) {
    const [x, y, z] = a;
    const [u, v, w] = b;
    const f = width / Math.max(0.0001, Math.sqrt((x - u) ** 2 + (y - v) ** 2));
    const dx = (y - v) * f;
    const dy = (u - x) * f;
    this.vertex(x - dx, y - dy, z, color, gain);
    this.vertex(x + dx, y + dy, z, color, gain);
    this.vertex(u + dx, v + dy, w, color, end);
    this.vertex(u + dx, v + dy, w, color, end);
    this.vertex(u - dx, v - dy, w, color, end);
    this.vertex(x - dx, y - dy, z, color, gain);
  }

  plume(a: Point, b: Point, w: number, end: number, rgb: number, k: number, fade: number) {
    const [x, y, z] = a;
    const [u, v, t] = b;
    this.vertex(x - w, y, z, rgb, k, -1);
    this.vertex(x + w, y, z, rgb, k, 1);
    this.vertex(u + end, v, t, rgb, fade, 1);
    this.vertex(u + end, v, t, rgb, fade, 1);
    this.vertex(u - end, v, t, rgb, fade, -1);
    this.vertex(x - w, y, z, rgb, k, -1);
  }

  light(x: number, y: number, z: number, r: number, rgb: number, k: number, h = r) {
    this.vertex(x - r, y - h, z, rgb, k, -1, -1);
    this.vertex(x - r, y + h, z, rgb, k, -1, 1);
    this.vertex(x + r, y + h, z, rgb, k, 1, 1);
    this.vertex(x - r, y - h, z, rgb, k, -1, -1);
    this.vertex(x + r, y + h, z, rgb, k, 1, 1);
    this.vertex(x + r, y - h, z, rgb, k, 1, -1);
  }
}

export function relay(body: Batch, lights: Batch, cam: Camera, game: Flight, passed: boolean) {
  const x = passed ? game.lastX : game.gateX;
  const y = passed ? game.lastY : game.gateY;
  const z = passed ? game.lastZ - game.distance : game.z;
  if (z < -cam.depth + 0.1 || (passed && (game.home || game.since > 0.92))) return;
  const t = cam.time;
  const opening = passed ? smooth(game.since * 2) : 0;
  const r = radius * (1 + opening);
  const active = passed ? game.points > 0 : game.locked;
  const color = active ? teal : amber;
  const point = (a: number, size: number, depth = 0): Point => [
    x + Math.cos(a) * r * size, y + Math.sin(a) * r * size, z + depth,
  ];
  const count = cam.low ? 60 : 96;
  const alpha = 1 - opening;
  for (let i = 0; i < count; i++) {
    const a = i / count * tau + t * 0.24;
    const b = a + tau / count;
    const notch = i % (count / 12);
    const lit = 0.5 + 0.5 * Math.sin(a - 0.7);
    if (notch !== 0) {
      body.quad(point(a, 1), point(a, 1, 0.31), point(b, 1, 0.31), point(b, 1), 0x31546b, 0.55 + lit);
      body.quad(point(a, 1), point(b, 1), point(b, 1.14), point(a, 1.14), 0x8b8d91, 0.19 + lit * 0.78);
      body.quad(point(a, 1.032, -0.008), point(b, 1.032, -0.008), point(b, 1.09, -0.008), point(a, 1.09, -0.008), 0x121a26);
    } else {
      body.quad(point(a, 1.02), point(b, 1.02), point(b, 1.22), point(a, 1.22), 0x273744);
      lights.line(point(a, 1.05, -0.02), point(a, 1.22, -0.02), 0.025, white, 1);
    }
    const core = point(a, 0.972, -0.04);
    lights.line(core, point(b, 0.972, -0.04), 0.033 + z * 0.0007, color, 1.8 * alpha);
    lights.light(...core, 0.51 + z * 0.004, color, (0.13 + 0.045 * Math.cos(a * 6 - t * 4)) * alpha);
    if (notch !== 0) lights.line(point(a, 1.065, -0.03), point(b, 1.065, -0.03), 0.012, color, alpha);
    if (i % (count / 4) === 0) {
      const p = point(a, 1.08, -0.05);
      lights.light(...p, 0.21, white, 2);
      lights.light(...p, 0.91, color, 0.86, 0.05);
    }
  }
  if (passed) return;
  for (let i = 0; i < 24; i++) {
    const a = tau * i / 24 - t * 0.17;
    lights.line(point(a, 1.26), point(a, i % 6 ? 1.29 : 1.37), 0.014 + z * 0.0004, white, 0.67);
  }
  const dust = cam.low ? 21 : 48;
  for (let i = 0; i < dust; i++) {
    const progress = (i / dust + t * 0.42) % 1;
    const p = point(i * 2.4 + t * 0.62, 1 - progress * 0.73, progress * 2.5);
    lights.light(...p, 0.05 + z * 0.0008, color, Math.sin(progress * Math.PI) * 0.84);
  }
}

export function burst(light: Batch, game: Flight, cam: Camera) {
  if (cam.reduced || game.since > 1.5 || !game.points) return;
  const t = game.since / 1.5;
  const glow = 1 - t;
  const z = 3 + t * 6;
  const x = game.lastX;
  const y = game.lastY;
  for (let i = 0; i < 94; i++) {
    const a = i * 2.4;
    const d = 1.3 + (1 - glow ** 3) * (2.1 + i % 9);
    const point = (r: number): Point => [x + r * Math.cos(a), y + r * Math.sin(a), z + Math.sin(i) * 1.45];
    const color = i % 3 === 0 ? white : teal;
    light.line(point(d), point(d - 0.9 * glow), 0.018, color, glow * 1.4, 0);
  }
}

export function drift(game: Flight, cam: Camera, light: Batch, stars: Float32Array) {
  const stretch = cam.reduced ? 0 : cam.flash + game.thrust * 0.56;
  const distance = game.distance + cam.time * 1.35 - cam.launch * 37;
  const end = cam.low ? stars.length / 2 : stars.length;
  for (let i = 0; i < end; i += 3) {
    const x = stars[i]!;
    const y = stars[i + 1]!;
    const z = (stars[i + 2]! + 60000 - distance % 60) % 60 - 7;
    const d = z + cam.depth;
    if (Math.abs(x - cam.x) > d * cam.aspect * 0.68 / cam.focal || Math.abs(y - cam.y) > d * 0.72 / cam.focal) continue;
    const gain = clamp((52 - z) / 24) * (1 - cam.home);
    const color = i % 5 === 0 ? amber : ice;
    const width = 0.006 + 0.001 * d;
    const tail = (0.13 + stretch * 0.54) / d;
    const k = lerp(0.39, 0.93, stretch);
    light.line([x, y, z], [x + (cam.x - x) * tail, y + (cam.y - y) * tail, z + tail * 2], width * 0.57, color, k * gain, 0);
    if (!cam.low && i % 4 === 0) light.light(x, y, z, width * 4, color, 0.67 * gain);
  }
}
