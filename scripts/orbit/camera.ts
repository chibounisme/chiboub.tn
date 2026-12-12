import type { Layout } from './type.ts';

export const duration = 144;
export const prologue = 16;
export const finale = 132;
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (x: number, low = 0, high = 1) => Math.max(low, Math.min(high, x));
export function ease(a: number, b: number, t: number) {
  const f = clamp((t - a) / (b - a));
  return f * f * f * (10 + f * (6 * f - 15));
}
export type Vec = [number, number, number];
export type Transform = [number, number, number, number];

// Monotone cubic interpolation keeps the camera inside the measured counter.
function interpolate(keys: number[][], time: number) {
  let i = 1;
  while (i < keys.length - 1 && time > keys[i]![0]!) i++;
  const a = keys[i - 1]!;
  const b = keys[i]!;
  const dt = b[0]! - a[0]!;
  const t = clamp((time - a[0]!) / dt);
  const sample = (j: number) => {
    const slope = (n: number) => {
      const k = keys[n - 1]!;
      const l = keys[n]!;
      return (l[j]! - k[j]!) / (l[0]! - k[0]!);
    };
    const velocity = (n: number) => {
      if (n === 0 || n === keys.length - 1) return 0;
      const v = slope(n);
      const w = slope(n + 1);
      return v * w <= 0 ? 0 : 2 * v * w / (v + w);
    };
    return mix(a[j]!, b[j]!, t * t * (3 - 2 * t)) +
      t * (1 - t) * dt * (velocity(i - 1) * (1 - t) - velocity(i) * t);
  };
  return sample;
}

