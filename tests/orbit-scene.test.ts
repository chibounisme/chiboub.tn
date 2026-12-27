import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Box3, MeshBasicMaterial, PerspectiveCamera, Raycaster, type SkinnedMesh, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { afterAll, test } from 'vitest';
import { aim } from '../scripts/orbit/flight.ts';
import { sun } from '../scripts/orbit/geometry.ts';
import { FPS, LENGTH, shotAt, worldTime } from '../scripts/orbit/motion.ts';
import { createWhalePose } from '../scripts/orbit/whale.ts';

const source = await readFile(resolve(import.meta.dirname, '../scripts/orbit/media/archipelago.glb'));
const { scene, animations } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  .register(() => ({ name: 'geometry', loadMaterial: () => Promise.resolve(new MeshBasicMaterial()) }))
  .parseAsync(new Uint8Array(source).buffer, '');
const whale = scene.getObjectByName('Humpback') as SkinnedMesh;
assert.ok(whale?.isSkinnedMesh);
const pose = createWhalePose(scene, animations[0]!, whale);
afterAll(() => pose.dispose());

const vertices = whale.geometry.getAttribute('position').count;
const frame = new Box3(new Vector3(-1, -1, -1), new Vector3(1, 1, 1));
const views = [16 / 9, 390 / 844, 812 / 305].flatMap((aspect) =>
  [false, true].map((reduced) => ({ aspect, reduced, camera: new PerspectiveCamera(50, aspect, 0.055, 4200) })));

function projectSkin(seconds: number) {
  pose(worldTime(seconds));
  const underwater = shotAt(seconds) === 3;
  const bounds = views.map(({ camera, aspect, reduced }) => {
    aim(camera, seconds, aspect, reduced);
    return { camera, aspect, reduced, box: new Box3() };
  });
  const point = new Vector3();
  const projected = new Vector3();
  for (let i = 0; i < vertices; i++) {
    whale.getVertexPosition(i, point).applyMatrix4(whale.matrixWorld);
    if (!underwater && point.y <= 0) continue;
    for (const { camera, box } of bounds) {
      projected.copy(point).project(camera);
      if (!underwater || frame.containsPoint(projected)) box.expandByPoint(projected);
    }
  }
  return bounds;
}

test('the rig keeps moving across the cuts into the breach and underwater pass', () => {
  for (const cut of [12, 24]) {
    pose(worldTime(cut - 1 / FPS));
    const before = whale.skeleton.bones.map((bone) => new Vector3().setFromMatrixPosition(bone.matrixWorld));
    pose(worldTime(cut));
    const travel = whale.skeleton.bones.map((bone, i) =>
      new Vector3().setFromMatrixPosition(bone.matrixWorld).distanceTo(before[i]!));
    const step = Math.max(...travel);
    assert.ok(step > 0 && step < 1, `${step} m in the frame ending at ${cut} s`);
  }
});

test('the opening frames the surfacing and dive, then clears before the cut', () => {
  for (const seconds of [2, 8]) {
    for (const { box, aspect } of projectSkin(seconds)) {
      assert.ok(!box.isEmpty() && frame.containsBox(box), `surfacing at ${seconds} s, aspect ${aspect}`);
    }
  }
  for (const { box } of projectSkin(9 - 1 / FPS)) assert.ok(box.isEmpty());
});

test('the breach stays in frame above mean sea level in both orientations', () => {
  const size = new Vector3();
  const peaks = views.map(() => 0);
  for (let seconds = 12; seconds < 24; seconds += 0.5) {
    for (const [j, { box, aspect, reduced }] of projectSkin(seconds).entries()) {
      assert.ok(frame.containsBox(box), `breach clipped at ${seconds} s, aspect ${aspect}, reduced ${reduced}`);
      box.getSize(size);
      peaks[j] = Math.max(peaks[j]!, size.x / 2, size.y / 2);
    }
  }
  for (const peak of peaks) assert.ok(peak > 0.25, `peak breach span ${peak}`);
}, 15_000);

test('the passing whale blocks the refracted solar ray before it reaches the surface', () => {
  const beam = new Vector3(sun.x / 1.333, 0, sun.z / 1.333);
  beam.y = Math.sqrt(1 - beam.lengthSq());
  const { camera, aspect } = views[0]!;
  for (let seconds = 24; seconds < LENGTH; seconds++) {
    aim(camera, seconds, aspect, false);
    pose(worldTime(seconds));
    whale.computeBoundingSphere();
    const light = new Raycaster(camera.position, beam, camera.near, -camera.position.y / beam.y);
    const hit = light.intersectObject(whale, false)[0];
    if (!hit) continue;
    for (const view of views) {
      aim(view.camera, seconds, view.aspect, view.reduced);
      assert.ok(frame.containsPoint(hit.point.clone().project(view.camera)));
    }
    return;
  }
  assert.fail('no skin between the camera and the sun at the waterline');
});

test('the underwater pass opens on clear water and the whale exits before the hold', () => {
  for (const seconds of [24, LENGTH - 3, LENGTH - 2, LENGTH - 1, LENGTH]) {
    for (const { box, aspect, reduced } of projectSkin(seconds)) {
      assert.ok(box.isEmpty(), `whale in frame at ${seconds} s, aspect ${aspect}, reduced ${reduced}`);
    }
  }
});
