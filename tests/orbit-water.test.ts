import assert from 'node:assert/strict';
import { test } from 'vitest';
import { Bone, BufferGeometry, Float32BufferAttribute, Skeleton, SkinnedMesh, Uint16BufferAttribute } from 'three';
import { runoff, wavePeriods, windSpectrum } from '../scripts/orbit/geometry.ts';
import { sprayTime } from '../scripts/orbit/flight.ts';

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

test('runoff detaches from the moving skin in world space on the slow-motion clock', () => {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([0, 0, 0], 3));
  geometry.setAttribute('normal', new Float32BufferAttribute([0, 0, 1], 3));
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute([0, 0, 0, 0], 4));
  geometry.setAttribute('skinWeight', new Float32BufferAttribute([1, 0, 0, 0], 4));
  const whale = new SkinnedMesh(geometry);
  const bone = new Bone();
  whale.add(bone);
  whale.bind(new Skeleton([bone]));
  const { drops, filaments } = runoff(whale, (t) => {
    const age = sprayTime(t) - 13;
    bone.position.set(3 * age, age, 0);
    whale.position.z = -4;
    whale.updateMatrixWorld();
  });
  const origin = drops.getAttribute('position');
  const indices = filaments.index;
  assert.ok(indices && indices.count > 0);
  for (let i = 0; i < indices.count; i += 64) {
    assert.ok(origin.getW(indices.getX(i)) < origin.getW(indices.getX(i + 1)));
  }
  const launch = drops.getAttribute('launch');
  assert.ok(origin.count > 0 && launch.count === origin.count);
  assert.ok(origin.getY(0) < -0.75 && origin.getY(origin.count - 1) > 0);
  for (let i = 0; i < origin.count; i += 211) {
    assert.ok(Math.abs(origin.getX(i) - 3 * (origin.getW(i) - 13)) < 0.00001);
    assert.ok(Math.abs(origin.getY(i) - (origin.getW(i) - 13)) < 0.00001);
    assert.equal(origin.getZ(i), -4);
    assert.equal(launch.getX(i), 3);
    assert.equal(launch.getY(i), 1);
    assert.ok(launch.getZ(i) > 0);
  }
});
