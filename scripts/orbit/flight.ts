import type { Matrix4, PerspectiveCamera, Vector2 } from 'three';
import { MathUtils, Vector3 } from 'three';
import { ease, LENGTH } from './motion.ts';

// Natural cubic splines keep acceleration continuous across unevenly spaced cues.
function track(keys: number[][]) {
  const last = keys.length - 1;
  const times = keys.map((key) => key[0]!);
  const values = keys.map((key) => key.slice(1));
  const result = new Float64Array(values[0]!.length);
  const curvature = keys.map(() => new Float64Array(result.length));
  const upper = new Float64Array(keys.length);
  for (let i = 1; i < last; i++) {
    const left = times[i]! - times[i - 1]!;
    const right = times[i + 1]! - times[i]!;
    const pivot = 2 * (left + right) - left * upper[i - 1]!;
    upper[i] = right / pivot;
    for (let j = 0; j < result.length; j++) {
      const a = (values[i]![j]! - values[i - 1]![j]!) / left;
      const b = (values[i + 1]![j]! - values[i]![j]!) / right;
      curvature[i]![j] = (6 * (b - a) - left * curvature[i - 1]![j]!) / pivot;
    }
  }
  for (let i = last - 1; i > 0; i--) {
    for (let j = 0; j < result.length; j++) {
      curvature[i]![j] = curvature[i]![j]! - upper[i]! * curvature[i + 1]![j]!;
    }
  }
  return (time: number) => {
    const t = MathUtils.clamp(time, times[0]!, times[last]!);
    let i = 1;
    while (i < last && times[i]! < t) i++;
    const h = times[i]! - times[i - 1]!;
    const b = (t - times[i - 1]!) / h;
    const a = 1 - b;
    for (let j = 0; j < result.length; j++) {
      const bend = (a ** 3 - a) * curvature[i - 1]![j]! + (b ** 3 - b) * curvature[i]![j]!;
      result[j] = a * values[i - 1]![j]! + b * values[i]![j]! + h * h / 6 * bend;
    }
    return result;
  };
}

const timeline = track([
  [0, 0],
  [5.4, 1.55],
  [9.1, 2.84],
  [13.45, 4.31],
  [16.6, 5.5],
  [18, 5.88],
  [19.6, 6.56],
  [22.5, 8.2],
  [24.75, 9.34],
  [27.25, 10.39],
  [28.5, 10.85],
  [31.05, 11.7],
  [32.72, 12.32],
  [33.35, 12.6],
  [34.25, 13.43],
  [35.35, 14.45],
  [38.25, 16.95],
  [39, 17.27],
  [42.05, 18.92],
  [43.1, 19.69],
  [43.64, 20.23],
  [43.88, 20.4],
  [44.74, 21.15],
  [45.38, 21.49],
  [47.91, 22.67],
  [50.01, 23.46],
  [51.6, 23.8],
  [53.35, 24.21],
  [55.78, 25.1],
  [59.4, 26.75],
  [63.5, 28.3],
  [LENGTH, 30],
]);

// Physical seconds from the apex. The close-up stretches the middle of the arc.
const breachTime = track([
  [0, -14.41],
  [11.7, -2.71],
  [12.6, -1.78],
  [13.43, -0.96],
  [13.9, -0.629],
  [14.5, -0.405],
  [15.4, -0.208],
  [16.95, -0.029],
  [17.27, 0],
  [18, 0.117],
  [18.92, 0.4],
  [19.69, 0.645],
  [20.23, 0.84],
  [20.4, 0.92],
  [21, 1.22],
  [21.49, 1.49],
  [22.67, 2.29],
  [24, 3.53],
  [30, 9.53],
]);

const spark = track([
  [0.48, -3, 9.6, 270],
  [0.78, -4.71, 8.12, 254],
  [1.05, -5.1, 5.6, 240],
  [1.42, -1.82, 3.81, 218],
  [1.93, 4.39, 1.81, 196],
  [2.47, -4.92, 6.13, 171],
  [2.88, 1.47, 3.02, 150],
  [3.39, -4.5, 10.02, 124],
  [3.8, 4.76, 9.1, 106],
  [4.2, 14, 12.6, 91],
  [4.47, 20.27, 16.67, 85.8],
  [4.75, 14.4, 20.6, 85.4],
  [4.94, 13.23, 22.7, 82.8],
  [5.13, 14.9, 25.1, 82.43],
  [5.31, 17, 24.84, 82],
]);

