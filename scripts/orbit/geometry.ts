import * as THREE from 'three';
import { guide, sprayTime } from './flight.ts';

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

export const wavePeriods = new THREE.Vector2(38.4, 4.8);

export function windSpectrum() {
  const random = randomSequence();
  const size = 256;
  const data = new Float32Array(size * size * 2 * 4);
  for (let band = 0; band < 2; band++) {
    const step = 2 * Math.PI / wavePeriods.getComponent(band);
    for (let z = 0; z < size; z++) {
      for (let x = 0; x < size; x++) {
        const kx = step * (x < size / 2 ? x : x - size);
        const kz = step * (z < size / 2 ? z : z - size);
        const k = Math.hypot(kx, kz);
        if (!k || k >= step * size / 2) continue;
        const along = (0.38 * kx + 0.925 * kz) / k;
        const spread = (0.12 + 0.88 * along ** 2) * (along > 0 ? 1 : 0.16);
        // Split the Phillips spectrum smoothly so the two patches share no excess energy.
        const split = Math.exp(-((k / 11) ** 4));
        const power = band ? 0.0019 * (1 - split) : 0.0029 * split * Math.exp(-((0.61 / k) ** 2));
        const amplitude = step * Math.sqrt(-2 * Math.log(1 - random()) * power * spread) / (k * k);
        const phase = 2 * Math.PI * random();
        const i = ((band * size + z) * size + x) * 4;
        data[i] = amplitude * Math.cos(phase);
        data[i + 1] = amplitude * Math.sin(phase);
        data[i + 2] = Math.sqrt(9.81 * k + 0.000074 * k ** 3);
        data[i + 3] = 1 / k;
      }
    }
  }
  const spectrum = new THREE.DataTexture(data, size, size * 2, THREE.RGBAFormat, THREE.FloatType);
  spectrum.needsUpdate = true;
  return spectrum;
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

export function runoff(whale: THREE.SkinnedMesh, pose: (time: number) => void) {
  const random = randomSequence();
  const frames = 96;
  const position = whale.geometry.getAttribute('position');
  const normal = whale.geometry.getAttribute('normal');
  const tracks = Array.from({ length: 1536 }, () => {
    const vertex = Math.floor(random() * position.count);
    const tip = new THREE.Vector3().fromBufferAttribute(normal, vertex)
      .add(new THREE.Vector3().fromBufferAttribute(position, vertex));
    return { vertex, tip, last: new THREE.Vector3(), spread: random(), previous: -1 };
  });
  const origins = new Float32Array(frames * tracks.length * 4);
  const speeds = new Float32Array(origins.length);
  const segments: number[] = [];
  const point = new THREE.Vector3();
  const velocity = new THREE.Vector3();
  const outward = new THREE.Vector3();
  let prior = 0;
  let count = 0;
  // Sample the moving skin once so each drop can detach, even on a seek or replay.
  for (let frame = 0; frame <= frames; frame++) {
    const phase = frame / frames;
    const t = 12.58 + 2.18 * phase + 4.54 * phase ** 4;
    const time = sprayTime(t);
    pose(t);
    for (const track of tracks) {
      whale.getVertexPosition(track.vertex, point).applyMatrix4(whale.matrixWorld);
      // Start in the trough. The water's depth buffer hides drops until they clear the moving surface.
      if (frame && point.y > -1.25) {
        velocity.subVectors(point, track.last).divideScalar(time - prior).clampLength(0, 14);
        const fraction = random();
        track.last.lerp(point, fraction).toArray(origins, count);
        origins[count + 3] = THREE.MathUtils.lerp(prior, time, fraction);
        whale.applyBoneTransform(track.vertex, outward.copy(track.tip)).applyMatrix4(whale.matrixWorld);
        outward.sub(point).normalize();
        velocity.addScaledVector(outward, (0.06 + 0.14 * track.spread) * velocity.length()).toArray(speeds, count);
        speeds[count + 3] = track.spread;
        if (track.previous >= 0 && track.spread > 0.58 && t < 15.9) segments.push(track.previous, count / 4);
        track.previous = count / 4;
        count += 4;
      } else track.previous = -1;
      track.last.copy(point);
    }
    prior = time;
  }
  const drops = new THREE.BufferGeometry();
  drops.setAttribute('position', new THREE.BufferAttribute(origins.subarray(0, count), 4));
  drops.setAttribute('launch', new THREE.BufferAttribute(speeds.subarray(0, count), 4));
  const filaments = new THREE.BufferGeometry();
  filaments.setAttribute('position', drops.getAttribute('position'));
  filaments.setAttribute('launch', drops.getAttribute('launch'));
  filaments.setIndex(segments);
  return { drops, filaments };
}
