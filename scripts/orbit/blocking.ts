import { Matrix4, OrthographicCamera, PerspectiveCamera, Vector3, type Group } from 'three';
import { clamp, ease, mix } from './camera.ts';

const { PI, sin, cos } = Math;

// Side of the frame occupied by the sculpture. Zero leaves the full width for type.
const marks = [
  [1, 0, -1, 1],
  [0, -1, 1, -1],
  [1, 0, -1],
  [-1, 1, 0, -1],
  [0, 1, -1],
  [-1, 0, 1, 0],
  [0, 1, 0, 1],
  [0, -1, 1],
];

export function blocking(scene: number, beat: number, aspect: number) {
  const side = marks[scene]![beat] ?? 0;
  const narrow = aspect < 0.86;
  if (scene === 2 && beat === 1) {
    return { x: 0.04, y: -0.298, r: Math.min(0.124, aspect * 0.21), textX: 0, textY: 0.079, size: 0.94 };
  }
  if (narrow) {
    if (scene === 6 && side) {
      const wide = ease(0.45, 0.78, aspect);
      return {
        x: 0.12, y: -0.219 - 0.047 * wide, r: Math.min(0.174, 0.348 * aspect),
        textX: 0, textY: 0.104 + 0.051 * wide, size: 1 - 0.146 * wide,
      };
    }
    return {
      x: 0, y: 0.23, r: side ? Math.min(scene === 3 ? 0.15 : 0.163, 0.33 * aspect) : 0,
      textX: 0, textY: side ? -0.131 : 0, size: 1,
    };
  }
  if (scene === 7 && beat === 2) {
    return { x: 0, y: 0.193, r: 0.231, textX: 0, textY: -0.18, size: 0.78 };
  }
  if (scene === 6 && !side) {
    return { x: 0, y: 0, r: 0, textX: 0.028, textY: 0.064, size: 0.92 };
  }
  const height = scene === 2 ? -0.053 : 0.021;
  const r = Math.min(0.31, aspect * (scene === 4 ? 0.133 : 0.169)) * (scene === 0 ? 0.86 : 1);
  return {
    x: side * (scene === 6 ? 0.272 : 0.296), y: scene === 6 ? -0.152 : height,
    r: side ? r : 0, textX: side * -0.154, textY: scene === 6 ? 0.057 : 0,
    size: side ? mix(0.7, 0.83, ease(1.83, 2.6, aspect)) : 1,
  };
}

