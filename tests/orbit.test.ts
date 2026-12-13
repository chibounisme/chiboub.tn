import assert from 'node:assert/strict';
import { test } from 'vitest';
import { Matrix4, PerspectiveCamera, Vector2, Vector3 } from 'three';
import { aim, breachOffset, sprayTime, waveTime, worldTime } from '../scripts/orbit/flight.ts';
import { eclipseAmount, LENGTH, orbitTime, resolution } from '../scripts/orbit/motion.ts';

const sizes = [
  [320, 568], [390, 664], [390, 844], [430, 932], [844, 390], [812, 305],
  [768, 1024], [1024, 768], [1366, 768], [1920, 1080], [3440, 1440],
] as const;

test('the flight advances continuously through the score cues', () => {
  let previous = -1;
  for (let frame = 0; frame <= LENGTH * 60; frame++) {
    const seconds = frame / 60;
    const current = worldTime(seconds);
    assert.ok(current > previous);
    if (frame) {
      assert.ok(current - previous < 1.1 / 60);
      const elapsed = sprayTime(current) - sprayTime(previous);
      assert.ok(elapsed > 0 && elapsed < 1 / 60);
      assert.ok(Math.abs(waveTime(seconds) - waveTime(seconds - 1 / 60) - 0.225 / 60) < 1e-10);
    }
    previous = current;
  }
  for (const [second, cue] of [
    [0, 0], [18, 5.88], [22.5, 8.2], [28.5, 10.85], [33.35, 12.6], [39, 17.27],
    [42.05, 18.92], [44.74, 21.15], [51.6, 23.8], [LENGTH, 30],
  ] as const) {
    assert.ok(Math.abs(worldTime(second) - cue) < 0.00001);
  }
});

test('the airborne whale follows gravity in the same time frame as the spray', () => {
  const root = new Vector3(0.82, 7.7, -0.5);
  const offset = new Vector3();
  const apex = sprayTime(worldTime(39));
  for (let t = 13.9; t < 20.4; t += 0.01) {
    breachOffset(t, root, offset);
    const time = sprayTime(t) - apex;
    assert.ok(Math.abs(root.x + offset.x - (1.12 + 4.25 * time)) < 1e-6);
    assert.ok(Math.abs(root.y + offset.y - (4.72 - 9.81 * time * time / 2)) < 1e-6);
  }
  for (const t of [0, 12, 23, 30]) {
    breachOffset(t, root, offset);
    assert.equal(offset.length(), 0);
  }
});

test('arrival and departure share the eclipse and its direction of travel', () => {
  assert.equal(orbitTime(0), orbitTime(LENGTH));
  assert.equal(eclipseAmount(orbitTime(0)), 1);
  for (const step of [1 / 120, 1 / 24, 1]) {
    assert.ok(Math.abs(orbitTime(LENGTH - step) + orbitTime(step)) < 1e-12);
    assert.equal(eclipseAmount(orbitTime(LENGTH - step)), 1);
    assert.equal(eclipseAmount(orbitTime(step)), 1);
  }
  let last = 1;
  for (let frame = 1; frame <= LENGTH * 60; frame++) {
    const seconds = frame / 60;
    const amount = eclipseAmount(orbitTime(seconds));
    if (seconds >= 5.1 && seconds <= LENGTH - 5.3) assert.equal(amount, 0);
    assert.ok(seconds < LENGTH / 2 ? amount <= last : amount >= last);
    assert.ok(Math.abs(amount - last) < 0.011);
    last = amount;
  }
});

test('the scene renders at native density or higher on phones and large screens', () => {
  assert.deepEqual(resolution(960, 540, 1, 2, 16384), [1920, 1080]);
  assert.deepEqual(resolution(960, 540, 1, 1, 16384), [960, 540]);
  assert.deepEqual(resolution(390, 844, 3, 1, 16384), [1170, 2532]);
  assert.deepEqual(resolution(3840, 2160, 2, 1, 16384), [7680, 4320]);
  assert.deepEqual(resolution(1, 5000, 1, 2, 2048), [1, 2048]);
});

test('the buffer respects the hardware dimensions without stretching the scene', () => {
  for (const [width, height] of sizes) {
    for (const dpr of [1, 2, 3]) {
      for (const maxDimension of [2048, 4096, 8192, 16384]) {
        const [w, h] = resolution(width, height, dpr, 2, maxDimension);
        assert.equal(Math.max(w, h), Math.min(maxDimension, Math.max(width, height) * Math.max(2, dpr)));
        assert.ok(Math.abs(w * height - h * width) < Math.max(width, height));
      }
    }
  }
});

test('reframing keeps the arch, ring, eye and breach in view across orientations', () => {
  const head = new Matrix4().makeTranslation(3, 6, 0);
  const camera = new PerspectiveCamera();
  for (const [width, height] of sizes) {
    for (const look of [new Vector2(), new Vector2(1, -1), new Vector2(-1, 1)]) {
      for (const [seconds, focus] of [
        [7.65, new Vector3(0, 7, 180)],
        [16.6, new Vector3(17, 26.8, 82)],
        [39, new Vector3(3.799, 0.276, 1.29).applyMatrix4(head)],
        [42.05, new Vector3(3, 4, 0)],
      ] as const) {
        aim(camera, worldTime(seconds), width / height, head, look);
        const center = focus.project(camera);
        assert.equal(camera.aspect, width / height);
        assert.ok(Math.abs(center.x) < 0.6 && Math.abs(center.y) < 0.6 && Math.abs(center.z) < 1);
      }
    }
  }
});
