import { MathUtils, type PerspectiveCamera } from 'three';
import { ease, shotAt } from './motion.ts';

const wide = 16 / 9;
const tall = 390 / 844;
const breachYaw = MathUtils.radToDeg(Math.atan2(3.7, 40));

export function aim(camera: PerspectiveCamera, seconds: number, aspect: number, reduced: boolean) {
  const format = MathUtils.clamp(aspect, tall, wide);
  const portrait = MathUtils.inverseLerp(1 / wide, 1 / tall, 1 / format);
  const eye = camera.position;

  switch (shotAt(seconds)) {
    case 0: {
      const drift = reduced ? 0 : Math.max(0, seconds);
      eye.set(-42.04 - 0.25 * drift, 2, 90.5 - 0.31 * drift);
      camera.rotation.set(0, -MathUtils.degToRad(MathUtils.lerp(10.1, 8.9, portrait)), 0);
      camera.fov = MathUtils.lerp(20.5, 38, portrait);
      break;
    }
    case 1: {
      // As the frame widens the rock shoulder moves from the top edge to the right.
      const narrow = Math.log(Math.min(1, format)) / Math.log(tall);
      const landscape = ease(0.8, wide, aspect);
      eye.set(-13, 32, 24);
      camera.lookAt(10.2 - 5.9 * narrow - 1.6 * landscape, 0, 5.5 - 5.75 * narrow + landscape);
      camera.fov = 64 - 20 * landscape;
      break;
    }
    case 2: {
      eye.set(-1.2, 4.1, 40);
      const follow = reduced ? 0 : 4.1 * ease(1, tall, aspect) * ease(16, 20, seconds);
      const yaw = MathUtils.lerp(breachYaw, reduced ? 4.2 : 3.2, portrait) + follow;
      camera.rotation.set(0, -MathUtils.degToRad(yaw), 0);
      camera.fov = MathUtils.lerp(23, reduced ? 58 : 54, portrait);
      break;
    }
    case 3:
      eye.set(13.6431, -7.151, -4.9452);
      camera.lookAt(eye.x + 0.16296, eye.y + 0.6665, eye.z - 0.72748);
      // Keep a beat of clear water before the head enters on ultrawide screens.
      camera.fov = MathUtils.lerp(reduced ? 61 : 58, reduced ? 100 : 90, portrait) - 13 * ease(wide, 21 / 9, aspect);
      break;
  }

  if (aspect < tall) {
    const halfWidth = tall * Math.tan(MathUtils.degToRad(camera.fov / 2));
    camera.fov = 2 * MathUtils.radToDeg(Math.atan(halfWidth / aspect));
  }
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}