// World time, camera, target, roll and vertical field of view.
const flight = track([
  [0, -9.6, 9, 302, 2.5, 6, 247, -2, 43],
  [1.3, -5, 7.5, 246, 4.1, 5, 199, 1, 45],
  [2, -1.2, 7.02, 216, 1.5, 6.7, 179, 1, 47],
  [2.53, -0.6, 7.25, 191, -1.4, 7, 158, -2, 49],
  [3.15, 0.9, 9, 162, -1.7, 7.6, 128, -4, 52],
  [3.6, -0.2, 13.5, 141, 5.3, 10.7, 103, -1, 54],
  [4.04, -2.3, 16.1, 121, 14, 13.8, 84.3, 3, 54],
  [4.5, 3.1, 14.2, 104, 17.2, 20.5, 82, 4, 52],
  [4.95, 13.34, 17.93, 95.61, 18.6, 31.29, 71.55, 2, 54],
  [5.23, 17.83, 20.72, 91.55, 15.7, 36.9, 65.3, -3, 56],
  [5.5, 18.67, 23.14, 88.2, 11.28, 39.33, 60.7, -6, 55],
  [5.88, 17, 26.8, 82, 9.17, 43.92, 52.8, -6, 49],
  [6.25, 14.1, 28.41, 75.67, 4.9, 43.16, 42.4, -4, 46],
  [6.56, 10.2, 26.64, 71.32, 0.9, 37.86, 37.4, -3, 48],
  [7.25, 1.6, 15.35, 67.4, 0.45, 20.24, 32.2, 3, 53],
  [7.9, -2.1, 5.49, 65.21, 2.4, 6.2, 32, 2, 53],
  [8.2, -2.8, 2.95, 63.4, 2.4, 3.7, 32, 0, 54],
  [8.74, -2.5, 2.15, 59.18, 3.05, 3.47, 34, -3, 54],
  [9.1, -2.42, 2.26, 54.8, 3.5, 4.23, 35, -3, 54.5],
  [9.34, -2.62, 2.74, 51.4, 3.65, 4.59, 32.2, -1.4, 56],
  [9.65, -3.05, 4.42, 46.5, 2.81, 4.69, 25.6, 0.8, 59],
  [9.98, -3.24, 8.1, 42, 0.03, 3.56, 20.6, 1, 60.6],
  [10.39, -2.43, 15.17, 37.34, -1.55, 0.14, 17.5, -1.5, 58],
  [10.85, -2.8, 21.71, 33.6, -2.37, -1.25, 20.8, -6, 52.5],
  [11.29, -4.2, 21, 30.7, -3.18, -2.2, 16.8, -5, 49],
  [11.7, -5.3, 13.74, 25.4, -4.37, -1.14, 8, -1, 47.5],
  [12.03, -5.7, 7.78, 21.9, -4.32, -0.54, 3.4, 1.5, 45],
  [12.3, -5.33, 4.1, 19.5, -3.5, 0.64, 0.5, 1, 42.5],
  [12.8, -5.76, 2.5, 16.9, -2.84, 2.38, 0, -1, 40],
  [13.5, -5.42, 2.4, 15.8, -2.09, 4.13, 0, -2, 44],
  [14.5, -3.5, 3.2, 16, -1.03, 4.93, 0, 1, 48],
  [15.4, -0.96, 4.2, 16.5, 0.09, 5.18, 0, 2, 49],
  [16.3, 2.04, 5, 16, 0.74, 5.45, 0, 0, 48],
  [16.95, 4.41, 5.6, 14.8, 1.54, 5.59, 0, -2, 45],
  [17.55, 6.1, 2.32, 16.5, 2.13, 4.72, 0, -2, 49],
  [18.23, 8.3, 3.38, 14.7, 2.74, 4.51, 0, 0, 47],
  [18.92, 7.5, 5.06, 14, 3.2, 3.69, 0, 3, 46],
  [19.69, 4.36, 6, 16.7, 4.35, 2.57, 0, 1, 45],
  [20.23, 1.89, 6.48, 18.3, 4.95, 1.85, 0, 0, 44],
  [21.15, -0.88, 7.16, 20.45, 5.46, 2.24, 0, -1, 46],
  [21.75, -1.95, 7.49, 19.4, 5.43, 3.61, 0, -2, 50],
  [22.67, -1.33, 6.91, 15.6, 5.31, 0.03, 0.7, -4, 59],
  [23.24, 0.1, 4.67, 11.8, 5.1, -1.49, 0.4, -6, 63],
  [23.8, 2.25, 0.524, 6.86, 4.34, -1.956, -3.1, -5, 65],
  [24.37, 3.68, -4.59, 3.73, 6.26, -3.54, -4.6, -8, 67],
  [25.2, 4.74, -8.14, 2.13, 8.28, -2.32, -8.4, -7, 62],
  [26.34, 5.79, -9.92, 1.25, 11.02, -1.69, -9.9, -3, 54],
  [27.32, 6.94, -9.48, 0.68, 12.32, -0.16, -9.6, 2, 53],
  [28.3, 7.67, -8.29, 0.1, 11.7, 4.42, -8.5, 4, 55],
  [30, 8.22, -5.43, -1.2, 10.11, 8, -5.3, 5, 56],
]);

