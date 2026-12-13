import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Matrix3, type Matrix4, type Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { grid, islands, landmarks, placement, sun } from './geometry.ts';

const source = readFileSync(new URL('./media/archipelago.glb', import.meta.url));
const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  .register(() => ({ name: 'geometry', loadMaterial: () => Promise.resolve(new MeshBasicMaterial()) }))
  .parseAsync(new Uint8Array(source).buffer, '');
scene.updateMatrixWorld();

const blocks: Float32Array[] = [];
const receivers: number[] = [];
const point = new Vector3();
const normal = new Vector3();

function collect(mesh: Mesh, matrix: Matrix4) {
  const { position, normal: normals, _metal: material } = mesh.geometry.attributes;
  const indices = mesh.geometry.index!;
  const triangles = new Float32Array(indices.count / 3 * 10);
  let offset = 0;
  for (let i = 0; i < indices.count; i += 3) {
    const id = material?.getX(indices.getX(i)) ?? -1;
    if (id === 5) continue; // The dial moves.
    for (let corner = 0; corner < 3; corner++) {
      point.fromBufferAttribute(position!, indices.getX(i + corner)).applyMatrix4(matrix).toArray(triangles, offset);
      offset += 3;
    }
    triangles[offset++] = id;
  }
  blocks.push(triangles.subarray(0, offset));
  const normalMatrix = new Matrix3().getNormalMatrix(matrix);
  for (let i = 0; i < position!.count; i++) {
    point.fromBufferAttribute(position!, i).applyMatrix4(matrix);
    normal.fromBufferAttribute(normals!, i).applyNormalMatrix(normalMatrix);
    receivers.push(point.x, point.y, point.z, normal.x, normal.y, normal.z);
  }
}

for (const name of landmarks) {
  const mesh = scene.getObjectByName(name) as Mesh;
  collect(mesh, mesh.matrixWorld);
}
for (const name of islands) {
  const mesh = scene.getObjectByName(name) as Mesh;
  for (const row of mesh.userData.instances as number[][]) collect(mesh, placement(row));
}

const { width, height, depth, pitch, centerZ } = grid;
for (let z = 0; z < depth; z++) {
  for (let face = 0; face < 6; face++) {
    const axis = new Vector3().setComponent(face >> 1, face % 2 ? -1 : 1);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        receivers.push((x + 0.5 - width / 2) * pitch, (y + 0.5) * pitch, centerZ + (z + 0.5 - depth / 2) * pitch,
          axis.x, axis.y, axis.z);
      }
    }
  }
}

const count = blocks.reduce((sum, block) => sum + block.length / 10, 0);
const header = new Float32Array(sun.toArray());
const sizes = new Uint32Array([count, receivers.length / 6]);
const sky = readFileSync(new URL('./sky.rgb', import.meta.url));
if (sky.byteLength !== 256 * 128 * 3) throw new Error('Invalid sky');
const input = Buffer.concat([header, sizes, sky, ...blocks, new Float32Array(receivers)].map((block) =>
  Buffer.from(block.buffer, block.byteOffset, block.byteLength)));
const dir = mkdtempSync(join(tmpdir(), 'orbit-'));
try {
  const executable = join(dir, 'bake');
  const cpp = fileURLToPath(new URL('./bake.cpp', import.meta.url));
  execFileSync('c++', ['-std=c++17', '-O3', '-pthread', cpp, '-o', executable]);
  const light = execFileSync(executable, { input, maxBuffer: receivers.length });
  if (light.length !== receivers.length / 6 * 4 || light.every((byte) => byte === 0)) throw new Error('Invalid bake');
  console.log(`${count} triangles, ${receivers.length / 6} receivers, ${light.length} bytes`);
  writeFileSync(new URL('./media/irradiance.bin', import.meta.url), light);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
