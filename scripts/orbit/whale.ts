import * as THREE from 'three';

// Physical seconds, centre of mass (m), yaw, pitch, roll (degrees), articulation time.
const path = [
  [0, -35.05, -2.46, 33.65, 57, 8, 6, -9.83],
  [1, -34, -1.7, 31.96, 58, 7, 5, -9.32],
  [2, -32.99, -0.875, 30.23, 60, 5, 4, -8.93],
  [2.65, -32.37, -0.69, 29.11, 61, 2, 3, -8.78],
  [3.6, -31.53, -0.73, 27.55, 62, -2, 1, -8.65],
  [4.5, -30.81, -1.07, 26.15, 64, -7.5, -1, -8.48],
  [5.4, -30.18, -1.84, 24.82, 66, -14, -3, -8.33],
  [6.25, -29.62, -2.94, 23.62, 67, -24, -5, -8.13],
  [7.1, -29.1, -4.18, 22.44, 68, -38, -4, -7.85],
  [8, -28.62, -6.06, 21.31, 69, -52, -1, -7.41],
  [8.8, -28.12, -8.08, 20.07, 70, -60, 4, -6.82],
  [12, -26.476, -15.43, 16.066, 75, -67, 7, -4.38],
  [15.5, -25.35, -23.7, 11.49, 83, -61, -5, -0.75],
  [17.8, -24.82, -27.57, 7.97, 62, -36, -15, 2.04],
  [19.6, -22.99, -28.46, 5.05, 25, 5, -9, 4.52],
  [20.7, -20.31, -27.31, 4.24, 13, 32, -4, 5.93],
  [22, -16.37, -23.16, 3.18, 11.5, 49, 3, 7.64],
  [23.4, -12.89, -16.74, 2.39, 11.3, 53, 9, 9.5],
  [24.35, -9.72, -11.1, 1.695, 11.3, 52, 13, 10.93],
  [25, -7.04, -7.13, 1.18, 11.3, 52, 13, 12],
  [25.4, -5.064, -4.696, 0.767, 11.3, 52, 9, 12.65],
  [25.75, -3.4, -2.094, 0.448, 10.2, 54.2, 3, 13.37],
  [25.95, -2.46, -0.406, 0.302, 9, 57, -0.5, 13.86],
  [26.15, -1.535, 1.28, 0.204, 7.5, 58.5, -3, 14.31],
  [26.35, -0.615, 2.704, 0.129, 6, 56, -6.5, 14.87],
  [26.55, 0.305, 3.535, 0.069, 5, 50, -12, 15.63],
  [26.75, 1.225, 3.835, 0.009, 4, 42, -20, 17.33],
  [26.95, 2.145, 3.75, -0.051, 4, 30, -28, 18.71],
  [27.15, 3.065, 3.271, -0.111, 5, 17.5, -40, 19.45],
  [27.35, 3.958, 2.311, -0.187, 7, 5, -54, 20.05],
  [27.55, 4.642, 1.005, -0.295, 10, -5, -69, 20.57],
  [27.75, 5.09, -0.165, -0.439, 14, -13, -82, 21.02],
  [28, 5.42, -1.19, -0.6, 19, -18, -94, 21.24],
  [28.6, 5.94, -3.03, -1.04, 33, -21, -99, 21.56],
  [29.8, 6.6, -4.55, -2.1, 58, -13, -71, 22.17],
  [30.7, 7.24, -5, -4, 67, -3, -35, 22.98],
  [31.7, 8.13, -4.81, -6.3, 60, 6, 4, 23.89],
  [32.65, 9.45, -4.24, -7.63, 40, 9.2, 28, 24.74],
  [33.2, 10.4, -3.97, -8.16, 26, 8, 36, 25.21],
  [34.4, 12.57, -3.58, -9.11, 14, 8.7, 41, 26.43],
  [35.6, 15.06, -3.35, -10.14, 16, 10, 31.5, 27.77],
  [36.45, 17, -3.08, -11.05, 17, 11, 10.5, 28.71],
  [37.15, 18.66, -2.92, -11.8, 17, 12.5, -7, 28.9],
  [38.35, 21.53, -2.66, -13.43, 27, 10.5, -23, 29.51],
  [39.3, 24.09, -2.38, -14.86, 26, 8, -25, 30.02],
  [40.75, 27.83, -2.98, -16.96, 28, -7, -16, 30.8],
  [42.55, 31.86, -5.28, -18.99, 23, -16, -9, 31.94],
  [44.8, 36.92, -9.07, -20.95, 20, -24, -5, 33.58],
  [48.8, 45.8, -15.3, -24.22, 22, -26, 1, 37.02],
];