export function worldTime(seconds: number) {
  return timeline(seconds)[0]!;
}

export function waveTime(seconds: number) {
  return 9.75 + 0.225 * seconds;
}

export function sprayTime(t: number) {
  return 13.9 + breachTime(t)[0]!;
}

export function breachOffset(t: number, root: Vector3, translation: Vector3) {
  const time = breachTime(t)[0]!;
  const air = MathUtils.clamp(time, -0.74, 0.92);
  const drag = Math.max(0, time - air);
  const y = 4.72 - 4.905 * air * air - 9.81 * air * (time - air) / (1 + 1.74 * drag);
  const x = 1.12 + 4.25 * (time - drag + drag / (1 + 3 * drag));
  const blend = smooth(12.65, 13.87, t) * smooth(22.38, 20.94, t);
  translation.set(x - root.x, y - root.y, 0).multiplyScalar(blend);
}

export function guide(t: number, target: Vector3) {
  return target.fromArray(spark(t));
}

function smooth(start: number, end: number, t: number) {
  const p = MathUtils.clamp((t - start) / (end - start), 0, 1);
  return p ** 3 * (10 + p * (6 * p - 15));
}

const target = new Vector3();
const center = new Vector3();
const offset = new Vector3();
const focus = new Vector3();
const delta = new Vector3();
const up = new Vector3(0, 1, 0);

export function aim(camera: PerspectiveCamera, t: number, aspect: number, head: Matrix4, look: Vector2) {
  const portrait = ease(1.68, 0.56, aspect);
  const path = flight(t);
  const eye = camera.position.fromArray(path);
  target.fromArray(path, 3);
  const breach = smooth(11.52, 14.52, t) * smooth(23.43, 21.65, t);
  const swim = smooth(24.05, 25.81, t) * smooth(29.25, 26.9, t);
  const dive = smooth(21.77, 23.8, t) * smooth(25.14, 24.22, t);
  const drift = smooth(24, 25.31, t) * smooth(28.21, 27.02, t);
  let bank = path[6]!;
  let fov = path[7]! + portrait * (21 + 5 * breach + 9 * swim + 4 * dive * (1 - swim));
  eye.addScaledVector(delta.subVectors(eye, target), portrait * (0.404 * breach + 0.393 * swim));

  // Follow the moving head joint, keeping the rate of magnification smooth.
  const close = smooth(14.04, 17.2, t) * smooth(19.54, 17.30, t);
  if (close > 0) {
    center.set(3.799, 0.276, 1.29004).applyMatrix4(head);
    const u = 0.5 + 0.67 * Math.tanh((t - 17.25) * 3.04);
    offset.set(-0.11 + 0.37 * u, 0.073 - 0.132 * u, 1.39 - 0.38 * u);
    const near = offset.length() * (1 - 0.19 * portrait);
    offset.transformDirection(head);
    focus.set(-0.042 + 0.075 * u, -0.008 + 0.006 * u, 0);
    const span = focus.length();
    focus.transformDirection(head).multiplyScalar(span / near);
    const wide = eye.distanceTo(center);
    const distance = wide * (near / wide) ** close;
    eye.sub(center).normalize().lerp(offset, close).setLength(distance).add(center);
    target.sub(center).divideScalar(wide).lerp(focus, close).multiplyScalar(distance).add(center);
    bank = MathUtils.lerp(bank, -6 + 4 * u, close);
    fov = MathUtils.lerp(fov, 27.5 - 5 * u + 13 * portrait, close);
  }
  const apex = smooth(17.6, 19.27, t) * smooth(22.34, 19.60, t);
  eye.addScaledVector(delta.subVectors(eye, target), portrait * 0.325 * apex);
  target.sub(eye).applyAxisAngle(up, portrait * (0.089 * drift - 0.124 * dive)).add(eye);

  const span = Math.min(1, eye.distanceTo(target) / 12);
  const pan = (0.58 + 0.71 * breach) * span;
  const travel = 1 - 0.7 * smooth(5.2, 5.71, t) * smooth(6.6, 6.1, t);
  eye.x += look.x * pan * travel;
  eye.y += look.y * pan * travel * 0.61;
  camera.lookAt(target);
  camera.rotateZ(-MathUtils.degToRad(bank));
  camera.rotateY(-look.x * (0.049 - 0.032 * close));
  camera.rotateX(look.y * (0.036 - 0.022 * close));
  camera.aspect = aspect;
  camera.fov = MathUtils.radToDeg(2 * Math.atan(Math.tan(MathUtils.degToRad(fov / 2)) * Math.max(1, 0.5625 / aspect)));
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}
