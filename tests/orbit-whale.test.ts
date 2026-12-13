import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { MeshBasicMaterial, PerspectiveCamera, type SkinnedMesh, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { afterAll, test } from 'vitest';
import { createWhalePose } from '../scripts/orbit/whale.ts';

const source = await readFile(resolve(import.meta.dirname, '../scripts/orbit/media/archipelago.glb'));
const { scene, animations } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  .register(() => ({ name: 'geometry', loadMaterial: () => Promise.resolve(new MeshBasicMaterial()) }))
  .parseAsync(new Uint8Array(source).buffer, '');
const whale = scene.getObjectByName('Humpback') as SkinnedMesh;
assert.ok(whale?.isSkinnedMesh);
const { bones } = whale.skeleton;
const pose = createWhalePose(scene, animations[0]!, whale);
afterAll(() => pose.dispose());

function skin(t: number, first = 0, last = 16) {
  pose(t);
  const joints = whale.geometry.getAttribute('skinIndex');
  const point = new Vector3();
  const top = new Vector3(0, -Infinity, 0);
  const bottom = new Vector3(0, Infinity, 0);
  for (let i = 0; i < joints.count; i++) {
    if (joints.getX(i) < first || joints.getX(i) > last) continue;
    whale.getVertexPosition(i, point).applyMatrix4(whale.matrixWorld);
    if (point.y > top.y) top.copy(point);
    if (point.y < bottom.y) bottom.copy(point);
  }
  return { top, bottom };
}

test('the blowholes clear the sea before the flukes lift and submerge', () => {
  assert.ok(skin(2, 8, 10).top.y < 0);
  const blow = new Vector3(3.9, 1.018, 0).applyMatrix4(bones[1]!.matrixWorld);
  assert.ok(blow.y > 0.3);
  assert.ok(skin(8, 8, 10).bottom.y > 0);
  const notch = new Vector3(-6.711, 0.108, 0.047).applyMatrix4(bones[8]!.matrixWorld);
  assert.ok(notch.distanceTo(new Vector3(-30, 1, 25)) < 0.3);
  assert.ok(skin(8.9).top.y < -0.5);
});

test('the jaw clears first and the lower pectoral leads the shoulder back into the water', () => {
  assert.ok(skin(25).top.y < -2);
  assert.ok(skin(25.4).top.distanceTo(new Vector3(-2, 0, 0)) < 0.1);
  assert.ok(skin(26.6).top.y > 7);
  assert.ok(skin(26.8, 8, 10).bottom.y < 0.2);
  assert.ok(skin(26.95, 14, 16).bottom.y > 0);
  assert.ok(skin(27.05, 14, 16).bottom.y < 0);
  assert.ok(skin(27.4, 0, 1).bottom.y > 0);
  assert.ok(skin(27.52, 0, 1).bottom.y < 0);
  assert.ok(skin(29.8).top.y < -0.5);
});

test('the mass centre carries forward under gravity through the crest', () => {
  const centre = (t: number) => {
    pose(t);
    return new Vector3(1.38, -0.04, 0).applyMatrix4(bones[0]!.matrixWorld);
  };
  const before = centre(26.65);
  const apex = centre(26.8);
  const after = centre(26.95);
  assert.ok((after.x - before.x) / 0.3 > 4);
  assert.ok(Math.abs((after.y - 2 * apex.y + before.y) / 0.15 ** 2 + 9.81) < 1);
});

test('the eye faces the waiting lens and the near fluke sweeps smoothly into view', () => {
  const camera = new PerspectiveCamera(58, 16 / 9);
  camera.position.set(13.6431, -7.151, -4.9452);
  camera.lookAt(camera.position.clone().add(new Vector3(0.16296, 0.6665, -0.72748)));
  camera.updateMatrixWorld();
  for (const t of [33.2, 34.2]) {
    pose(t);
    const head = bones[1]!.matrixWorld;
    const eye = new Vector3(3.799, 0.276, 1.29).applyMatrix4(head);
    const view = camera.position.clone().sub(eye).normalize();
    assert.ok(new Vector3(0, 0, 1).transformDirection(head).dot(view) > 0.75);
  }
  const previous = new Vector3();
  let visible = 0;
  for (let frame = 890; frame <= 970; frame++) {
    pose(frame / 30 + 5.8);
    const tip = new Vector3(-7.011, 0.322, 2.049).applyMatrix4(bones[9]!.matrixWorld).project(camera);
    if (Math.abs(tip.x) < 1) {
      assert.ok(Math.abs(tip.y) < 0.9);
      assert.ok(tip.distanceTo(previous) < 0.06);
      visible++;
    }
    previous.copy(tip);
  }
  assert.ok(visible > 20);
});

test('the last stroke holds and seeking restores every joint used by the shaders', () => {
  pose(37);
  const pass = whale.skeleton.boneMatrices!.slice();
  pose(48.8);
  const end = whale.skeleton.boneMatrices!.slice();
  assert.notDeepEqual(pass, end);
  pose(50);
  assert.deepEqual(whale.skeleton.boneMatrices, end);
  pose(2);
  pose(37);
  assert.deepEqual(whale.skeleton.boneMatrices, pass);
});