export function createWhalePose(scene: THREE.Group, clip: THREE.AnimationClip, whale: THREE.SkinnedMesh) {
  const { bones } = whale.skeleton;
  const trunk = bones[0]!;
  const rig = trunk.parent!;
  const restPosition = rig.position.clone();
  const restRotation = rig.rotation.clone();
  const mixer = new THREE.AnimationMixer(scene);
  const action = mixer.clipAction(clip).play();
  const inverse = new THREE.Quaternion();
  const rotation = new THREE.Quaternion();
  const point = new THREE.Vector3();

  const course = new THREE.CubicInterpolant(
    Float64Array.from(path, (key) => key[0]!),
    Float64Array.from(path.flatMap((key) => key.slice(1))), 7,
  );
  const stride = bones.length * 7;
  const joints = new Float32Array(stride);

  // All 17 bones are siblings. Remove the old flight from every joint.
  function sample(time: number) {
    action.time = time;
    mixer.update(0);
    inverse.copy(trunk.quaternion).normalize().invert();
    for (let i = 0; i < bones.length; i++) {
      const bone = bones[i]!;
      point.subVectors(bone.position, trunk.position).applyQuaternion(inverse).toArray(joints, 7 * i);
      rotation.multiplyQuaternions(inverse, bone.quaternion).normalize().toArray(joints, 7 * i + 3);
    }
    return joints;
  }

  // Repeat the first stroke on approach and the final pair on departure, overlapping the seams.
  const rate = 12;
  const period = 74 / rate;
  const endTime = path.at(-1)![0]!;
  const count = Math.ceil(endTime * rate) + 1;
  const times = Float64Array.from({ length: count }, (_, i) => Math.min(i / rate, endTime));
  const samples = new Float32Array(count * stride);
  for (let i = 0; i < times.length; i++) {
    let time = course.evaluate(times[i]!)[6]!;
    if (time < 9) time = 9 + THREE.MathUtils.euclideanModulo(time - 9, 2.5);
    if (time >= 30) time = 30 - period + (time - 30) % period;
    samples.set(sample(time), i * stride);
    if (time < 9.58 || time > 29.5) {
      const end = time > 29.5;
      const blend = end ? THREE.MathUtils.smoothstep(time, 29.5, 30) : 1 - THREE.MathUtils.smoothstep(time, 9, 9.58);
      sample(time + (end ? -period : 2.5));
      for (let j = 0; j < stride; j++) {
        const index = i * stride + j;
        samples[index] = THREE.MathUtils.lerp(samples[index]!, joints[j]!, blend);
      }
    }
  }
  // Soften the fin and fluke reversals where the old slow-motion keys are compressed.
  const smooth = samples.slice();
  for (let i = stride; i < samples.length - stride; i++) {
    smooth[i] = (samples[i - stride]! + 2 * samples[i]! + samples[i + stride]!) / 4;
  }
  const stroke = new THREE.CubicInterpolant(times, smooth, stride);

  function poseWhale(t: number) {
    const key = course.evaluate(t);
    const pose = stroke.evaluate(t);
    const rad = Math.PI / 180;
    rig.rotation.set(key[5]! * rad, key[3]! * rad, key[4]! * rad, 'YZX');
    rig.position.fromArray(key).sub(point.set(1.38, -0.04, 0).applyQuaternion(rig.quaternion));
    for (let i = 0; i < bones.length; i++) {
      const bone = bones[i]!;
      bone.position.fromArray(pose, 7 * i);
      bone.quaternion.fromArray(pose, 7 * i + 3).normalize();
    }
    scene.updateMatrixWorld();
    whale.skeleton.update();
  }

  poseWhale.dispose = () => {
    mixer.stopAllAction();
    mixer.uncacheRoot(scene);
    rig.position.copy(restPosition);
    rig.rotation.copy(restRotation);
    scene.updateMatrixWorld();
    whale.skeleton.update();
  };
  return poseWhale;
}
