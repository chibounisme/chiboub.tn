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
  [2.5, 1.6],
  [4, 2.67],
  [5.65, 4],
  [7.35, 5.5],
  [7.85, 5.88],
  [9.9, 8.2],
  [11, 9.34],
  [12.7, 10.85],
  [14.6, 12.6],
  [15.65, 14.05],
  [17.35, 16.46],
  [18, 17.27],
  [19.6, 18.92],
  [20.85, 20.23],
  [21.6, 21.15],
  [23.72, 23.8],
  [25.5, 25.46],
  [27.6, 28.2],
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
  [0.48, -2.62, 0.3, 211],
  [0.94, -2.51, 0.46, 209],
  [1.28, -2.21, 0.93, 206.2],
  [1.58, -1.48, 2.2, 201.7],
  [1.94, 0.57, 3.92, 192.2],
  [2.12, 0.92, 4.62, 185.65],
  [2.51, -2.02, 6.44, 169],
  [2.94, 1.19, 4.56, 147],
  [3.4, -0.15, 9.61, 124],
  [3.8, 5.37, 11.42, 106],
  [4.2, 13.44, 14.33, 91],
  [4.45, 15.47, 17.4, 87.1],
  [4.78, 14.14, 21.21, 86.16],
  [5.08, 15.54, 24.16, 84.66],
  [5.31, 16.83, 26.12, 82.39],
  [5.52, 17, 26.8, 82],
]);

// World time, camera, target, roll and vertical field of view.
const flight = track([
  [1.3, -6.7, 3.65, 250, -1.4, 6.15, 210, 0, 49.5],
  [2, -2.7, 5.17, 216.7, -0.45, 6.86, 180.7, 0, 49.35],
  [2.53, -0.6, 7.25, 191, -0.5, 7, 158, -0.8, 49],
  [3.15, 0.55, 8.7, 162, 2.5, 8.3, 128, -2, 51],
  [3.8, 0, 12.6, 131, 10.8, 14.9, 93, -0.5, 53],
  [4.25, 3.15, 14.2, 113.7, 14.6, 19.6, 82, 2, 54],
  [4.58, 8.1, 15.7, 104, 15.4, 23, 78, 2.5, 55],
  [4.97, 14.92, 18.7, 95.4, 17, 30.8, 67.8, 0.5, 55],
  [5.42, 18.6, 22.44, 89.45, 13.8, 37.98, 61, -2, 54],
  [5.88, 17, 26.8, 82, 9, 43.46, 53, -3, 52],
  [6.56, 10.6, 25.39, 71.4, 4.1, 35.4, 37.4, -1.5, 51],
  [7.25, 1.6, 15.35, 67.4, 1.1, 19.3, 32.2, 1, 52],
  [7.9, -2.1, 5.49, 65.21, 2.4, 6.2, 32, 1.5, 53],
  [8.5, -2.8, 2.3, 61.5, 3.55, 3.71, 32, -0.5, 54],
  [9, -2.42, 2.28, 56.6, 4.16, 4.06, 32, -1.2, 55],
  [9.34, -2.62, 2.8, 51.4, 3.84, 3.13, 27.2, -1, 56],
  [9.98, -3.24, 7.7, 44.88, 0.14, 0.44, 22.5, 0.5, 57],
  [10.85, -2.8, 13.45, 38.45, -2.41, -1.63, 23.14, -2.6, 55],
  [11.29, -4.2, 12.93, 34.98, -3.28, -1.6, 19.3, -2.5, 53],
  [12.03, -5.7, 6.96, 23.9, -4.05, 0.18, 5.9, 0, 48],
  [12.8, -5.76, 2.5, 16.9, -2.87, 2.3, 0, -0.5, 46],
  [13.5, -5.42, 2.4, 15.8, -2.09, 4.13, 0, -1, 47],
  [14.5, -3.5, 3.2, 16, -1.03, 4.93, 0, 0, 48],
  [15.4, -0.96, 4.2, 16.5, 0.09, 5.18, 0, 1, 48],
  [16.95, 4.41, 5.6, 14.8, 1.54, 5.59, 0, -1, 47],
  [18.23, 7.2, 4.9, 15.5, 2.74, 4.26, 0, 0, 47],
  [18.92, 6.6, 5.46, 15, 3.2, 3.69, 0, 1.5, 47],
  [19.69, 4.36, 6, 16.7, 4.35, 2.57, 0, 0.7, 47],
  [20.23, 1.89, 6.48, 18.3, 4.95, 1.85, 0, 0, 47],
  [21.15, -0.88, 7.16, 20.45, 5.46, 2.24, 0, -1, 49],
  [21.75, -1.95, 7.49, 19.4, 5.43, 2.54, 0, -1.5, 52],
  [22.67, -1.33, 5.82, 15.6, 4.6, -0.21, 0.7, -2, 58],
  [23.24, 0.1, 2.63, 11.8, 3.8, -1.85, 0.4, -2.5, 62],
  [23.8, 2.25, 0.65, 6.86, 5.12, -2.3, -3.1, -3, 64],
  [24.37, 3.68, -2.71, 3.73, 6.26, -3.01, -4.6, -4, 64],
  [25.2, 4.74, -7.75, 2.13, 8.28, -2.76, -8.4, -3, 61],
  [26.34, 5.79, -9.92, 1.25, 11.02, -1.82, -9.9, -1, 56],
  [27.32, 6.94, -9.48, 0.68, 12.32, -0.16, -9.6, 1, 55],
  [28.3, 7.67, -8.29, 0.1, 11.7, 4.42, -8.5, 2, 55],
  [30, 8.22, -5.43, -1.2, 10.11, 8, -5.3, 2, 56],
]);