export function camera(layout: Layout, aspect: number, seconds: number) {
  // Stretch the return while preserving the original path through the letters.
  const t = seconds <= finale ? clamp(seconds, 0, prologue) : mix(prologue, 24, clamp((seconds - finale) / (duration - finale)));
  const { headX, headWidth, roleX, roleY, roleWidth } = layout;
  const portrait = clamp((1.28 - aspect) * 1.14);
  const lens = mix(1.1, 0.68, portrait);
  const far = layout.height * lens;
  const frame = Math.max(4.6, headWidth * lens / (aspect * 0.76));
  const face = Math.min(far * 0.93, frame);
  const side = headX > 0 ? -1 : 1;
  const size = Math.min(1.5, Math.min(2.96, 1.78 * aspect / lens) / roleWidth);
  const passage = layout.radius / 0.152;
  const vertical = Math.min(roleY, -1.15);
  const sweep = Math.min(3.35, Math.abs(headX) + 1);
  // Time, eye, yaw, pitch, roll and focus distance, in units of the title's em.
  const keys = [
    [0.42, layout.x, layout.y, far, 0, 0, 0, far],
    [3.8, headX - side * 0.41, -0.46, face, 0.41 * side / face, 0.43 / face, -0.021, face],
    [5.35, -side * (sweep + 1.2), -0.65, 2.53 + 1.02 * portrait, 0.6 * side, 0.219, -0.064, 3.0],
    [7.1, -side * sweep, -0.47, 0.59, 1.194 * side, 0.289, -0.103, 1.62],
    [8.44, -1.45 * side, -0.294, 0.77, 0.942 * side, 0.352, -0.051, 1.31],
    [9.58, -0.203 * side, -0.074, 0.635, 0.24 * side, 0.091, 0.043, 0.69],
    [10.64, 0.012 * passage, 0.009 * passage, 0.22 * passage, -0.022, -0.017, 0.095, 0.3],
    [11.37, 0.019 * passage, 0.004, -0.01, -0.036, -0.014, 0.144, 0.37],
    [12.24, -0.011 * passage, -0.013, -0.34, 0.016, 0, 0.061, 0.65],
    [13.55, -0.034 * passage, -0.031 * passage, -0.87, 0.022, 0.016, -0.028, 3.1],
    [14.78, 0.081, 0, -1.41, -0.031, 0, 0, 2.53],
    [16.88, 1.54 - portrait * 0.56, -0.21, -2.13 + portrait * 0.47, -0.651 + portrait * 0.299, 0.115, 0.064, 2.18],
    [18.35, roleX * 0.36 + 1.22, -0.94, -1.51, -0.31, 0.14, 0.048, 2.7],
    [19.74, roleX * 0.86, vertical - 0.3, 1.23 + 0.79 * portrait, -0.128 + 0.06 * portrait, 0.087, 0.008, 3.53],
    [21.1, (roleX + headX) * 0.5, -1.13, face * 0.83, 0, 0, -0.013, face * 0.84],
    [23.55, layout.x, layout.y, far, 0, 0, 0, far],
  ];
  for (const k of keys) {
    k[3] = Math.asinh(k[3]!);
    k[7] = Math.log(k[7]!);
  }
  const value = interpolate(keys, t);
  const eye: Vec = [value(1), value(2), Math.sinh(value(3))];
  const cross = ease(6.4, 10.68, t);
  const settle = ease(16.97, 20.75, t);
  const depth = ease(4.1, 10.7, t) * (1 - ease(18.32, 21.4, t));
  const k = cross * (1 - settle);
  const scale = mix(1, size, cross * (1 - ease(18.5, 21.22, t)));
  const targetX = roleX * (1 - k);
  const targetY = roleY * (1 - k);
  const orbit = ease(12.45, 13.68, t) * (1 - ease(19.48, 21.11, t));
  const arm = interpolate([[13.55, -0.083, -0.035], [14.78, 0.081, 0.019],
    [16.88, 1.57 - portrait * 0.6, -0.159], [18.35, 0.91, -0.47], [19.85, 0.34, -0.3]], t);
  eye[0] = mix(eye[0], targetX + arm(1), orbit);
  eye[1] = mix(eye[1], targetY + arm(2), orbit);
  const half = roleWidth * scale * 0.5;
  const dx = targetX - eye[0];
  const dz = eye[2] + 3.94 * depth;
  // Bisect the two edges to keep the complete title in view even at grazing angles.
  const aim = (Math.atan2(dx - half, dz) + Math.atan2(dx + half, dz)) * 0.5;
  const yaw = mix(value(4), aim, orbit);
  const pitch = mix(value(5), Math.atan2(targetY - eye[1], Math.hypot(dx, dz)), orbit);
  const roll = value(6);
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const forward: Vec = [sin * cp, sp, -cos * cp];
  const right: Vec = [cos, 0, sin];
  const up: Vec = [-sp * sin, cp, sp * cos];
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  for (let i = 0; i < 3; i++) {
    const r = right[i]!;
    const u = up[i]!;
    right[i] = cr * r + sr * u;
    up[i] = cr * u - sr * r;
  }
  const mood = ease(0.15, 4.95, t) * (1 - ease(19.2, 23.85, t));
  const layers: Transform[] = [
    [0, 0, 0, 1],
    [targetX - roleX * scale, targetY - roleY * scale, -3.94 * depth, scale],
  ];
  const dotX = layout.dot[0] * scale;
  const dotY = layout.dot[1] * scale;
  const path = [
    [0, headX * 2, 0.65, 0.34], [4, headX - 1.32, 0.49, 0.27],
    [6.7, -1.42 * side, 0.21, 0.05], [8.23, layout.spark[0], layout.spark[1], 0.018],
    [9.3, -0.18, 0.233, 0.04], [10.2, 0.092, 0.11, -0.09],
    [11.23, -0.063, -0.038, -0.49], [12.2, 0.056, 0.024, -1.47],
    [13.21, -0.39 * half, 0.23, -3.22], [14.72, dotX, dotY, -3.926],
    [16.81, dotX, dotY, -3.926], [18.41, roleX * 0.39, -0.69, -3.74],
    [19.82, roleX * 0.81, vertical + 0.32, -2.3], [22, roleX, roleY + 0.2, 0.035],
  ];
  const trail = new Float32Array(16 * 3);
  for (let i = 0; i < 16; i++) {
    const point = interpolate(path, t - i * 0.035);
    trail[i * 3] = point(1);
    trail[i * 3 + 1] = point(2);
    trail[i * 3 + 2] = point(3);
  }
  const fire = trail.subarray(0, 3);
  const landing = ease(134.86, 135.52, seconds) * (1 - ease(135.52, 136.43, seconds));
  const glow = ease(3.62, 6.43, t) * (1 - ease(14.83, 15.43, seconds)) + 0.73 * landing;
  if (landing > 0) {
    fire[0] = targetX + dotX;
    fire[1] = targetY + dotY;
    fire[2] = layers[1]![2] + 0.014;
  }
  return { page: [layout.x, layout.y, layout.height, -5.6 * depth - 0.41 * mood], eye, forward, right, up, lens, aspect, t, mood, focus: Math.exp(value(7)), layers, fire, glow, trail };
}

export type Camera = ReturnType<typeof camera>;
