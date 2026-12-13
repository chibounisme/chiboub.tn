import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Matrix3, type Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { grid, islands, placement, sun } from './geometry.ts';

const source = readFileSync(new URL('./media/archipelago.glb', import.meta.url));
const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  .register(() => ({ name: 'geometry', loadMaterial: () => Promise.resolve(new MeshBasicMaterial()) }))
  .parseAsync(new Uint8Array(source).buffer, '');

const blocks: Float32Array[] = [];
const receivers: number[] = [];
const point = new Vector3();
const normal = new Vector3();

for (const name of islands) {
  const mesh = scene.getObjectByName(name) as Mesh;
  const positions = mesh.geometry.getAttribute('position');
  const normals = mesh.geometry.getAttribute('normal');
  const indices = mesh.geometry.index!;
  for (const row of mesh.userData.instances as number[][]) {
    const matrix = placement(row);
    const triangles = new Float32Array(indices.count * 3);
    for (let i = 0; i < indices.count; i++) {
      point.fromBufferAttribute(positions, indices.getX(i)).applyMatrix4(matrix).toArray(triangles, i * 3);
    }
    blocks.push(triangles);
    const normalMatrix = new Matrix3().getNormalMatrix(matrix);
    for (let i = 0; i < positions.count; i++) {
      point.fromBufferAttribute(positions, i).applyMatrix4(matrix);
      normal.fromBufferAttribute(normals, i).applyNormalMatrix(normalMatrix);
      receivers.push(point.x, point.y, point.z, normal.x, normal.y, normal.z);
    }
  }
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

const count = blocks.reduce((sum, block) => sum + block.length / 9, 0);
const header = new Float32Array(sun.toArray());
const sizes = new Uint32Array([count, receivers.length / 6]);
const sky = execFileSync('ffmpeg', ['-v', 'error', '-i', fileURLToPath(new URL('./sky.jpg', import.meta.url)),
  '-vf', 'scale=256:128:flags=area+accurate_rnd', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-']);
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