export function worldTime(seconds: number) {
  return timeline(seconds)[0]!;
}

export function waveTime(seconds: number) {
  return 15.31875 + 0.475 * (seconds - 11);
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
  // Integrate smootherstep so the camera reaches flight speed just before the arch.
  const lead = Math.max(0, 1 - t / 2.6);
  const path = flight(t + 2.6 * lead ** 4 * (2.5 - 3 * lead + lead * lead));
  const eye = camera.position.fromArray(path);
  target.fromArray(path, 3);
  const breach = smooth(11.52, 14.52, t) * smooth(23.43, 21.65, t);
  const swim = smooth(24.05, 25.81, t) * smooth(29.25, 26.9, t);
  const dive = smooth(21.77, 23.8, t) * smooth(25.14, 24.22, t);
  const drift = smooth(24, 25.31, t) * smooth(28.21, 27.02, t);
  let bank = path[6]!;
  let fov = path[7]! + portrait * (21 + 5 * breach + 9 * swim + 4 * dive * (1 - swim));
  eye.addScaledVector(delta.subVectors(eye, target), portrait * (0.404 * breach + 0.393 * swim));

  // Track the eye in world space without inheriting the head joint's rotation.
  const close = smooth(13.55, 17.18, t) * smooth(19.6, 17.19, t);
  if (close > 0) {
    center.set(3.799, 0.276, 1.29004).applyMatrix4(head);
    const u = smooth(15.3, 19.32, t);
    offset.set(-0.21 + 0.31 * u, -0.035 + 0.225 * u, 1.33 - 0.27 * u);
    const near = offset.length() * (1 - 0.19 * portrait);
    offset.normalize();
    focus.set(-0.035 + 0.065 * u, -0.023 + 0.036 * u, 0).divideScalar(near);
    const wide = eye.distanceTo(center);
    const distance = wide * (near / wide) ** close;
    eye.sub(center).normalize().lerp(offset, close).setLength(distance).add(center);
    target.sub(center).divideScalar(wide).lerp(focus, close).multiplyScalar(distance).add(center);
    bank = MathUtils.lerp(bank, -3 + 3 * u, close);
    fov = MathUtils.lerp(fov, 31 - 3 * u + 13 * portrait, close);
  }
  const apex = smooth(17.35, 19.31, t) * smooth(22.34, 19.60, t);
  eye.addScaledVector(delta.subVectors(eye, target), portrait * 0.325 * apex);
  target.sub(eye).applyAxisAngle(up, portrait * (0.089 * drift - 0.124 * dive)).add(eye);

  const span = Math.min(1, eye.distanceTo(target) / 12);
  const pan = (0.58 + 0.71 * breach) * span * (1 - dive);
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
