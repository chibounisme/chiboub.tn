import assert from 'node:assert/strict';
import { test } from 'vitest';
import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import { aim } from '../scripts/orbit/flight.ts';
import { FPS, LENGTH, resolution, shotAt, shutterOpen, worldTime } from '../scripts/orbit/motion.ts';

const sizes = [
  [320, 960], [320, 568], [390, 664], [390, 844], [430, 932], [844, 390], [812, 305],
  [768, 1024], [900, 1000], [960, 960], [1024, 768], [1366, 768], [1920, 1080], [3440, 1440], [5120, 1440],
] as const;

function close(actual: number, expected: number, tolerance = 1e-9) {
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} expected near ${expected}`);
}

function project(camera: PerspectiveCamera, x: number, y: number, z: number) {
  const p = new Vector3(x, y, z).project(camera);
  assert.ok(Math.abs(p.z) < 1);
  return { x: (1 + p.x) / 2, y: (1 - p.y) / 2 };
}

test('the edit skips 13 seconds of the dive and holds a constant rate through the breach', () => {
  assert.equal(FPS, 30);
  assert.equal(LENGTH, 43);
  for (const [shot, start, end, story, rate] of [
    [0, 0, 9, 0, 1], [1, 9, 12, 22, 1], [2, 12, 24, 25, 0.4], [3, 24, 43, 29.8, 1],
  ] as const) {
    for (let frame = start * FPS; frame < end * FPS; frame++) {
      const seconds = frame / FPS;
      assert.equal(shotAt(seconds), shot);
      close(worldTime(seconds), story + (seconds - start) * rate);
      const open = shutterOpen(seconds);
      assert.equal(shotAt(open), shot);
      close(worldTime(seconds) - worldTime(open), seconds === start ? 0 : rate / 60);
    }
    assert.equal(shutterOpen(start + 1 / 120), start);
  }
  assert.equal(worldTime(13), 25.4);
  assert.equal(worldTime(-1), 0);
  assert.equal(shotAt(LENGTH), 3);
  assert.equal(worldTime(LENGTH), 48.8);
  assert.equal(worldTime(LENGTH + 1), worldTime(LENGTH));
  assert.equal(shutterOpen(LENGTH + 1), shutterOpen(LENGTH));
});

test('only the opening drift and the eased portrait pan move the camera', () => {
  const camera = new PerspectiveCamera();
  for (const aspect of [16 / 9, 1, 3 / 4, 390 / 844, 1 / 3]) {
    for (const reduced of [false, true]) {
      for (const [start, end, position] of [
        [0, 9, [-42.04, 2, 90.5]], [9, 12, [-13, 19, 23]],
        [12, 24, [-1.2, 4.1, 40]], [24, 43, [13.6431, -7.151, -4.9452]],
      ] as const) {
        aim(camera, start, aspect, reduced);
        const eye = new Vector3(...position);
        assert.ok(camera.position.equals(eye));
        assert.equal(camera.aspect, aspect);
        const projection = camera.projectionMatrix.clone();
        const previous = camera.quaternion.clone();
        const follow = start === 12 && !reduced && aspect < 1;
        let yaw = -camera.rotation.y;
        for (let frame = start * 60 + 1; frame < end * 60; frame++) {
          const seconds = frame / 60;
          aim(camera, seconds, aspect, reduced);
          if (start === 0 && !reduced) eye.set(-42.04 - 0.25 * seconds, 2, 90.5 - 0.31 * seconds);
          assert.ok(camera.position.equals(eye));
          assert.ok(camera.projectionMatrix.equals(projection));
          close(camera.matrixWorld.elements[1], 0);
          if (follow && seconds > 16 && seconds <= 20) {
            const speed = MathUtils.radToDeg(-camera.rotation.y - yaw) * 60;
            assert.ok(speed > 0 && speed < 1.54);
          } else assert.ok(camera.quaternion.equals(previous));
          previous.copy(camera.quaternion);
          yaw = -camera.rotation.y;
        }
        if (follow && aspect <= 390 / 844) close(MathUtils.radToDeg(yaw), 7.3);
      }
    }
  }
});

test('the waterfall stays in frame, the blow clears the glare and the fluke crosses it', () => {
  const camera = new PerspectiveCamera();
  for (const [width, height, pixels] of [[1920, 1080, 187], [390, 844, 77]] as const) {
    aim(camera, 0, width / height, false);
    const waterfall = project(camera, -41.98, 6.64, 32.75);
    assert.ok(waterfall.x > 0.01 && waterfall.x < 0.25);
    aim(camera, 73 / FPS, width / height, false);
    const blow = project(camera, -31.37, 0.514, 27.353);
    aim(camera, 8, width / height, false);
    const { x, y, z } = camera.position;
    const sun = project(camera, x + 0.224, y + 0.115, z - 1);
    assert.ok(blow.x > 0.45 && blow.x < sun.x - 0.06);
    const tail = project(camera, -29.956, 0.971, 24.954);
    close(tail.x, sun.x, 0.003);
    assert.ok(sun.y < 0.35 && tail.y > 0.51 && tail.y < 0.55);
    const left = project(camera, -31.958, 1.214, 24.286);
    const right = project(camera, -27.976, 1.421, 25.089);
    close((right.x - left.x) * width, pixels, 1);
  }
});

test('the visible fins lead the eye to where the jaw breaks the surface', () => {
  const camera = new PerspectiveCamera();
  for (const [width, height] of sizes) {
    for (const reduced of [false, true]) {
      aim(camera, 12 - 1 / FPS, width / height, reduced);
      // Refracted surface intersections at frames 310, 345 and 359.
      const early = project(camera, -10.876, 0, 8.124);
      assert.ok(early.x > 0.1 && early.y < 0.92);
      assert.ok(project(camera, -11.132, 0, 4.649).x > 0.06);
      assert.ok(project(camera, -9.358, 0, 10.598).y < 0.9);
      const far = project(camera, -9.257, 0, 2.867);
      const near = project(camera, -7.328, 0, 9.215);
      assert.ok(far.x < near.x && near.y > far.y);
      aim(camera, 393 / FPS, width / height, reduced);
      const patch = project(camera, -2, 0, 0);
      close((far.x + near.x) / 2, patch.x, 0.055);
      close((far.y + near.y) / 2, patch.y, 0.06);
    }
  }
});

test('the rolling silhouette clears the frame and the sun stays beside it', () => {
  const camera = new PerspectiveCamera();
  for (const [width, height] of sizes) {
    for (const reduced of [false, true]) {
      // Skinned extremes of the jaw and flukes, allowing for troughs below mean water.
      for (const [frame, x, y, z] of [
        [474.5, -6.512, -0.794, -1.199], [478.5, 3.595, 8.307, -0.195],
        [505.5, -5.913, 1.133, 1.874], [561, 10.423, -0.781, -1.18],
      ] as const) {
        aim(camera, frame / FPS, width / height, reduced);
        const point = project(camera, x, y, z);
        assert.ok(point.x > 0.06 && point.x < 0.94 && point.y > 0.1 && point.y < 0.84);
        const sun = project(camera, -1.2 + 0.224, 4.1 + 0.115, 39);
        assert.ok(sun.x > 0.58 && sun.x < 0.89 && sun.y < 0.43);
      }
    }
  }
});

test('the near eye crosses the refracted sunlight and reduced motion gives the pass more room', () => {
  const camera = new PerspectiveCamera();
  for (const [width, height] of sizes) {
    let travel = Infinity;
    for (const reduced of [false, true]) {
      aim(camera, LENGTH, width / height, reduced);
      const light = new Vector3(0.224, 0.115, -1).normalize().divideScalar(1.333).setY(0);
      light.y = Math.sqrt(1 - light.lengthSq());
      const sun = project(camera, ...light.add(camera.position).toArray());
      assert.ok(sun.x > 0.38 && sun.x <= 0.501);
      close(sun.y, 0.5, 0.005);
      // The jaw at frame 725 and trailing fluke at 1162 must both clear the crop.
      const jaw = project(camera, 9.41, -5.576, -7.262);
      const fluke = project(camera, 29.87, -5.191, -16.19);
      assert.ok(jaw.x < 0 || jaw.y < 0);
      assert.ok(fluke.x > 1 || fluke.y > 1);
      const entry = project(camera, 13.158, -4.094, -8.099);
      const pass = project(camera, 14.837, -3.932, -8.523);
      assert.ok(entry.x > 0.1 && entry.x < sun.x && entry.y > 0.4 && entry.y < 0.5);
      assert.ok(pass.x > sun.x && pass.x < 0.61 && pass.y > 0.5 && pass.y < 0.55);
      assert.ok(pass.x - entry.x < travel);
      travel = pass.x - entry.x;
    }
  }
});

test('the scene keeps native density and supersampling within the 8K buffer budget', () => {
  assert.deepEqual(resolution(960, 540, 1, 2, 16384), [1920, 1080]);
  assert.deepEqual(resolution(960, 540, 1, 1, 16384), [960, 540]);
  assert.deepEqual(resolution(390, 844, 3, 1, 16384), [1170, 2532]);
  assert.deepEqual(resolution(3840, 2160, 2, 1, 16384), [7680, 4320]);
  assert.deepEqual(resolution(5120, 2880, 2, 1, 16384), [7680, 4320]);
  const [w, h] = resolution(5121, 2879, 1.5, 1, 16384);
  assert.ok(w * h <= 7680 * 4320);
  assert.deepEqual(resolution(1, 5000, 1, 2, 2048), [1, 2048]);
});

test('the buffer respects hardware dimensions without stretching the scene', () => {
  for (const [width, height] of sizes) {
    for (const dpr of [1, 2, 3]) {
      for (const maxDimension of [2048, 4096, 8192, 16384]) {
        const [w, h] = resolution(width, height, dpr, 2, maxDimension);
        assert.ok(w * h <= 7680 * 4320 && Math.max(w, h) <= maxDimension);
        assert.ok(Math.abs(w * height - h * width) < Math.max(width, height));
      }
    }
  }
});
