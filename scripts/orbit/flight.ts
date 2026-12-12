import type { Matrix4, PerspectiveCamera, Vector2 } from 'three';
import { CubicInterpolant, MathUtils, Vector3 } from 'three';
import { ease } from './motion.ts';

function track(keys: number[][]) {
  return new CubicInterpolant(
    Float32Array.from(keys, (row) => row[0]!),
    new Float32Array(keys.flatMap((row) => row.slice(1))),
    keys[0]!.length - 1,
  );
}

const timeline = track([
  [0, 0],
  [4.8, 1.55],
  [7.2, 2.76352],
  [9.6, 4.35],
  [12, 5.5],
  [12.9, 5.88],
  [14.4, 6.56],
  [16.8, 8.04],
  [19.2, 9.34],
  [21.6, 10.39],
  [22.8, 10.85],
  [24.6, 11.7],
  [26.4, 12.684],
  [27.6, 13.43],
  [29.4, 14.424],
  [33.6, 16.95],
  [34.2, 17.27],
  [38.4, 18.92],
  [40.2, 19.689],
  [41.4, 20.226],
  [41.7, 20.4],
  [43.2, 21.15],
  [43.8, 21.49],
  [45.6, 22.67],
  [46.8, 23.46],
  [48, 23.8],
  [49.2, 24.21],
  [50.4, 25.1],
  [52.8, 26.75],
  [55.2, 28.3],
  [60, 30],
]);

const swell = track([
  [0, 0],
  [8, 8],
  [11.9, 11.5],
  [13.55, 12.83],
  [15, 13.61],
  [17.7, 14.25],
  [18.8, 14.7],
  [20.32, 15.78],
  [21.43, 16.92],
  [30, 25.49],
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
  [2, -1.2, 6.3, 216, 1.5, 6.7, 179, 1, 47],
  [2.53, -0.6, 6.5, 191, -1.4, 7, 158, -2, 49],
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
  [8.74, -2.5, 2.57, 59.18, 3.7, 3.86, 34, -3, 54],
  [9.1, -2.14, 3.1, 54.8, 5.44, 5.85, 35, -4, 53],
  [9.34, -1.75, 4.11, 51.4, 6.8, 7.28, 32.2, -1, 53],
  [9.65, -2.2, 5.58, 46.5, 3.42, 6.34, 25.6, 1, 60],
  [9.98, -2.6, 8.2, 42, -0.43, 5.46, 20.6, 2, 64],
  [10.39, -2.43, 15.17, 37.34, -1.55, 3.34, 17.5, 0, 60],
  [10.85, -2.8, 21.71, 33.6, -2.37, -1.25, 22.9, -8, 52],
  [11.29, -4.2, 21, 30.7, -3.18, -2.2, 18.5, -7, 47],
  [11.7, -5.3, 13.74, 25.4, -4.37, -1.38, 10, -1, 48],
  [12.03, -5.7, 7.78, 21.9, -4.32, 0.28, 3.4, 2, 46],
  [12.3, -5.33, 4.1, 19.5, -3.5, 1.3, 0.5, 1, 41],
  [12.8, -5.76, 2.5, 16.9, -2.84, 2.38, 0, -1, 37],
  [13.5, -5.42, 2.4, 15.8, -2.09, 4.32, 0, -2, 44],
  [14.5, -3.5, 3.2, 16, -1.03, 6.35, 0, 1, 51],
  [15.4, -0.96, 4.2, 16.5, 0.09, 7.04, 0, 2, 51],
  [16.3, 2.04, 5, 16, 0.74, 7.65, 0, 0, 48],
  [16.95, 4.41, 5.6, 14.8, 1.54, 7.94, 0, -2, 45],
  [17.55, 6.1, 2.32, 16.5, 2.13, 7.01, 0, -2, 49],
  [18.23, 8.3, 3.38, 14.7, 2.74, 6.88, 0, 0, 47],
  [18.92, 8.1, 5.11, 13.3, 3.13, 6.02, 0, 3, 45],
  [19.69, 4.4, 6.42, 16.6, 4.25, 3.82, 0, 1, 45],
  [20.23, 0.48, 6.88, 19.9, 4.82, 2.27, 0, 0, 41],
  [21.15, -0.88, 7.16, 20.45, 5.46, 2.24, 0, -1, 44],
  [21.75, -1.95, 7.49, 19.4, 5.43, 3.61, 0, -2, 50],
  [22.67, -1.33, 6.52, 15.6, 4.96, 2.46, 0.7, -4, 59],
  [23.24, 0.1, 4.42, 11.8, 4.37, 0.72, 0.4, -6, 63],
  [23.8, 2.25, 0.524, 6.86, 4.34, -1.956, -3.1, -5, 65],
  [24.37, 3.68, -4.59, 3.73, 6.26, -3.54, -4.6, -8, 67],
  [25.2, 4.74, -8.14, 2.13, 8.28, -2.32, -8.4, -7, 62],
  [26.34, 5.79, -9.92, 1.25, 11.02, -1.69, -9.9, -3, 54],
  [27.32, 6.94, -9.48, 0.68, 12.32, -0.16, -9.6, 2, 53],
  [28.3, 7.67, -8.29, 0.1, 11.7, 4.42, -8.5, 4, 55],
  [30, 8.22, -5.43, -1.2, 10.11, 8, -5.3, 5, 56],
]);

