import assert from 'node:assert/strict';
import { test } from 'vitest';
import { MathUtils, Matrix4, PerspectiveCamera, Vector2, Vector3 } from 'three';
import { aim, breachOffset, guide, sprayTime, waveTime, worldTime } from '../scripts/orbit/flight.ts';
import { eclipseAmount, FPS, LENGTH, orbitTime, resolution } from '../scripts/orbit/motion.ts';

const sizes = [
  [320, 568], [390, 664], [390, 844], [430, 932], [844, 390], [812, 305],
  [768, 1024], [1024, 768], [1366, 768], [1920, 1080], [3440, 1440],
] as const;

test('the 30-second flight advances continuously through the score cues', () => {
  assert.equal(LENGTH, 30);
  let previous = -1;
  for (let frame = 0; frame <= LENGTH * 60; frame++) {
    const seconds = frame / 60;
    const current = worldTime(seconds);
    assert.ok(current > previous);
    if (frame) {
      assert.ok(current - previous < 1.5 / 60);
      const elapsed = sprayTime(current) - sprayTime(previous);
      assert.ok(elapsed > 0 && elapsed < 1.4 / 60);
      assert.ok(Math.abs(waveTime(seconds) - waveTime(seconds - 1 / 60) - 0.475 / 60) < 1e-10);
    }
    previous = current;
  }
  for (const [second, cue] of [
    [0, 0], [7.85, 5.88], [9.9, 8.2], [11, 9.34], [12.7, 10.85], [14.6, 12.6], [18, 17.27],
    [19.6, 18.92], [20.85, 20.23], [21.6, 21.15], [23.72, 23.8], [LENGTH, 30],
  ] as const) {
    assert.ok(Math.abs(worldTime(second) - cue) < 0.00001);
  }
  assert.equal(waveTime(11), 15.31875);
});

test('the camera turns and changes focal length gradually between frames and shutter samples', () => {
  const camera = new PerspectiveCamera();
  const head = new Matrix4().makeTranslation(1, 5, 0);
  const look = new Vector2();
  for (const aspect of [16 / 9, 390 / 844]) {
    aim(camera, 0, aspect, head, look);
    const last = camera.quaternion.clone();
    const rate = 2 * FPS;
    for (let frame = 1; frame <= LENGTH * rate; frame++) {
      const fov = camera.fov;
      aim(camera, worldTime(frame / rate), aspect, head, look);
      assert.ok(MathUtils.radToDeg(last.angleTo(camera.quaternion)) * rate < 45);
      assert.ok(Math.abs(camera.fov - fov) * rate < 30);
      last.copy(camera.quaternion);
    }
  }
});

test('the opening accelerates from rest and reaches the arch on cue', () => {
  const camera = new PerspectiveCamera();
  const head = new Matrix4();
  const look = new Vector2();
  aim(camera, 0, 16 / 9, head, look);
  const start = camera.position.clone();
  const previous = start.clone();
  let speed = 0;
  for (let frame = 1; frame <= 4 * 60; frame++) {
    aim(camera, worldTime(frame / 60), 16 / 9, head, look);
    const next = camera.position.distanceTo(previous) * 60;
    assert.ok(Math.abs(next - speed) < 0.32);
    if (frame === 60) assert.ok(camera.position.distanceTo(start) < 1);
    if (frame === 120) assert.ok(camera.position.distanceTo(start) < 10);
    previous.copy(camera.position);
    speed = next;
  }
  aim(camera, worldTime(4.12), 16 / 9, head, look);
  assert.ok(Math.abs(camera.position.z - 180) < 0.5);
});

test('the floating light rises from the water and glides to the dial', () => {
  const camera = new PerspectiveCamera();
  const head = new Matrix4();
  const look = new Vector2();
  const light = new Vector3();
  assert.ok(guide(worldTime(2), light).y < 1);
  for (const aspect of [16 / 9, 390 / 844]) {
    let previous: Vector2 | undefined;
    for (let frame = 2 * 60; frame <= 7.35 * 60; frame++) {
      const t = worldTime(frame / 60);
      aim(camera, t, aspect, head, look);
      guide(t, light).project(camera);
      const point = new Vector2(light.x * aspect, light.y).multiplyScalar(0.5 / Math.min(1, aspect));
      if (previous) assert.ok(point.distanceTo(previous) < 0.8 / 60);
      assert.ok(Math.abs(light.x) < 1 && Math.abs(light.y) < 1 && light.z < 1);
      previous = point;
    }
  }
});

test('steering changes the view without moving the waterline cue', () => {
  const camera = new PerspectiveCamera();
  const head = new Matrix4();
  for (const aspect of [16 / 9, 390 / 844]) {
    const t = worldTime(23.72);
    aim(camera, t, aspect, head, new Vector2());
    const position = camera.position.clone();
    const direction = camera.quaternion.clone();
    aim(camera, t, aspect, head, new Vector2(1, -1));
    assert.ok(camera.position.equals(position));
    assert.ok(camera.quaternion.angleTo(direction) > 0);
  }
});

test('the airborne whale follows gravity in the same time frame as the spray', () => {
  const root = new Vector3(0.82, 7.7, -0.5);
  const offset = new Vector3();
  const apex = sprayTime(worldTime(18));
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

test('the closing eclipse eases to a stop', () => {
  let previousSpeed = 0;
  for (let frame = 1; frame <= 2 * 60; frame++) {
    const seconds = LENGTH - frame / 60;
    const crossing = orbitTime(seconds);
    const speed = (orbitTime(seconds + 1 / 60) - crossing) * 60;
    assert.ok(speed > 0 && Math.abs(speed - previousSpeed) < 0.06);
    previousSpeed = speed;
  }
  assert.equal(orbitTime(LENGTH), 0);
});

test('only the final underwater shot dissolves into the eclipse', () => {
  let last = 0;
  for (let frame = 0; frame <= LENGTH * 60; frame++) {
    const seconds = frame / 60;
    const amount = eclipseAmount(orbitTime(seconds));
    if (seconds <= LENGTH - 2.92) assert.equal(amount, 0);
    if (seconds >= LENGTH - 1.16) assert.equal(amount, 1);
    assert.ok(amount >= last && amount - last < 0.016);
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
        [3.5, new Vector3(0, 7, 180)],
        [7.35, new Vector3(17, 26.8, 82)],
        [18, new Vector3(3.799, 0.276, 1.29).applyMatrix4(head)],
        [19.6, new Vector3(3, 4, 0)],
      ] as const) {
        aim(camera, worldTime(seconds), width / height, head, look);
        const center = focus.project(camera);
        assert.equal(camera.aspect, width / height);
        assert.ok(Math.abs(center.x) < 0.6 && Math.abs(center.y) < 0.6 && Math.abs(center.z) < 1);
      }
    }
  }
});
