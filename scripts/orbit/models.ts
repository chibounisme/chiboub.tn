import {
  BoxGeometry, CatmullRomCurve3, Color, CylinderGeometry, Euler, ExtrudeGeometry,
  Group, IcosahedronGeometry, LatheGeometry, Matrix4, Shape, SphereGeometry, TorusGeometry,
  TubeGeometry, Vector2, Vector3, type BufferGeometry,
} from 'three';
import { type Vec } from './camera.ts';

const PI = Math.PI;
const gold = 0xf6b852;
const ink = 0x111629;
const pearl = 0xfff1ce;
const blue = 0x227cff;
const cyan = 0x32f7ff;
const rose = 0xfa487b;
const silver = 0xc3d6e3;

export function sculpture(scene: number) {
  const rig = new Group();
  const groups: { node: Group; vertices: Float32Array }[] = [];
  function layer(draw: () => void) {
    const node = new Group();
    rig.add(node);
    draw();
    groups.push({ node, vertices: new Float32Array(data) });
    data.length = 0;
  }

  const data: number[] = [];
  const color = new Color();
  const pose = new Matrix4();
  function add(shape: BufferGeometry, tint: number, at: Vec, turn: Vec = [0, 0, 0], finish = 0) {
    pose.makeRotationFromEuler(new Euler(...turn)).setPosition(...at);
    shape.applyMatrix4(pose);
    const positions = shape.getAttribute('position');
    const normals = shape.getAttribute('normal');
    const index = shape.getIndex();
    color.setHex(tint);
    const size = index ? index.count : positions.count;
    for (let i = 0; i < size; i++) {
      const j = index ? index.getX(i) : i;
      data.push(positions.getX(j), positions.getY(j), positions.getZ(j),
        normals.getX(j), normals.getY(j), normals.getZ(j), color.r, color.g, color.b, finish);
    }
    shape.dispose();
  }
  const ring = (r: number, w: number) => new TorusGeometry(r, w, 10, 80);
  const sphere = (r: number) => new SphereGeometry(r, 20, 14);
  const disc = (r: number, h: number) => new CylinderGeometry(r, r, h, 64);
  const tube = (points: Vec[], radius: number) => new TubeGeometry(
    new CatmullRomCurve3(points.map((p) => new Vector3(...p))), Math.max(8, points.length * 2), radius, 6,
  );
  const lathe = (path: number[][]) => new LatheGeometry(path.map(([x, y]) => new Vector2(x, y)), 60);
  const relief = (path: Shape, depth: number, bevel: number) =>
    new ExtrudeGeometry(path, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3 });

  if (scene === 0) {
    layer(() => {
      add(new IcosahedronGeometry(0.33, 0), 0x5ceeff, [0, 0, 0], undefined, 3);
      add(new IcosahedronGeometry(0.265, 1), 0x38ccff, [0, 0, 0], undefined, 2);
    });
    for (let i = 0; i < 3; i++) {
      const radius = 0.52 + i * 0.19;
      layer(() => {
        add(ring(radius, 0.043), i === 1 ? gold : silver, [0, 0, 0]);
        add(ring(radius + 0.058, 0.007), i === 1 ? rose : cyan, [0, 0, 0], undefined, 2);
        for (let j = 0; j < 36; j++) {
          const a = PI * j / 18;
          const x = Math.cos(a);
          const y = Math.sin(a);
          add(new BoxGeometry(0.052, 0.014, 0.016), ink, [x * radius, y * radius, 0.037], [0, 0, a]);
          if (j % 12 === 0) {
            add(sphere(0.076), ink, [x * radius, y * radius, 0]);
            add(sphere(0.035), i === 1 ? rose : cyan, [x * radius, y * radius, 0.06], undefined, 2);
          }
        }
      });
    }
  } else if (scene === 1) {
    layer(() => {
      const helix = (t: number, r: number, sign: number): Vec => [
        sign * r * Math.cos(t * 9.3), 1.96 * (t - 0.5), sign * r * Math.sin(t * 9.3),
      ];
      for (const s of [-1, 1]) {
        const tint = s > 0 ? 0xff5b14 : 0x1398ff;
        for (const r of [0.36, 0.41]) {
          const points = Array.from({ length: 72 }, (_, j) => helix(j / 71, r, s));
          add(tube(points, r === 0.36 ? 0.034 : 0.011), tint, [0, 0, 0], undefined, 2);
        }
        for (let j = 0; j < 23; j++) {
          const t = j / 22;
          const axis: Vec = [0, -9.3 * t, 0];
          add(new BoxGeometry(0.27, 0.048, 0.055), silver, helix(t, 0.166, s), axis);
          add(new BoxGeometry(0.16, 0.059, 0.13), ink, helix(t, 0.32, s), axis);
          add(new BoxGeometry(0.077, 0.063, 0.138), tint, helix(t, 0.35, s), axis, 2);
        }
      }
    });
  } else if (scene === 2) {
    layer(() => {
      add(lathe([[0, -0.94], [0.48, -0.94], [0.55, -0.9], [0.54, -0.81], [0.48, -0.77],
        [0.47, -0.71], [0.5, -0.69], [0.46, -0.62], [0.37, -0.57], [0.33, -0.49],
        [0.31, -0.36], [0.34, -0.32], [0.37, -0.29], [0.34, -0.23], [0, -0.23]]), ink, [0, 0.01, 0]);
      for (const [r, y] of [[0.54, -0.82], [0.48, -0.71], [0.365, -0.29]] as const) {
        add(ring(r, 0.019), gold, [0, y, 0], [PI / 2, 0, 0]);
      }
      const head = new Shape();
      head.moveTo(-0.29, -0.21);
      head.bezierCurveTo(-0.25, 0.035, 0.17, 0.08, -0.04, 0.385);
      head.lineTo(-0.3, 0.226);
      head.lineTo(-0.48, 0.11);
      head.lineTo(-0.583, 0.19);
      head.lineTo(-0.604, 0.28);
      head.lineTo(-0.329, 0.637);
      head.lineTo(-0.276, 0.888);
      head.lineTo(-0.137, 0.757);
      head.lineTo(-0.055, 0.89);
      head.lineTo(0.018, 0.773);
      head.bezierCurveTo(0.357, 0.724, 0.478, 0.265, 0.316, -0.22);
      head.closePath();
      add(relief(head, 0.206, 0.051), pearl, [0, 0, -0.103], undefined, 1);
      for (let i = 0; i < 9; i++) {
        const a = 1.31 - i * 0.171;
        add(new BoxGeometry(0.164, 0.078, 0.143), i % 2 === 0 ? ink : gold,
          [0.433 * Math.cos(a), 0.8 * Math.sin(a) + 0.052, 0], [0, 0, a - 0.32]);
      }
      for (const side of [-1, 1]) {
        const z = side * 0.154;
        add(sphere(0.049), ink, [-0.234, 0.56, z]);
        add(sphere(0.022), gold, [-0.241, 0.573, z + side * 0.038]);
        add(sphere(0.029), ink, [-0.533, 0.231, z]);
        add(tube([[-0.31, 0.63, z], [-0.164, 0.42, z], [0.011, 0.261, z], [0.051, 0.022, z], [-0.164, -0.207, z]], 0.014), gold, [0, 0, 0]);
      }
    });
  } else if (scene === 3) {
    for (let k = 0; k < 3; k++) {
      layer(() => {
        const r = k === 0 ? 0.61 : 0.38;
        add(disc(r, 0.089), gold, [0, 0, 0], [PI / 2, 0, 0]);
        add(disc(r * 0.93, 0.107), k === 0 ? 0xe87853 : 0x969bdc, [0, 0, 0], [PI / 2, 0, 0]);
        for (let i = 0; i < 64; i++) {
          const angle = PI * i / 32;
          add(new BoxGeometry(0.019, 0.012, 0.081), gold,
            [Math.cos(angle) * r, Math.sin(angle) * r, 0], [0, 0, angle]);
        }
        for (const sign of [-1, 1]) {
          const z = sign * 0.055;
          add(ring(r * 0.81, 0.012), gold, [0, 0, z]);
          const face = sign < 0 ? PI : 0;
          add(new TorusGeometry(r * 0.47, r * 0.07, 8, 32, 4.89), gold, [0.022, 0, z], [0, face, 0.697]);
          for (const y of [-0.085, 0.085]) {
            add(new BoxGeometry(r * 0.85, 0.045, 0.052), gold, [-r * 0.21 * sign, y * r, z]);
          }
        }
      });
    }
  } else if (scene === 4) {
    layer(() => {
      add(new BoxGeometry(0.46, 0.5, 0.56), gold, [0, 0, 0]);
      add(new BoxGeometry(0.41, 0.41, 0.6), silver, [0, 0, 0]);
      add(disc(0.18, 0.23), ink, [0, 0, 0.35], [PI / 2, 0, 0]);
      add(disc(0.135, 0.045), 0x1362c0, [0, 0, 0.463], [PI / 2, 0, 0], 3);
      add(new CylinderGeometry(0.12, 0.046, 0.21), silver, [0, 0.335, 0]);
      add(lathe([[0, 0], [0.082, 0.009], [0.15, 0.031], [0.229, 0.081], [0.25, 0.104], [0.25, 0.13], [0.18, 0.08], [0, 0.02]]), pearl, [0, 0.398, 0], [0.46, 0, -0.36], 1);
      add(new CylinderGeometry(0.012, 0.012, 0.36), silver, [0.059, 0.54, 0.09], [0.46, 0, -0.36]);
      for (const s of [-1, 1]) {
        add(new BoxGeometry(0.4, 0.036, 0.045), silver, [s * 0.34, 0, 0]);
        add(new BoxGeometry(0.79, 0.46, 0.044), silver, [s * 0.8, 0, 0]);
        for (let i = 0; i < 6; i++) {
          for (let j = 0; j < 4; j++) {
            const tile: Vec = [s * (0.48 + i * 0.128), (j - 1.5) * 0.108, 0.025];
            add(new BoxGeometry(0.119, 0.098, 0.014), 0x132d82 + j * 0x060600, tile, undefined, 3);
            add(new BoxGeometry(0.002, 0.097, 0.021), gold, tile);
          }
        }
        add(new CylinderGeometry(0.005, 0.007, 0.41), silver, [s * 0.172, -0.413, 0.113]);
        add(sphere(0.027), cyan, [s * 0.172, -0.624, 0.113], undefined, 2);
      }
    });
  } else if (scene === 5) {
    layer(() => {
      add(new BoxGeometry(1.27, 1.27, 0.164), ink, [0, 0, 0]);
      add(new BoxGeometry(1.18, 1.18, 0.184), 0x121c5d, [0, 0, 0]);
      add(new BoxGeometry(0.82, 0.82, 0.21), gold, [0, 0, 0]);
      add(new BoxGeometry(0.77, 0.77, 0.224), 0x210d5a, [0, 0, 0], undefined, 3);
      for (let i = 0; i < 4; i++) {
        const a = i * PI / 2;
        for (let j = -9; j <= 9; j++) {
          const pos = (x: number, y: number, z: number): Vec =>
            [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z];
          const axis: Vec = [0, 0, a];
          add(new BoxGeometry(0.24, 0.032, 0.09), gold, pos(0.73, j * 0.057, 0), axis);
          add(new BoxGeometry(0.2, 0.01, 0.014), j % 3 ? silver : cyan, pos(0.5, j * 0.057, 0.093), axis, 2);
        }
      }
      for (let i = 0; i < 5; i++) {
        for (let j = 0; j < 5; j++) {
          add(new BoxGeometry(0.117, 0.117, 0.016), (i + j) % 3 === 0 ? 0xf653ed : blue,
            [(i - 2) * 0.139, (j - 2) * 0.139, 0.114], undefined, 3);
        }
      }
    });
  } else if (scene === 6) {
    layer(() => {
      const hull = new Shape();
      hull.moveTo(-0.87, -0.36);
      hull.quadraticCurveTo(0, -0.52, 0.86, -0.34);
      hull.lineTo(0.65, -0.57);
      hull.quadraticCurveTo(-0.41, -0.77, -0.87, -0.36);
      add(relief(hull, 0.24, 0.032), 0x006fc6, [0, 0, -0.12]);
      add(tube([[-0.87, -0.36, 0], [0, -0.43, 0], [0.86, -0.35, 0]], 0.025), pearl, [0, 0.01, 0.108]);
      add(new CylinderGeometry(0.014, 0.022, 1.33), gold, [0.08, 0.234, 0]);
      for (const s of [-1, 1]) {
        const sail = new Shape();
        sail.moveTo(0, s === 1 ? 0.72 : 0.86);
        sail.quadraticCurveTo(0.26 * s, 0.11, 0.69 * s, -0.262);
        sail.quadraticCurveTo(0.24 * s, -0.376, 0.02 * s, -0.31);
        sail.closePath();
        const fabric = relief(sail, 0.009, 0.004);
        const p = fabric.getAttribute('position');
        for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + 0.18 * Math.sin(p.getX(i) * 4.36));
        fabric.computeVertexNormals();
        add(fabric, s === 1 ? 0xfffff0 : pearl, [s * 0.035, 0, 0], undefined, 1);
      }
      const red = 0xe21938;
      add(new BoxGeometry(0.219, 0.146, 0.009), red, [0.19, 0.83, 0], undefined, 1);
      add(disc(0.0365, 0.012), 0xffffff, [0.19, 0.83, 0], [PI / 2, 0, 0], 1);
      add(disc(0.0274, 0.014), red, [0.19, 0.83, 0], [PI / 2, 0, 0], 1);
      add(disc(0.0218, 0.016), 0xffffff, [0.1973, 0.83, 0], [PI / 2, 0, 0], 1);
      const star = new Shape();
      for (let j = 0; j < 10; j++) {
        const r = j % 2 ? 0.0062 : 0.0163;
        star[j ? 'lineTo' : 'moveTo'](-r * Math.cos(j * PI / 5), r * Math.sin(j * PI / 5));
      }
      star.closePath();
      add(relief(star, 0.018, 0.00015), red, [0.1973, 0.83, -0.009], undefined, 1);
    });
  } else {
    layer(() => {
      add(lathe([[0, -0.77], [0.38, -0.77], [0.42, -0.715], [0.39, -0.67], [0.25, -0.62],
        [0.2, -0.51], [0.08, -0.42], [0.067, -0.18], [0.13, -0.12], [0.21, -0.09],
        [0.378, 0.08], [0.47, 0.34], [0.484, 0.62], [0.49, 0.68], [0.435, 0.68],
        [0.42, 0.34], [0.31, 0.09], [0, -0.05]]), gold, [0, 0, 0]);
      add(disc(0.395, 0.14), ink, [0, -0.747, 0]);
      for (const [r, y] of [[0.478, 0.56], [0.486, 0.667], [0.36, -0.674], [0.426, -0.71]] as const) {
        add(ring(r, 0.016), gold, [0, y, 0], [PI / 2, 0, 0]);
      }
      for (const s of [-1, 1]) {
        add(tube([[s * 0.456, 0.55, 0], [s * 0.704, 0.626, 0], [s * 0.76, 0.442, 0],
          [s * 0.638, 0.157, 0], [s * 0.327, 0.08, 0]], 0.041), gold, [0, 0, 0]);
      }
    });
  }
  return { rig, groups };
}
