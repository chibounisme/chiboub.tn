import assert from 'node:assert/strict';
import { test } from 'vitest';
import * as THREE from 'three';
import { Cadence, INTRO, OUTRO, FOV, LENGTH, SETTLE, MASK, GRAIN, inkTarget, pose, phase, cover, filmSource, fit, opacity, preferLite } from '../scripts/orbit/motion.ts';
import { placeLetters, inkSeeds, shutter } from '../scripts/orbit/world.ts';
import { solid } from '../scripts/orbit/type.ts';
import type { PageAnchor } from '../scripts/orbit/paper.ts';

const desktop = [1280, 720] as const;
const phone = [390, 844] as const;
const firstNative = Math.ceil(INTRO * 60);
const lastNative = Math.floor((LENGTH - OUTRO) * 60);
const settled = Math.ceil((LENGTH - SETTLE) * 60);

test('the two edges use the video clock and meet an unobstructed middle', () => {
  assert.equal(phase(0), 0);
  assert.equal(phase(INTRO), 1);
  assert.equal(phase(LENGTH - OUTRO), 1);
  assert.equal(phase(LENGTH), 0);
  for (let i = 0; i <= 120; i++) {
    const k = i / 120;
    assert.ok(Math.abs(phase(INTRO * k) - phase(LENGTH - SETTLE - (OUTRO - SETTLE) * k)) < 1e-12);
    const { video, canvas } = opacity(k);
    assert.ok(video === 1 || canvas === 1);
  }
  assert.equal(LENGTH, 60);
  for (let i = firstNative; i <= lastNative; i++) assert.equal(phase(i / 60), 1);
  assert.ok(phase((firstNative - 1) / 60) < 1 && phase((lastNative + 1) / 60) < 1);
  const anchor = { x: 235, y: 322, height: 9 };
  for (let i = settled; i < LENGTH * 60; i++) {
    const f = pose(phase(i / 60), ...phone, anchor);
    assert.equal(f.x, anchor.x);
    assert.equal(f.y, phone[1] - anchor.y);
  }
});

test('cadence ignores duplicates, tolerates a late frame and notices persistent misses', () => {
  for (const fps of [30, 60]) {
    const clock = new Cadence(fps);
    const unique = Array.from({ length: 121 }, (_, i) => clock.sample(i / 120));
    assert.equal(unique.filter(Boolean).length, fps + 1);
    assert.ok(!clock.slow);
    clock.sample(1 + 3 / fps);
    for (let i = 4; i < 10; i++) clock.sample(1 + i / fps);
    assert.ok(!clock.slow);
    for (let i = 11; i < 16; i += 2) clock.sample(1 + i / fps);
    assert.ok(clock.slow);
    const compositor = new Cadence(fps);
    for (let i = 1; i <= 4; i++) compositor.sample(i / fps, 2 * i);
    assert.ok(compositor.slow);
  }
});

test('millisecond-rounded clocks deliver every source frame without a false slowdown', () => {
  for (const fps of [30, 60]) {
    for (const hz of [fps, 120]) {
      const clock = new Cadence(fps);
      for (let i = 0; i <= hz * 3; i++) {
        const time = Math.round(i / hz * 1000) / 1000;
        assert.equal(clock.sample(time), i % (hz / fps) === 0);
        assert.ok(!clock.slow);
      }
    }
  }
});

test('fractional refresh rates keep a steady cadence through both page transitions', () => {
  for (const fps of [30, 60]) {
    for (const hz of [59.94, 90, 119.88, 144, 165, 180, 240]) {
      for (const start of [0, LENGTH - OUTRO - 0.13]) {
        const clock = new Cadence(fps);
        const interval = Math.round(hz) / fps;
        let last = 0;
        let draws = 0;
        for (let i = 0; i <= INTRO * hz; i++) {
          if (!clock.sample(Math.round((start + i / hz) * 500) / 500)) continue;
          if (draws) assert.ok(i - last >= Math.floor(interval) && i - last <= Math.ceil(interval), [fps, hz, i, last].join('/'));
          draws++;
          last = i;
          assert.equal(clock.slow, false);
        }
        assert.ok(Math.abs(draws - INTRO * fps) < 1, [fps, hz, draws].join('/'));
      }
    }
  }
});