export function dolly() {
  const camera = new PerspectiveCamera(41, 1, 0.03, 30);
  camera.position.z = 4;
  const light = new OrthographicCamera(-1, 1, 1, -1, 0.1, 12);
  const sun = new Vector3();
  const view = new Matrix4();
  const shade = new Matrix4();

  return (rig: Group, scene: number, clock: number, aspect: number) => {
    const join = Math.round(clock / 4);
    const offset = clock - join * 4;
    const a = blocking(scene, join - 1, aspect);
    const b = blocking(scene, join, aspect);
    const jump = scene === 2 && (join === 1 || join === 2);
    const step = jump ? ease(-0.81, 0.04, offset) : ease(-0.93, 0.93, offset);
    const fly = 4 * step * (1 - step);
    const t = scene === 5 ? mix(Math.floor(clock * 12) / 12, clock, fly) : clock;
    const turn = join + step - 1;
    const narrow = aspect < 0.86;
    let x = mix(a.x, b.x, step);
    let y = mix(a.y, b.y, step);
    let r = mix(a.r, b.r, step);
    const dive = [0.36, 0.36, 0.16, 0.36, 0.36, 0.36, 0.08, 0.36][scene]!;
    const crossing = join === 0 || join === marks[scene]!.length;
    r += fly * dive * Math.min(1, aspect) * (crossing ? 0.34 : 1);
    if (crossing) r *= 1 - 0.86 * fly;
    r *= ease(0.012, 0.048, r);
    if (r < 0.002) return;
    r *= 0.97 + 0.065 * sin(1.37 * t + scene);
    x += 0.021 * sin(1.12 * t) * (1 - fly);
    y += 0.022 * cos(1.38 * t + scene);
    if (scene === 2) {
      y = mix(a.y, b.y, step) + fly * 0.19;
      if (jump) x = mix(a.x, b.x, ease(-0.68, -0.04, offset));
      if (!narrow) x *= 0.92;
    }
    if (scene === 6) {
      x = mix(a.x, b.x, step) + 0.028 * sin(t * 0.72);
      y = mix(a.y, b.y, step) + 0.0058 * cos(t * 2.71);
    }
    if (scene === 6 && !narrow) {
      x += 0.013 * sin(1.24 * t);
      r *= 0.84;
      y -= 0.024;
    }
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const span = 8 / camera.projectionMatrix.elements[5];
    const scale = span * r;
    rig.position.set(span * x * aspect, span * y, 0);
    rig.scale.setScalar(scale);
    rig.lookAt(camera.position);
    if (scene === 0) {
      rig.rotateZ(-t * 0.34);
      for (const [i, node] of rig.children.entries()) {
        node.rotation.set(i * 0.74 + t * (i % 2 ? 0.82 : -0.53), t * (1 + i * 0.22), 0.5 * t + i * 0.66);
      }
    } else if (scene === 1) {
      rig.rotateZ(0.52 * sin(0.81 * t) + PI * turn);
      rig.rotateX(0.18 * cos(t) + 1.16 * fly);
      rig.rotateY(1.73 * t);
    } else if (scene === 2) {
      rig.rotateX(0.155 + 0.115 * cos(t * 0.72) - 0.52 * fly);
      rig.rotateY(0.38 * sin(t * 1.08) + PI * ease(1, 2, turn));
      rig.rotateZ(0.053 * cos(t * 1.3) - 0.26 * fly);
    } else if (scene === 3) {
      rig.rotateZ(0.26 * sin(1.1 * t));
      for (const [i, coin] of rig.children.entries()) {
        const phase = t * 0.65 + i * PI;
        const orbit = i === 0 ? 0 : 0.8;
        coin.position.set(orbit * sin(phase), orbit * cos(phase), orbit * sin(phase + 0.83));
        coin.rotation.set(0.47 * sin(t * 1.7 + i), t * i * 0.93 + 0.6 * sin(t * 1.4) + turn * PI, i + t * 0.2);
      }
    } else if (scene === 4) {
      rig.rotateZ(0.53 * sin(t * 0.85) - 0.63 * fly);
      rig.rotateX(0.368 * sin(t * 0.41) + 0.21);
      rig.rotateY(-0.56 * cos(t * 0.64) + PI * 2 * turn);
    } else if (scene === 5) {
      rig.rotateY(0.48 * cos(t * 1.4) + 2 * PI * turn);
      rig.rotateX(0.54 + 0.25 * sin(t * 0.83));
      rig.rotateZ(0.32 * t);
    } else if (scene === 6) {
      rig.rotateX(0.12 + 0.083 * cos(t * 1.83));
      rig.rotateY(0.46 * sin(t * 0.88) + 0.64 * fly);
      rig.rotateZ(0.105 * sin(t * 2.17));
    } else {
      rig.rotateX(0.13 + 0.13 * cos(t * 0.84) + 0.36 * fly);
      rig.rotateY(0.61 * sin(t * 1.13) + PI * turn);
      rig.rotateZ(0.12 * sin(t * 1.4));
    }
    rig.updateMatrixWorld();
    sun.set(-0.68 + 0.41 * sin(t * 0.58), 0.68, 0.69).normalize();
    light.position.copy(rig.position).addScaledVector(sun, 4 * scale);
    light.lookAt(rig.position);
    light.zoom = 0.67 / scale;
    light.near = 1.98 * scale;
    light.far = 6.02 * scale;
    light.updateProjectionMatrix();
    light.updateMatrixWorld();
    shade.multiplyMatrices(light.projectionMatrix, light.matrixWorldInverse);
    const foot = new Vector3(0, scene === 2 ? -0.924 : -0.574, 0);
    foot.applyMatrix4(rig.matrixWorld).project(camera);
    const contact = [foot.x * 0.5, foot.y * 0.5, r, (1 - fly) * ease(0, 0.08, r)];
    return { view, shade, sun, contact, opacity: clamp(r * 28) };
  };
}
