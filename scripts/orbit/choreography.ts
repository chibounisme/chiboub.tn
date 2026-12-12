import { blocking } from './blocking.ts';
import { ease, type Vec } from './camera.ts';

const { sin, cos, abs, PI } = Math;
const sweep = [0.91, 0.78, 0.72, 0.85, 0.81, 0.68, 1.02, 0.91];

function axes(yaw: number, pitch: number, roll: number): [Vec, Vec, Vec] {
  const x = cos(yaw);
  const a = sin(yaw);
  const y = cos(pitch);
  const b = sin(pitch);
  const z = cos(roll);
  const c = sin(roll);
  return [
    [x * z + a * b * c, y * c, -a * z + x * b * c],
    [-x * c + a * b * z, y * z, a * c + x * b * z],
    [a * y, -b, x * y],
  ];
}

function rail(chapter: number, step: number, motion: number): [Vec, Vec] {
  const a = step * PI;
  const z = 1.8 - 1.38 * (step + 0.5);
  const bank = motion * cos(a * 0.5);
  switch (chapter) {
    case 0:
      return [[1.6 * sin(a * 0.53), -1.2 * cos(a * 0.51), z], [0.37 * sin(a * 0.53), 0.2 * cos(a * 0.51), 0.31 * bank]];
    case 1:
      return [[1.4 * (step - 1.5), 0.5 * cos(a), z], [-0.38 + 0.31 * sin(a), 0.12 * cos(a), -0.22 * bank]];
    case 2:
      return [[1.9 * (step - 1), 0.63 * cos(a), z], [0.39 * cos(a), 0.19 * sin(a) - 0.21, -0.32 * sin(a)]];
    case 3:
      return [[1.46 * cos(a * 0.64), 1.1 * (step - 1.5), z], [0.45 * cos(a * 0.64), 0.24 * sin(a * 0.64), 0.23 * sin(a)]];
    case 4:
      return [[0.62 * sin(a * 0.71), 0.27 * cos(a * 0.92), z], [0.2 * sin(a * 0.71), -0.1 * cos(a), 0.41 * bank]];
    case 5:
      return [[1.27 * cos(a), sin(a * 0.56), z], [0.58 * cos(a), -0.22 * sin(a), 0.47 * sin(a)]];
    case 6:
      return [[0.97 * (step - 1.5), 1.11 * sin(a * 0.27 - 1.25), z * 0.44], [-0.32 * cos(a * 0.31), 0.18 * sin(a * 0.43), 0.11 * bank]];
    default:
      return [[1.7 * sin(a * 0.65), 1.68 * (step - 1), z], [0.47 * sin(a * 0.65), 0.31 - 0.22 * sin(a), -0.39 * bank]];
  }
}

// Position in frame widths, frame heights and focal distances, then local yaw, pitch and roll.
function crossing(chapter: number, q: number, side: number): [Vec, Vec] {
  const arc = sin(PI * q);
  switch (chapter) {
    case 0: return [[0.27 * arc, 0.83 * q, -1.2 * q], [1.1 * q, -0.52 * q, 1.1 * q * q]];
    case 1: return [[-1.18 * q, 0.11 * side * arc, -0.81 * q], [-1.97 * q, 0.24 * q, -0.13 * side * arc]];
    case 2: return [[-0.97 * q, side * Math.sign(q) * 0.29 * ease(0.1, 0.5, abs(q)), 0.53 * q], [0.73 * q, -1.54 * side * q, 1.7 * q]];
    case 3: return [[side * 0.86 * q, 0.38 * arc, 0.95 * q], [-1.44 * side * q, -0.39 * q, 1.61 * side * q]];
    case 4: return [[side * 0.65 * Math.max(q, 0), -0.29 * q, -3.4 * q], [0.21 * q, 0.29 * q, -0.78 * side * q]];
    case 5: return [[side * 0.97 * q, 0.65 * q, -1.21 * q], [-1.42 * side * q, 0.31 * q, -2.5 * side * q]];
    case 6: return [[0.32 * q, -0.86 * q, 0.48 * q], [-0.39 * q, 1.56 * q, -0.17 * q]];
    default: return [[0.16 * side * arc, -1.11 * q, -0.88 * q], [-0.86 * q, 0.98 * q, 0.79 * side * q]];
  }
}

export function choreograph(chapter: number, beat: number, local: number, aspect: number) {
  // The two words in a handoff share one lens and camera, including the acceleration.
  const time = 4 * beat + local;
  const boundary = Math.round(time / 4);
  const offset = time - 4 * boundary;
  const width = sweep[chapter]!;
  const fly = ease(-width, width, offset);
  const motion = 4 * fly * (1 - fly);
  const step = 0.2 * (time / 4 - 0.5) + 0.8 * (boundary - 1 + fly);
  const [eye, view] = rail(chapter, step, motion);
  const [right, up, back] = axes(...view);
  const forward: Vec = [-back[0], -back[1], -back[2]];
  const lens = (0.72 + 0.37 * ease(0.45, 1.88, aspect)) * (1 - 0.12 * motion);
  const focus = 1.86 + 0.14 * cos(step * PI);

  const side = beat % 2 === 0 ? 1 : -1;
  const q = local < 2 ? fly - 1 : fly;
  const [travel, turn] = crossing(chapter, q, local < 2 ? side : -side);
  const opacity = 1 - ease(0.32, 0.84, abs(q));
  const drift = sin((local - 2) * PI / 4);
  const pan = side * drift;
  const skew = ease(0.5, 1.64, aspect);
  const yaw = (0.21 + 0.13 * skew) * pan + 0.067 * cos(chapter * 1.83);
  const tilt = [0.033, 0.023, -0.181, 0.026, -0.117, 0.112, 0, 0.081][chapter]!;
  const pitch = 0.084 * sin(chapter + beat + local * 0.86) + tilt;
  const accent = [0.015, -0.018, 0, -0.059, 0.042, 0.129, 0, 0][chapter]!;
  const roll = 0.038 * pan + accent * side * (0.57 + 0.43 * skew);
  const [x, y, z] = axes(yaw + turn[0], pitch + turn[1], roll + turn[2]);
  const { textX, textY, size: fraction } = blocking(chapter, beat, aspect);
  const size = fraction * Math.min(0.386 * aspect, 0.668) * (1 + drift * 0.049) / lens;
  const scale = size * focus;

  // Correct the perspective offset of the near edge. Keep even a rotating corner in front of the lens.
  const depth = Math.max(focus * Math.exp(travel[2]), scale * (abs(x[2]) + 0.46 * abs(y[2])) + 0.08);
  const cx = (travel[0] + 0.021 * pan + textX * (1 - motion)) * aspect / lens + 0.5 * size * size * sin(2 * yaw);
  const cy = (travel[1] + 0.022 * sin(time * 0.83) + textY * (1 - motion)) / lens;
  const model = new Float32Array(16);
  for (let i = 0; i < 3; i++) {
    const r = right[i]!;
    const u = up[i]!;
    const b = back[i]!;
    const component = (v: Vec) => scale * (r * v[0] + u * v[1] + b * v[2]);
    model[i] = component(x);
    model[4 + i] = component(y);
    model[8 + i] = component(z);
    model[12 + i] = eye[i]! + depth * (cx * r + cy * u - b);
  }
  model[15] = 1;
  return { eye, forward, right, up, lens, focus, model, opacity, motion };
}
