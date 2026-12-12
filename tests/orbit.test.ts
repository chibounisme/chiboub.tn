import assert from 'node:assert/strict';
import { test } from 'vitest';
import { Cadence, INTRO, OUTRO, LENGTH, SETTLE, phase, cover, filmSource, radius, preferLite } from '../scripts/orbit/motion.ts';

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
  }
  assert.equal(LENGTH, 60);
  for (let i = firstNative; i <= lastNative; i++) assert.equal(phase(i / 60), 1);
  assert.ok(phase((firstNative - 1) / 60) < 1 && phase((lastNative + 1) / 60) < 1);
  for (let i = settled; i < LENGTH * 60; i++) assert.equal(phase(i / 60), 0);
});

test('the loading light expands continuously beyond each corner before the handoff', () => {
  for (const [width, height] of [desktop, phone, [844, 390], [320, 568], [3440, 1440]] as const) {
    let previous = radius(0, width, height);
    assert.equal(previous, 7);
    for (let frame = 1; frame <= firstNative; frame++) {
      const size = radius(phase(frame / 60), width, height);
      assert.ok(size >= previous && size < previous * 1.04);
      previous = size;
    }
    assert.ok(radius(0.93, width, height) > Math.hypot(width, height) / 2);
    assert.equal(previous, radius(0.93, width, height));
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

test('fractional refresh rates keep a steady cadence through both film transitions', () => {
  for (const fps of [30, 60]) {
    for (const hz of [59.94, 90, 119.88, 144, 165, 180, 240]) {
      for (const start of [0, LENGTH - OUTRO - 0.13]) {
        const clock = new Cadence(fps);
        const interval = Math.round(hz) / fps;
        let last = 0;
        let draws = 0;
        for (let i = 0; i < INTRO * hz; i++) {
          if (!clock.sample(Math.round((start + i / hz) * 500) / 500)) continue;
          if (draws) assert.ok(i - last >= Math.floor(interval) && i - last <= Math.ceil(interval), [fps, hz, i, last].join('/'));
          draws++;
          last = i;
          assert.equal(clock.slow, false);
        }
        const expected = INTRO * fps;
        assert.ok(draws === expected || draws === expected + 1, [fps, hz, draws].join('/'));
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
      assert.equal(Math.max(x, y), 1);
      assert.ok(Math.abs((x * media[0]) / (y * media[1]) - viewport[0] / viewport[1]) < 1e-8);
    }
  }
});
