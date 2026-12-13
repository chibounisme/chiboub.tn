import * as THREE from 'three';

export const islands = ['Basalt', 'Spire', 'Reef', 'Island', 'Stack'];
export const sun = new THREE.Vector3(0.224, 0.115, -1).normalize();
export const refracted = new THREE.Vector3(sun.x / 1.333, 0, sun.z / 1.333);
refracted.y = Math.sqrt(1 - refracted.lengthSq());
export const grid = { width: 64, height: 16, depth: 84, pitch: 2, centerZ: 20 };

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

export function droplets(count: number) {
  const random = randomSequence();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(Float32Array.from({ length: count * 3 }, random), 3));
  geometry.setAttribute('seed', new THREE.BufferAttribute(Float32Array.from({ length: count * 3 }, random), 3));
  return geometry;
}

export function whaleParticles(whale: THREE.SkinnedMesh, pose: (time: number) => void) {
  const plume = droplets(64 * 96);
  const particles = droplets(20000);
  const origin = new THREE.Vector3();
  const { bones } = whale.skeleton;
  for (const [points, perFrame] of [[plume, 96], [particles, 24]] as const) {
    const sources = new THREE.BufferAttribute(new Float32Array(points.getAttribute('position').count * 4), 4);
    const air = points === plume;
    // Unassigned underwater particles drift freely. The rest detach from the fin or fluke.
    for (let i = 0; i < 64; i++) {
      const time = air ? 2 + 0.48 * (i / 63) ** 1.4 : 29.6 + 0.136 * i;
      pose(time);
      if (!air) {
        if (i < 36) origin.set(1.12, -1.94, 4.02).applyMatrix4(bones[13]!.matrixWorld);
        else origin.set(-6.79, 0.02, 1.48).applyMatrix4(bones[9]!.matrixWorld);
      }
      for (let j = 0; j < perFrame; j++) {
        if (air) origin.set(3.9, 1.018, j % 2 ? -0.095 : 0.095).applyMatrix4(bones[1]!.matrixWorld);
        sources.setXYZW(i * perFrame + j, origin.x, origin.y, origin.z, time);
      }
    }
    points.setAttribute('source', sources);
  }
  return { plume, particles };
}

export function runoff(whale: THREE.SkinnedMesh, pose: (time: number) => void) {
  const random = randomSequence();
  const triangles = whale.geometry.index!;
  const vertices = whale.geometry.getAttribute('position');
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const area = new Float64Array(triangles.count / 3);
  let total = 0;
  for (let i = 0; i < area.length; i++) {
    a.fromBufferAttribute(vertices, triangles.getX(3 * i));
    b.fromBufferAttribute(vertices, triangles.getX(3 * i + 1)).sub(a);
    c.fromBufferAttribute(vertices, triangles.getX(3 * i + 2)).sub(a);
    area[i] = total += b.cross(c).length();
  }

  // Stratify by area so dense facial topology doesn't starve the tail of water.
  const density = 1536;
  let face = 0;
  const tracks = Array.from({ length: density }, (_, i) => {
    const sample = (i + random()) * total / density;
    while (area[face]! <= sample) face++;
    const r = Math.sqrt(random());
    const u = r * random();
    return {
      i: triangles.getX(3 * face), j: triangles.getX(3 * face + 1), k: triangles.getX(3 * face + 2),
      u, v: r - u, last: new THREE.Vector3(), spread: random(), previous: -1,
    };
  });

  const takes = [[1, 9, 112], [25.16, 27.96, 112]] as const;
  const origins = new Float32Array(takes.reduce((n, [, , frames]) => n + frames, 0) * density * 4);
  const speeds = new Float32Array(origins.length);
  const segments: number[] = [];
  const point = new THREE.Vector3();
  const velocity = new THREE.Vector3();
  let count = 0;
  for (const [start, end, frames] of takes) {
    const step = (end - start) / frames;
    for (let frame = 0; frame <= frames; frame++) {
      const time = start + frame * step;
      pose(time);
      for (const track of tracks) {
        whale.getVertexPosition(track.i, a).applyMatrix4(whale.matrixWorld);
        whale.getVertexPosition(track.j, b).applyMatrix4(whale.matrixWorld).sub(a);
        whale.getVertexPosition(track.k, c).applyMatrix4(whale.matrixWorld).sub(a);
        point.copy(a).addScaledVector(b, track.u).addScaledVector(c, track.v);
        if (frame && point.y > -0.75) {
          velocity.subVectors(point, track.last).divideScalar(step).clampLength(0, 14);
          const fraction = random();
          track.last.lerp(point, fraction).toArray(origins, count);
          origins[count + 3] = time - step * (1 - fraction);
          velocity.addScaledVector(b.cross(c).normalize(), (0.06 + 0.14 * track.spread) * velocity.length()).toArray(speeds, count);
          speeds[count + 3] = track.spread;
          if (track.previous >= 0 && track.spread > 0.58) segments.push(track.previous, count / 4);
          track.previous = count / 4;
          count += 4;
        } else track.previous = -1;
        track.last.copy(point);
      }
    }
  }
  const drops = new THREE.BufferGeometry();
  drops.setAttribute('position', new THREE.BufferAttribute(origins.slice(0, count), 4));
  drops.setAttribute('launch', new THREE.BufferAttribute(speeds.slice(0, count), 4));
  const filaments = new THREE.BufferGeometry();
  filaments.setAttribute('position', drops.getAttribute('position'));
  filaments.setAttribute('launch', drops.getAttribute('launch'));
  filaments.setIndex(segments);
  return { drops, filaments };
}
