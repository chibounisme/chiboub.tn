import { ice, tau, teal, white, type Batch, type Camera, type Point } from './scene.ts';
import { lerp, smooth, type Flight } from './course.ts';

const ceramic = 0xe4e6df;
const metal = 0x5b718c;
const graphite = 0x1c2b40;
const dark = 0x071226;
const vermilion = 0xdf2a36;

export function ship(body: Batch, light: Batch, cam: Camera, game: Flight) {
  const t = cam.time;
  const launch = cam.launch;
  const lift = cam.reduced ? 0 : Math.sin(t * 2.12) * 0.042;
  const x = game.x * (1 - cam.home);
  const y = lerp(game.y, -0.08, cam.home) + lift - 4.6 * launch ** 2;
  const z = cam.home * 5.7 - launch * 4;
  const tilt = cam.reduced ? 0.35 : 1;
  const roll = (-(game.vx * 0.082 + x * 0.018) + 1.04 * launch) * tilt * (1 - cam.home);
  const pitch = 0.129 + game.vy * 0.029 * tilt * (1 - cam.home);
  const yaw = 0.035 * game.vx * (1 - cam.home) - x * 0.034;
  const sr = Math.sin(roll);
  const cr = Math.cos(roll);
  const sp = Math.sin(pitch);
  const cp = Math.cos(pitch);
  const sy = Math.sin(yaw);
  const cy = Math.cos(yaw);
  const p = (a: number, b: number, c: number): Point => {
    const i = a * cr - b * sr;
    const j = a * sr + b * cr;
    const k = c * cp - j * sp;
    return [x + i * cy + k * sy, y + j * cp + c * sp, z + k * cy - i * sy];
  };
  const throttle = 0.47 + game.thrust * 0.75 + cam.flash * 1.12;
  const skin = 0.93 + 0.1 * Math.sin(t * 0.71);
  const core = p(0, 0.16, -0.87);
  body.hull = true;
  for (const side of [-1, 1]) {
    const a = (u: number, v: number, w: number) => p(side * u, v, w);
    const shine = skin * (0.87 - 0.09 * side + sr * side * 0.26);
    const nose = a(0, 0.035, 1.72);
    const root = a(0.31, 0, 0.28);
    const spine = a(0, 0.235, 0.14);
    const aft = a(0.27, 0.039, -0.95);
    const keel = a(0, -0.19, -0.77);
    body.triangle(nose, root, spine, ceramic, shine);
    body.triangle(nose, root, keel, graphite);
    body.quad(spine, root, aft, core, ceramic, shine * 0.8);
    body.quad(keel, root, aft, a(0.18, -0.145, -0.89), graphite);
    body.triangle(keel, aft, core, metal, 0.64);
    body.line(core, spine, 0.015, vermilion);
    const panel = (d: number, r: number) => a(r, 0.256 - d * 0.066 - r * 0.49, 0.14 - d);
    body.quad(panel(0.31, 0.045), panel(0.31, 0.139), panel(0.93, 0.175), panel(0.93, 0.045), graphite);
    for (let k = 0; k < 7; k++) {
      const u = 0.35 + 0.084 * k;
      const v = panel(u, 0.054);
      const w = panel(u, 0.14 + k * 0.004);
      v[1] += 0.005;
      w[1] += 0.005;
      body.line(v, w, 0.0075, metal, 1.55);
    }
    const glass = a(0.14, 0.19, 0.27);
    const ridge = a(0, 0.325, 0.31);
    const front = a(0, 0.155, 1.01);
    const back = a(0, 0.231, -0.19);
    body.triangle(glass, ridge, front, 0x5aa8c4, shine);
    body.triangle(glass, ridge, back, 0x102f51, shine);
    body.triangle(glass, front, back, dark);
    body.line(glass, back, 0.011, metal);
    body.line(glass, ridge, 0.008, ice);
    body.line(back, ridge, 0.009, ceramic);

    const tip = a(1.31, 0.19, -1.01);
    const tipEdge = a(1.265, 0.134, -1.106);
    const shoulder = a(0.26, 0.048, 0.79);
    const sweep = a(0.81, 0.04, -0.37);
    const inner = a(0.24, -0.011, -0.64);
    const outer = a(0.89, 0.027, -0.81);
    body.triangle(shoulder, sweep, tip, ceramic, shine);
    body.triangle(shoulder, sweep, inner, metal, shine);
    body.triangle(tip, sweep, outer, ceramic, shine * 0.86);
    body.triangle(sweep, inner, outer, ceramic, shine);
    body.quad(inner, outer, tip, tipEdge, graphite);
    body.quad(outer, tip, tipEdge, a(0.87, -0.04, -0.84), graphite);
    body.quad(a(0.6, 0.041, 0.17), a(0.74, 0.071, -0.023), a(1.12, 0.12, -0.924), a(0.94, 0.057, -0.825), vermilion, shine);
    body.triangle(tip, a(1.17, 0.136, -0.66), a(1.11, 0.129, -0.94), graphite);
    body.line(outer, tipEdge, 0.016, metal);
    light.line(outer, tipEdge, 0.008, ice, 0.85);
    light.light(...tipEdge, 0.114, side < 0 ? 0xff472c : teal, 1.45 + Math.sin(t * 5) * 0.61);

    const tail = a(0.781, 0.68, -1.11);
    const base = a(0.36, 0.12, 0.05);
    const rear = a(0.44, 0.121, -0.95);
    body.triangle(tail, base, rear, ceramic, shine);
    body.triangle(tail, rear, a(0.699, 0.50, -1.18), vermilion, shine);
    body.triangle(tail, base, a(0.76, 0.526, -1.04), metal);
    body.triangle(tail, a(0.58, 0.419, -0.67), a(0.672, 0.498, -1.06), vermilion);
    body.line(a(0.55, 0.265, -1.0), a(0.66, 0.4, -0.89), 0.027, vermilion);
    body.line(a(0.43, 0.145, -0.94), a(0.67, 0.415, -1.124), 0.012, graphite);
    const engine = a(0.416, 0.014, -1.043);
    const nozzle = (angle: number, r: number, depth: number) => a(0.416 + Math.cos(angle) * r, 0.014 + Math.sin(angle) * r, depth);
    for (let j = 0; j < 12; j++) {
      const u = j * tau / 12;
      const v = u + tau / 12;
      const shade = 0.55 + Math.sin(u - 0.15) * 0.39;
      const strip = (r1: number, d1: number, r2: number, d2: number, color: number, k: number) => {
        body.quad(nozzle(u, r1, d1), nozzle(v, r1, d1), nozzle(v, r2, d2), nozzle(u, r2, d2), color, k);
      };
      strip(0.054, 0.65, 0.193, -0.36, ceramic, shade);
      strip(0.193, -0.36, 0.182, -0.53, vermilion, shade);
      strip(0.182, -0.53, 0.165, -0.78, ceramic, shade);
      strip(0.165, -0.78, 0.138, -1.02, j % 2 ? metal : graphite, shade + 0.16);
      strip(0.138, -1.02, 0.112, -1.04, metal, shade);
      strip(0.112, -1.04, 0.083, -1.04, dark, 1);
      body.triangle(engine, nozzle(u, 0.083, -1.04), nozzle(v, 0.083, -1.04), ice);
    }
    light.light(...a(0.416, 0.015, -1.063), 0.128, 0xe3fbff, 2.1);
    light.light(...a(0.416, 0.015, -1.092), 0.38, 0x197bff, 0.76 + 0.36 * throttle);
    light.light(...engine, 0.78, ice, 0.33, 0.031);
    let prev = engine;
    for (let k = 1; k <= 14; k++) {
      const f = k / 14;
      const j = f * (1.72 + 1.42 * throttle) * (1 + 0.05 * Math.sin(t * 56 + side));
      const plume = a(0.416, 0.015, -1.08 - j);
      plume[0] -= game.vx * f * f * 0.081;
      plume[1] -= game.vy * f * f * 0.081;
      const taper = 1 - f;
      const a1 = taper + 1 / 14;
      light.plume(prev, plume, 0.18 * a1 + 0.047, 0.18 * taper + 0.047, 0x226bff, a1 * 0.77, taper * 0.77);
      light.plume(prev, plume, 0.067 * a1 + 0.019, 0.067 * taper + 0.019, ice, a1 * 1.35, taper * 1.35);
      prev = plume;
    }
    body.quad(a(0, 0.108, -0.9), aft, a(0.168, -0.135, -0.9), a(0, -0.167, -0.89), dark);
    for (let i = 0; i < 4; i++) {
      const d = 0.033 + 0.043 * i;
      light.line(a(d, 0.059, -0.951), a(d + 0.02, 0.057, -0.951), 0.011, ice, 1.6);
    }
  }
  body.hull = false;
  if (game.stage !== 3 || game.home) return;
  for (const side of [-1, 1]) {
    const into = smooth(game.phase * 6) * smooth((1 - game.phase) * 5);
    const cx = x + side * (2.14 + 4.8 * (1 - into) + 0.29 * Math.sin(t * 1.34));
    const cy = y + 0.53 + 0.4 * Math.sin(t * 1.76 + side * 2.94);
    const cz = 3 + 2.4 * Math.cos(t * 0.73 + side);
    const q = (a: number, b: number, c: number): Point => [cx + a, cy + b, cz + c];
    for (const s of [-1, 1]) {
      body.triangle(q(0, 0.2, 0), q(0.26 * s, -0.04, -0.21), q(0, 0, 0.53), ceramic, 0.93 - 0.16 * s);
      body.triangle(q(0, 0.2, 0), q(0.26 * s, -0.04, -0.21), q(0, -0.12, -0.18), metal);
    }
    light.light(...q(0, 0.015, -0.23), 0.205, teal, 1.74);
    light.plume(q(0, 0, -0.22), q(0.23 * side, -0.4, -2.51), 0.092, 0.027, teal, 1.2, 0);
  }
  light.light(...core, 0.14, white, 0.53);
}
