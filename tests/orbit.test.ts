import assert from 'node:assert/strict';
import { test } from 'vitest';
import { Matrix4, PerspectiveCamera, Vector2, Vector3 } from 'three';
import { aim, worldTime } from '../scripts/orbit/flight.ts';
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
    if (frame) assert.ok(current - previous < 1 / 60);
    previous = current;
  }
  for (const [second, cue] of [[0, 0], [22.8, 10.85], [34.2, 17.27], [38.4, 18.92], [48, 23.8], [60, 30]] as const) {
    assert.ok(Math.abs(worldTime(second) - cue) < 0.00001);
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
    if (seconds >= 4.8 && seconds <= LENGTH - 4.8) assert.equal(amount, 0);
    assert.ok(seconds < LENGTH / 2 ? amount <= last : amount >= last);
    assert.ok(Math.abs(amount - last) < 0.011);
    last = amount;
  }
});

test('the buffer preserves viewport aspect at each resolution budget', () => {
  for (const [width, height] of sizes) {
    for (const dpr of [1, 2, 3]) {
      for (const budget of [320000, 850000, 1200000, 2073600, 3686400]) {
        const [w, h] = resolution(width, height, dpr, budget);
        assert.ok(w <= width * dpr && h <= height * dpr);
        assert.ok((w - 1) * (h - 1) < budget);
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
        [6, new Vector3(0, 7, 180)],
        [12, new Vector3(17, 26.8, 82)],
        [34.2, new Vector3(3.799, 0.276, 1.29).applyMatrix4(head)],
        [38.4, new Vector3(3, 6, 0)],
      ] as const) {
        aim(camera, worldTime(seconds), width / height, head, look);
        const center = focus.project(camera);
        assert.equal(camera.aspect, width / height);
        assert.ok(Math.abs(center.x) < 0.6 && Math.abs(center.y) < 0.6 && Math.abs(center.z) < 1);
      }
    }
  }
});