test('native object-fit and texture coordinates cover both layouts', () => {
  assert.equal(filmSource(...desktop, false), '/scripts/orbit/media/wide.mp4');
  assert.equal(filmSource(...phone, false), '/scripts/orbit/media/tall.mp4');
  assert.equal(filmSource(...phone, true), '/scripts/orbit/media/lite-tall.mp4');
  assert.equal(filmSource(...desktop, true), '/scripts/orbit/media/lite.mp4');
  assert.equal(preferLite({ deviceMemory: 4 }, true), true);
  assert.equal(preferLite({ hardwareConcurrency: 2 }, true), true);
  assert.equal(preferLite({ connection: { saveData: true } }, false), true);
  assert.equal(preferLite({ connection: { downlink: 5 } }, false), true);
  assert.equal(preferLite({ connection: { downlink: 10 } }, true), false);
  assert.equal(preferLite({ deviceMemory: 8, hardwareConcurrency: 8 }, true), false);
  for (const viewport of [desktop, phone, [720, 720], [2560, 1080]] as const) {
    for (const media of [[1920, 1080], [1080, 1920], [1280, 720]] as const) {
      const [x, y] = cover(viewport[0], viewport[1], media[0], media[1]);
      const mode = fit(viewport[0], viewport[1], media[0], media[1]);
      assert.equal(mode === 'cover' ? Math.max(x, y) : Math.min(x, y), 1);
      assert.ok(Math.abs((x * media[0]) / (y * media[1]) - viewport[0] / viewport[1]) < 1e-8);
    }
  }
});

function printedO() {
  const width = 140;
  const height = 160;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const d = Math.hypot((i % width - 70) / 63, (Math.floor(i / width) - 80) / 74);
    data[i * 4 + 3] = d >= 0.63 && d <= 1 ? 255 : 0;
  }
  return solid({ width, height, data }, 0.85);
}

test('the camera follows a real stroke through the tilted letter to the film', () => {
  const mesh = new THREE.Mesh(printedO());
  const group = new THREE.Group();
  group.add(mesh);
  for (const [w, h] of [desktop, phone, [2240, 960]] as const) {
    const camera = new THREE.PerspectiveCamera(FOV, w / h, 0.0005, 2500);
    const g = { ch: 'o', x: 0.31 * w, y: 0.59 * h, height: 9, width: 7.65 };
    const anchor: PageAnchor = { ...inkTarget(g), letters: [g], style: document.body.style, index: 0 };
    let lastDistance = Infinity;
    let lastRadius = 0;
    for (let i = 0; i <= firstNative; i++) {
      const progress = phase(i / 60);
      const f = pose(progress, w, h, anchor);
      assert.ok(f.distance <= lastDistance + 1e-10 && f.radius >= lastRadius);
      lastDistance = f.distance;
      lastRadius = f.radius;
      placeLetters(group, anchor, f, w, h);
      group.updateMatrixWorld(true);
      const center = new THREE.Vector3().applyMatrix4(group.matrixWorld).project(camera);
      assert.ok(Math.abs((center.x + 1) * w / 2 - f.x) < 1e-6);
      assert.ok(Math.abs((center.y + 1) * h / 2 - f.y) < 1e-6);
      if (f.t <= 1.1) {
        const ray = new THREE.Raycaster();
        ray.setFromCamera(new THREE.Vector2(center.x, center.y), camera);
        assert.ok(ray.intersectObject(mesh).length > 0);
      }
      const previous = shutter(new THREE.Matrix4(), progress, w, h, anchor);
      assert.ok(previous.elements.every(Number.isFinite));
      if (i === 0) assert.equal(f.zoom, 1);
      if (f.t >= 1.50) assert.ok(f.radius > 0.4 * Math.hypot(w, h));
      if (f.t >= 1.55) assert.ok(f.radius > 0.5 * Math.hypot(w, h));
    }
  }
});

test('the print pattern uses only inked pixels, leaving the selected grain open', () => {
  const [w, h] = MASK;
  const mask = new Uint8Array(w * h * 9);
  for (let y = 0; y < h * 3; y++) mask.fill(236, y * w * 3, y * w * 3 + w * 1.5);
  const dots = inkSeeds(mask, 9);
  assert.equal(dots.length % 8, 0);
  assert.deepEqual(inkSeeds(mask, 9), dots);
  let count = 0;
  for (let i = 0; i < dots.length; i += 8) {
    if (dots[i + 7]) continue;
    assert.ok(dots[i]! < 0);
    assert.ok(Math.hypot(dots[i]!, dots[i + 1]!) > 0.69 * GRAIN);
    count++;
  }
  assert.ok(count > 5000);
});
