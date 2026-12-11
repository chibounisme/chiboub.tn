import { randomSource, smooth, type Flight } from './course.ts';
import { amber, Batch, burst, Camera, drift, ice, relay, tau, white, type Point } from './scene.ts';
import { ship } from './ship.ts';

const knight: [number, number][] = [
  [-4, -4], [4, -4], [3.4, -3.1], [3.28, 0.1], [2.6, 2.4], [1.1, 3.92],
  [-0.5, 4.42], [-1.22, 5.3], [-1.81, 3.46], [-2.49, 3.03],
  [-4.33, 0.29], [-3.47, -0.63], [-2.58, -0.44], [-0.12, 1],
  [-0.47, -0.25], [-2.53, -1.93], [-3.24, -3.1], [-4, -4],
];

function constellation(light: Batch, cam: Camera) {
  const offset = Math.min(16, cam.aspect * 11);
  const scale = Math.min(1, cam.aspect);
  const point = (x: number, y: number): Point => [offset + x * scale, 6.36 + y * scale, 34 + x * Math.sin(cam.time * 0.58)];
  const reveal = cam.phase * 4.6;
  for (let i = 0; i < knight.length - 1; i++) {
    const k = smooth((reveal - i / knight.length) * 4);
    const a = point(...knight[i]!);
    const b = point(...knight[i + 1]!);
    light.line(a, b, 0.043, ice, 0.88 * k);
    light.light(...a, 0.63, ice, 0.48 * k);
    light.light(...a, 0.21, white, 2.9 * k);
  }
  light.light(...point(-1.81, 2.38), 0.41, white, 1.9);
}

function satellite(body: Batch, glow: Batch, cam: Camera, game: Flight) {
  const d = 35 - (game.distance + 7) % 66;
  if (d < -2) return;
  const x = game.distance < 59 ? -10 : 11;
  const y = 4.1 + Math.sin(cam.time * 0.31) * 1.5;
  const t = 0.32 + Math.sin(cam.time * 0.54) * 0.24;
  const p = (u: number, v: number, z = 0): Point => [
    x + u * Math.cos(t) - v * Math.sin(t), y + u * Math.sin(t) + v * Math.cos(t), d + z - u * 0.25,
  ];
  body.line(p(-3, 0), p(3, 0), 0.07, 0x63738a, 1);
  for (const side of [-1, 1]) {
    const panel = (r: number, h: number) => p(r * side, h, -0.14);
    for (let j = 0; j < 6; j++) {
      const u = 0.86 + j * 0.49;
      body.quad(panel(u, 0.61), panel(u + 0.46, 0.61), panel(u + 0.46, -0.61), panel(u, -0.61), j % 2 ? 0x28477a : 0x20355d);
      body.line(panel(u, 0.61), panel(u, -0.61), 0.013, white, 0.41);
    }
    for (const v of [-0.61, 0.61]) body.line(panel(0.86, v), panel(3.76, v), 0.022, 0x90b2d1, 1);
    glow.light(...panel(3.77, 0), 0.19, amber, Math.sin(cam.time * 4) + 1.2);
  }
  body.quad(p(-0.46, 0.86), p(0.46, 0.86), p(0.46, -0.96), p(-0.46, -0.96), 0x896037);
  for (let i = 0; i < 18; i++) {
    const dish = (a: number) => p(Math.cos(a) * 1.05, 0.94 + Math.sin(a) * 0.41, -0.98 + 0.75 * Math.sin(a));
    const a = i * tau / 18;
    body.triangle(dish(a), dish(a + tau / 18), p(0, 0.69, -0.42), 0xbcceea, 0.58 + 0.31 * Math.cos(a));
  }
  body.line(p(0, 0.7, -0.63), p(-0.14, 1.68, -1.3), 0.034, white, 0.84);
  glow.light(...p(-0.14, 1.68, -1.3), 0.29, ice, 1.9);
}

function rocks(body: Batch, cam: Camera, game: Flight, particles: Float32Array) {
  const count = cam.low ? 66 : 146;
  body.hull = true;
  for (let i = 0; i < count; i++) {
    const id = i * 3;
    const z = (particles[id + 2]! + 126 - game.distance % 84) % 84 - 7;
    const x = particles[id]!;
    const y = particles[id + 1]! * 0.33 + x * 0.31;
    const d = z + cam.depth;
    if (Math.abs(x) < 6.4 || Math.abs(x - cam.x) > d * cam.aspect * 0.79 / cam.focal || Math.abs(y - cam.y) > d * 0.78 / cam.focal) continue;
    const r = 0.19 + 1.48 * Math.sin(i * 7.31) ** 8;
    const angle = i * 18.37 + cam.time * (0.12 + r * 0.1);
    const color = i % 3 ? 0x736354 : 0xb5a595;
    const top: Point = [x + 0.28 * r, y + r, z];
    const bottom: Point = [x - 0.29 * r, y - r * 0.72, z];
    const edge = (j: number): Point => {
      const a = angle + j * tau / 7;
      const size = r * (1.12 + 0.25 * Math.sin(j * 6.7 + i));
      return [x + size * Math.cos(a), y + r * 0.33 * Math.sin(2 * a), z + size * Math.sin(a)];
    };
    let prev = edge(0);
    for (let j = 1; j <= 7; j++) {
      const next = edge(j % 7);
      body.triangle(top, prev, next, color, 0.71);
      body.triangle(bottom, prev, next, color, 0.46);
      prev = next;
    }
  }
  body.hull = false;
}

export class World {
  readonly cam = new Camera();
  readonly opaque = new Batch();
  readonly light = new Batch();
  private readonly field: Float32Array;

  constructor(seed: number) {
    const rand = randomSource(seed ^ 216);
    this.field = Float32Array.from({ length: 1200 * 3 }, (_, i) => (rand() - 0.5) * (i % 3 === 1 ? 34 : 58));
  }

  build(game: Flight, aspect: number, launch: number) {
    const { cam, opaque, light, field } = this;
    cam.update(game, aspect, launch);
    opaque.length = light.length = 0;
    drift(game, cam, light, field);
    if (!game.home) {
      if (cam.stage === 0) satellite(opaque, light, cam, game);
      if (cam.stage === 1 || cam.stage === 4) rocks(opaque, cam, game, field);
      if (cam.stage === 2) constellation(light, cam);
      relay(opaque, light, cam, game, true);
      relay(opaque, light, cam, game, false);
    }
    burst(light, game, cam);
    ship(opaque, light, cam, game);
  }
}
