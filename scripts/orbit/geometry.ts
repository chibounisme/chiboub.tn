import * as THREE from 'three';
import { guide } from './flight.ts';

export const islands = ['Basalt', 'Spire', 'Reef', 'Island', 'Stack'];
export const landmarks = ['Arch', 'Palace', 'Citadel', 'Beacon'] as const;
export const sun = new THREE.Vector3(0.224, 0.115, -1).normalize();
export const grid = { width: 64, height: 32, depth: 176, pitch: 2, centerZ: 128 };

export function placement(row: number[]) {
  const transform = new THREE.Object3D();
  transform.position.fromArray(row);
  transform.scale.fromArray(row, 3);
  transform.rotation.set(row[7]! * Math.PI / 180, row[6]! * Math.PI / 180, row[8]! * Math.PI / 180, 'YXZ');
  transform.updateMatrix();
  return transform.matrix;
}

function randomSequence() {
  let seed = 5162;
  return () => {
    seed = Math.imul(seed, 1664525) + 1013904223 >>> 0;
    return seed / 4294967296;
  };
}

export function windSpectrum() {
  const random = randomSequence();
  return Array.from({ length: 64 }, (_, i) => {
    const cycles = 7 * 14 ** ((i + random()) / 64);
    const angle = 0.38 + (random() + random() - 1) * 2.25;
    const x = Math.round(cycles * Math.sin(angle));
    const z = Math.round(cycles * Math.cos(angle));
    return new THREE.Vector4(x, z, 2 * Math.PI * random(), 0.024 / cycles ** 0.12);
  });
}

export function noiseTextures() {
  const random = randomSequence();
  const bytes = Uint8Array.from({ length: 256 * 256 * 4 }, () => 256 * random());
  const grain = new THREE.Data3DTexture(bytes.slice(0, 32 ** 3 * 4), 32, 32, 32);
  grain.wrapS = grain.wrapT = grain.wrapR = THREE.RepeatWrapping;
  grain.minFilter = grain.magFilter = THREE.LinearFilter;
  grain.needsUpdate = true;
  for (let i = 0; i < bytes.length; i += 4) {
    const x = i / 4 % 256;
    const y = Math.floor(i / 1024);
    for (const channel of [0, 1]) {
      let value = 0;
      for (const step of [1, 2, 4, 8]) {
        const u = x / step;
        const v = y / step;
        const cell = (dx: number, dy: number) =>
          bytes[4 * (((Math.floor(v) + dy) % (256 / step)) * 256 + (Math.floor(u) + dx) % (256 / step)) + channel]!;
        const a = THREE.MathUtils.lerp(cell(0, 0), cell(1, 0), u % 1);
        const b = THREE.MathUtils.lerp(cell(0, 1), cell(1, 1), u % 1);
        value += THREE.MathUtils.lerp(a, b, v % 1) * Math.sqrt(step);
      }
      bytes[i + 2 + channel] = value / (3 + 3 * Math.SQRT2);
    }
  }
  const noise = new THREE.DataTexture(bytes, 256, 256);
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
  noise.minFilter = THREE.LinearMipmapLinearFilter;
  noise.magFilter = THREE.LinearFilter;
  noise.generateMipmaps = noise.needsUpdate = true;
  return { grain, noise };
}

export function seaGrid(steps: number) {
  const grid = new THREE.PlaneGeometry(2, 2, steps, steps);
  const vertices = grid.getAttribute('position');
  const expand = (x: number) => 15 * x + 87 * x ** 3 + 245 * x ** 9 + 1980 * x ** 29;
  for (let i = 0; i < vertices.count; i++) {
    vertices.setXYZ(i, expand(vertices.getX(i)), 0, expand(-vertices.getY(i)));
  }
  return grid;
}

export function instances(source: THREE.BufferGeometry, rows: number[][], a: string, b: string) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex(source.index);
  for (const [name, attr] of Object.entries(source.attributes)) geometry.setAttribute(name, attr);
  const size = rows[0]!.length / 2;
  geometry.setAttribute(a, new THREE.InstancedBufferAttribute(new Float32Array(rows.flatMap((row) => row.slice(0, size))), size));
  geometry.setAttribute(b, new THREE.InstancedBufferAttribute(new Float32Array(rows.flatMap((row) => row.slice(size))), size));
  geometry.instanceCount = rows.length;
  return geometry;
}

export function jellyfish(swarm: number[][]) {
  const points = [];
  const indices = [];
  for (let k = 28; k >= 0; k--) {
    const strands = k > 24 ? 10 : 2;
    const cols = k === 0 ? 97 : strands;
    const rows = k === 0 ? 31 : 41;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = points.length / 3;
        points.push(x / (cols - 1), y / (rows - 1), k);
        if (x && y) indices.push(i - cols - 1, i - 1, i - cols, i - cols, i - 1, i);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setIndex(indices);
  return instances(geometry, swarm, 'body', 'drift');
}

export function school() {
  const random = randomSequence();
  return Array.from({ length: 94 }, () => [
    4.92 * (random() - 0.5), 1.48 * (random() - 0.5), 1.24 * (random() - 0.5),
    0.9 + random() * 0.42, random() * Math.PI * 2, 0, 0, 0,
  ]);
}

export function flock() {
  const random = randomSequence();
  return [
    [2.2, 11.82, 211, -7.85, 1.65, -4.65, 1],
    [6.5, 18.1, 94.3, -7.45, 1.78, -6.31, 4.8],
    [-0.1, 37.4, 66.4, 8.92, -3.21, -3.5, 6.56],
  ].flatMap(([x, y, z, ...flight]) => Array.from({ length: 4 }, (_, i) => [
    x! + (i ? random() * 9 - 5 : 0), y! + (i ? random() * 4 : 0), z! - i * 1.48,
    0.87 + random() * 0.26, ...flight,
  ]));
}

export function trail(count: number) {
  const point = new THREE.Vector3();
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    guide(0.48 + 4.83 * i / count, point).toArray(positions, i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  return geo;
}

export function droplets(count: number) {
  const random = randomSequence();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(Float32Array.from({ length: count * 3 }, random), 3));
  geometry.setAttribute('seed', new THREE.BufferAttribute(Float32Array.from({ length: count * 3 }, random), 3));
  return geometry;
}