export function worldTime(seconds: number) {
  return timeline.evaluate(seconds)[0]!;
}

export function waveTime(t: number) {
  return swell.evaluate(t)[0]!;
}

export function guide(t: number, target: Vector3) {
  return target.fromArray(spark.evaluate(t));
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
  const path = flight.evaluate(t);
  const eye = camera.position.fromArray(path);
  target.fromArray(path, 3);
  const breach = smooth(11.68, 14.35, t) * smooth(23.43, 21.65, t);
  const swim = smooth(23.90, 25.18, t) * smooth(29.18, 27.21, t);
  const dive = smooth(21.77, 23.8, t) * smooth(25.14, 24.22, t);
  const drift = smooth(24, 25.31, t) * smooth(28.21, 27.02, t);
  let bank = path[6]!;
  let fov = path[7]! + portrait * (21 + 13 * breach + 19.4 * swim + 10 * dive);
  eye.addScaledVector(delta.subVectors(eye, target), portrait * (0.28 * breach + 0.224 * swim));

  // Follow the moving head joint, keeping the rate of magnification smooth.
  const close = smooth(14.43, 17.20, t) * smooth(19.18, 17.38, t);
  if (close > 0) {
    center.set(3.799, 0.276, 1.29004).applyMatrix4(head);
    const u = 0.5 + 0.67 * Math.tanh((t - 17.25) * 3.04);
    offset.set(-0.11 + 0.37 * u, 0.073 - 0.132 * u, 1.39 - 0.38 * u);
    const near = offset.length();
    offset.transformDirection(head);
    focus.set(-0.042 + 0.075 * u, -0.008 + 0.006 * u, 0);
    const span = focus.length();
    focus.transformDirection(head).multiplyScalar(span / near);
    const wide = eye.distanceTo(center);
    const distance = wide * (near / wide) ** close;
    eye.sub(center).normalize().lerp(offset, close).setLength(distance).add(center);
    target.sub(center).divideScalar(wide).lerp(focus, close).multiplyScalar(distance).add(center);
    bank = MathUtils.lerp(bank, -6 + 4 * u, close);
    fov = MathUtils.lerp(fov, 27.5 - 6 * u + 6 * portrait, close);
  }
  const apex = smooth(17.6, 18.97, t) * smooth(21.90, 19.10, t);
  eye.addScaledVector(delta.subVectors(eye, target), portrait * 0.231 * apex);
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
