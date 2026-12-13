import assert from 'node:assert/strict';
import { test } from 'vitest';
import { Bone, BufferGeometry, Float32BufferAttribute, Skeleton, SkinnedMesh, Uint16BufferAttribute } from 'three';
import { runoff, wavePeriods, whaleParticles, windSpectrum } from '../scripts/orbit/geometry.ts';

test('both wind bands replay with zero mean height and gravity-capillary dispersion', () => {
  const { data, width, height } = windSpectrum().image;
  assert.ok(data instanceof Float32Array);
  assert.deepEqual(data, windSpectrum().image.data);
  assert.equal(height, 2 * width);
  assert.ok(Number.isInteger(Math.log2(width) / 2));
  for (const band of [0, 1]) {
    const start = 4 * width * width * band;
    const step = 2 * Math.PI / wavePeriods.getComponent(band);
    assert.deepEqual([...data.slice(start, start + 4)], [0, 0, 0, 0]);
    let downwind = 0;
    let upwind = 0;
    for (let i = 0; i < width * width; i++) {
      const x = i % width;
      const z = Math.floor(i / width);
      const offset = start + 4 * i;
      const power: number = data[offset]! ** 2 + data[offset + 1]! ** 2;
      const kx = (x < width / 2 ? x : x - width) * step;
      const kz = (z < width / 2 ? z : z - width) * step;
      const k = Math.hypot(kx, kz);
      if (k >= width * step / 2) assert.equal(power, 0);
      if (power === 0) continue;
      assert.ok(Math.abs(data[offset + 2]! - Math.sqrt(9.81 * k + 0.000074 * k ** 3)) < 0.00001);
      assert.ok(Math.abs(data[offset + 3]! * k - 1) < 0.000001);
      if (kz > 0) downwind += power;
      if (kz < 0) upwind += power;
    }
    assert.ok(downwind > upwind && upwind > 0);
  }
});

test('the breath follows both blowholes and the bubble trail detaches from the fin then the fluke', () => {
  const whale = new SkinnedMesh();
  const bones = Array.from({ length: 17 }, () => new Bone());
  whale.bind(new Skeleton(bones));
  const { plume, particles } = whaleParticles(whale, (t) => {
    bones.forEach((bone, i) => bone.matrixWorld.makeTranslation(t, i, 0));
  });
  const air = plume.getAttribute('source');
  assert.equal(air.getW(0), 2);
  assert.ok(Math.abs(air.getW(air.count - 1) - 2.48) < 1e-5);
  assert.equal(air.getZ(0), -air.getZ(1));
  assert.ok(Math.abs(air.getX(air.count - 1) - 6.38) < 1e-5);
  const water = particles.getAttribute('source');
  assert.ok(Math.abs(water.getY(0) - 11.06) < 1e-5);
  assert.ok(Math.abs(water.getY(63 * 24) - 9.02) < 1e-5);
  assert.ok(water.getW(0) < water.getW(63 * 24));
  assert.equal(water.getW(64 * 24), 0);
});

test('runoff follows skinned surface area, motion and time without joining separate takes', () => {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([
    0, 0, 0, 0, 0, 1, 1, 0, 0,
    4, 0, 0, 4, 0, 2, 6, 0, 0,
  ], 3));
  geometry.setIndex([0, 1, 2, 3, 4, 5]);
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute(new Uint16Array(24), 4));
  geometry.setAttribute('skinWeight', new Float32BufferAttribute(Array(6).fill([1, 0, 0, 0]).flat(), 4));
  const whale = new SkinnedMesh(geometry);
  const bone = new Bone();
  whale.add(bone);
  whale.bind(new Skeleton([bone]));
  const { drops, filaments } = runoff(whale, (t) => {
    bone.position.set(1.5 * t, 0.25 * t, -0.25 * t);
    whale.position.y = -0.1;
    whale.updateMatrixWorld();
  });
  const origin = drops.getAttribute('position');
  const indices = filaments.index;
  assert.ok(indices && indices.count > 0);
  for (let i = 0; i < indices.count; i += 2) {
    const interval = origin.getW(indices.getX(i + 1)) - origin.getW(indices.getX(i));
    assert.ok(interval >= 0 && interval < 0.15);
  }
  const launch = drops.getAttribute('launch');
  assert.ok(origin.count > 0 && launch.count === origin.count);
  assert.ok(origin.getW(0) < 2 && origin.getW(origin.count - 1) > 27);
  let small = 0;
  for (let i = 0; i < origin.count; i += 11) {
    const t = origin.getW(i);
    const x = origin.getX(i) - 1.5 * t;
    const z = origin.getZ(i) + 0.25 * t;
    if (x < 2) small++;
    assert.ok(t < 9 || t >= 25);
    assert.ok(x >= -0.00001 && z >= -0.00001);
    assert.ok(x + z <= 1.00001 || (x >= 3.99999 && x + z <= 6.00001));
    assert.ok(Math.abs(origin.getY(i) - (0.25 * t - 0.1)) < 0.00001);
    assert.equal(launch.getX(i), 1.5);
    assert.ok(launch.getY(i) > 0.25);
    assert.equal(launch.getZ(i), -0.25);
  }
  assert.ok(Math.abs(small * 11 / origin.count - 0.2) < 0.005);
});
