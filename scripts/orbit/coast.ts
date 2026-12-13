import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptEncoder } from 'meshoptimizer';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { islands, placement, sun } from './geometry.ts';

// Regenerate with FFmpeg 4.4 on PATH, then run node scripts/orbit/bake.ts.
const Basalt = [
  [-65, -0.55, 70, 14, 14, 15, -48, -5, -4],
  [-61.4, -0.3, 38, 14.92, 15.5, 21, -31, -4, 6],
  [-68, -1, 7, 19, 22, 17, 8, -5, -9],
  [-82, 0, -33, 30, 48, 36, -68, 5, 12],
  [-75, -3, -135, 38, 42, 32, 38, 3, -7],
  [-29.2, -0.35, -31.35, 1.92, 9, 2.1, 210, 6, 12],
  [63, -0.1, 45, 18, 23, 13, -59, 1, -3],
  [89, 0, -77, 26, 33, 28, 13, 3, 9],
  [119, -2, -146, 39, 22, 35, -32, 4, -5],
];
const Spire = [
  [-53.65, -0.6, 83, 5.5, 6.8, 6.3, -48, -6, -9],
  [-56.6, -0.8, 54, 7.7, 14, 9.8, -17, 4, -8],
  [-52, -0.4, 21.5, 7.3, 12.8, 8.2, 27, 2, -8],
  [-52, -0.25, -1.8, 7.9, 15, 9, 17, 1, -8],
  [-30, -0.53, -31.3, 1.95, 11.85, 2.4, 120, -6, -9],
  [-46, -0.8, -123.4, 13, 18, 17, -21, -3, -14],
  [48, -0.72, 33, 17, 22, 14, -70, 0, 2],
  [63, -1.6, -64, 11, 23, 15, -34, 0, 8],
  [77, -1.9, -119, 14, 12, 14, -27, 4, 16],
];
const Reef = [
  [-48, -0.2, 85, 2.5, 1.06, 3, 74, 8, -21],
  [-50.9, -0.48, 87, 4.8, 2.1, 3.2, 28, 14, -14],
  [-48.8, -0.6, 79, 3.2, 2.5, 4.3, -14, -15, -26],
  [-47.1, -0.4, 56, 3.45, 1.8, 5.7, 75, 13, -7],
  [-46, -0.7, 48, 3.1, 1.91, 3.7, -33, 11, -8],
  [-45, -0.35, 29, 3.6, 1.73, 3.1, -33, 11, -8],
  [-43.25, -0.35, 37.8, 2.8, 1.46, 1.86, 22, -8, -11],
  [-43, -0.35, 14, 4.3, 1.67, 3.4, -51, -11, -22],
  [-43, -0.4, -3, 4.8, 3.88, 6.8, -36, 12, -13],
  [-31.3, -0.18, -30, 2.3, 3.8, 2.4, -24, -2, -12],
  [-29.2, -0.2, -32, 1.3, 1.92, 1.97, 18, -9, -10],
  [-27.9, -0.16, -32, 0.88, 0.47, 1.6, 52, 11, -7],
  [-32, -0.8, -118, 6.8, 3.7, 6.5, 44, -7, -7],
  [37, -0.22, 25, 5.9, 2.93, 7.6, -44, 10, 14],
  [39, -0.3, 32, 7.3, 3.13, 6, -58, 19, -8],
  [42, 0, 40, 8.3, 2.83, 6, 12, 4, 26],
  [51.5, -0.52, -57, 7.7, 3.66, 6.9, -14, 2, 7],
  [58, -0.55, -109, 6.2, 4.8, 8.6, -12, 3, 11],
];
const Island = [[-12, 0, 45, 0.072, 0.072 * 1.18, 0.072, 0, 0, 0]];
// The two cliff scans are open shells. Bury a solid core inside each one.
const Stack = [...Basalt, ...Spire].map((row) => row.map((v, i) => i === 4 ? v * 0.72 : v));
const positions: Record<string, number[][]> = { Basalt, Spire, Reef, Island, Stack };
const outlet = [-41.98, 6.64, 32.75, 0.36, 0.24, 0.93295];

function mountains() {
  const heights = readFileSync(new URL('./kenai.bin', import.meta.url));
  // Radial elevation samples are closer together toward the middle of the inlet.
  const mesh = new THREE.PlaneGeometry(2, 2, 539, 120);
  const points = mesh.getAttribute('position');
  assert.equal(heights.length, 2 * points.count);
  for (let i = 0; i < points.count; i++) {
    const u = points.getX(i);
    const angle = THREE.MathUtils.degToRad(8 + u * (24 + 37 * u ** 6));
    const range = 12400 + 10200 * points.getY(i);
    const height = heights.readUInt16LE(2 * i) / 8 - 32;
    points.setXYZ(i, range * Math.sin(angle), height, -range * Math.cos(angle));
  }
  mesh.computeVertexNormals();
  return mesh;
}

function forest(rocks: THREE.Mesh[]) {
  const random = THREE.MathUtils.seededRandom;
  random(1219);
  const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
  const normal = new THREE.Matrix3();
  const trees: number[][] = [];
  for (const [cx, cz, rx, rz, h] of [
    [-49, 38, 6, 10, 6], [-49, 24, 9, 10, 11], [-52, 7, 10, 15, 10], [-58, -17, 16, 33, 13],
    [-64, -129, 16, 28, 13], [-46, -132, 16, 13, 7.5], [-86, -148, 18, 18, 14],
    [45, 32, 9, 14, 7.8], [61, -57, 10, 15, 9.4], [80, -81, 22, 26, 15], [86, -123, 24, 19, 10.2], [105, -137, 30, 24, 13],
  ] as const) {
    for (let i = 0; i < rx * rz * 0.76; i++) {
      const r = Math.sqrt(random());
      const angle = random() * 2 * Math.PI;
      const x = cx + Math.cos(angle) * r * rx;
      const z = cz + Math.sin(angle) * r * rz;
      const height = h * (0.38 + 0.72 * random() ** 1.7) * (1 - 0.31 * r * r);
      if (trees.some((row) => (x - row[0]!) ** 2 + (z - row[2]!) ** 2 < (0.108 * (height + row[4]!)) ** 2)) continue;
      ray.ray.origin.set(x, 100, z);
      const hit = ray.intersectObjects(rocks, false)[0];
      if (!hit || hit.point.y < 2.6 || hit.normal!.applyNormalMatrix(normal.getNormalMatrix(hit.object.matrixWorld)).y < 0.58) continue;
      const width = height * (0.74 + 0.42 * random());
      trees.push([x, hit.point.y - 0.018 * height, z, width, height, width, 360 * random(), random() * 7 - 3.5,
        random() * 7 - 3.5].map((n) => +n.toFixed(3)));
    }
  }
  return trees;
}

// RGB holds the distance to the nearest triangle crossing at −1, 0 and +1 metre.
function shoreline(rocks: THREE.Mesh[]) {
  const width = 512;
  const height = 1024;
  const origin = -96;
  const reach = 5;
  const pitch = 192 / width;
  const data = Buffer.alloc(width * height * 3, 255);
  const point = new THREE.Vector3();
  const nearest = new THREE.Vector3();
  const line = new THREE.Line3();
  const vertices = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (const rock of rocks) {
    const indices = rock.geometry.index!;
    const points = rock.geometry.getAttribute('position');
    for (let i = 0; i < indices.count; i += 3) {
      for (let j = 0; j < 3; j++) vertices[j]!.fromBufferAttribute(points, indices.getX(i + j)).applyMatrix4(rock.matrixWorld);
      for (let y = -1; y <= 1; y++) {
        let edges = 0;
        for (let j = 0; j < 3; j++) {
          const a = vertices[j]!;
          const b = vertices[(j + 1) % 3]!;
          if ((a.y < y) === (b.y < y)) continue;
          const end = edges++ ? line.end : line.start;
          end.lerpVectors(a, b, (y - a.y) / (b.y - a.y));
        }
        if (!edges || line.distanceSq() === 0) continue;
        const { start, end } = line;
        const left = Math.max(0, Math.floor((Math.min(start.x, end.x) - origin - reach) / pitch));
        const right = Math.min(width, Math.ceil((Math.max(start.x, end.x) - origin + reach) / pitch));
        const top = Math.max(0, Math.floor((Math.min(start.z, end.z) - origin - reach) / pitch));
        const bottom = Math.min(height, Math.ceil((Math.max(start.z, end.z) - origin + reach) / pitch));
        for (let row = top; row < bottom; row++) {
          for (let col = left; col < right; col++) {
            point.set((col + 0.5) * pitch + origin, y, (row + 0.5) * pitch + origin);
            line.closestPointToPoint(point, true, nearest);
            const offset = 3 * (width * row + col) + y + 1;
            data[offset] = Math.min(data[offset]!, Math.round(point.distanceTo(nearest) * 255 / reach));
          }
        }
      }
    }
  }
  return execFileSync('ffmpeg', ['-v', 'error', '-f', 'rawvideo', '-pixel_format', 'rgb24', '-video_size', `${width}x${height}`,
    '-i', '-', '-c:v', 'png', '-pred', 'mixed', '-f', 'image2pipe', '-'], { input: data, maxBuffer: data.length });
}

function taperPectorals(mesh: THREE.BufferGeometry) {
  const points = mesh.getAttribute('position'), details = mesh.getAttribute('_detail');
  const normals = mesh.getAttribute('normal'), tangents = mesh.getAttribute('tangent');
  // Work in span, chord and thickness coordinates measured on the right flipper.
  const origin = new THREE.Vector3(1.603, -1.42, 3.015);
  const span = new THREE.Vector3(-0.471, -0.456, 0.755).normalize();
  const chord = new THREE.Vector3(0.84, -0.492, 0.227);
  const up = new THREE.Vector3().crossVectors(span, chord).normalize();
  chord.crossVectors(up, span);
  const basis = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeBasis(span, chord, up));
  const local = basis.clone().transpose(), warp = new THREE.Matrix3();
  const point = new THREE.Vector3(), direction = new THREE.Vector3();
  function ramp(s: number, a: number, b: number) {
    const t = THREE.MathUtils.clamp((s - a) / (b - a), 0, 1);
    return [t * t * (3 - 2 * t), 6 * t * (1 - t) / (b - a)] as const;
  }
  for (let i = 0; i < points.count; i++) {
    if (details.getZ(i) < 0.5) continue;
    const side = Math.sign(points.getZ(i));
    point.fromBufferAttribute(points, i);
    point.z *= side;
    const { x: s, y: c, z: h } = point.sub(origin).applyMatrix3(local);
    if (s <= -1.86) continue;
    const [outer, slope] = ramp(s, -1.86, -0.42);
    const [tip, falloff] = ramp(s, 0.28, 1.74);
    const bend = Math.max(0, s - 0.42);
    const width = 1 - 0.32 * outer - 0.11 * tip, depth = 1 - 0.49 * outer - 0.25 * tip;
    point.set(s, c * width - 0.13 * bend ** 2, h * depth).applyMatrix3(basis).add(origin);
    points.setXYZ(i, point.x, point.y, side * point.z);
    // Transform the authored tangent frame with the local derivative, preserving UV seams.
    warp.set(1, 0, 0,
      -c * (0.32 * slope + 0.11 * falloff) - 0.26 * bend, width, 0,
      -h * (0.49 * slope + 0.25 * falloff), 0, depth).multiply(local).premultiply(basis);
    for (const attribute of [tangents, normals]) {
      if (attribute === normals) warp.invert().transpose();
      direction.fromBufferAttribute(attribute, i);
      direction.z *= side;
      direction.applyMatrix3(warp).normalize();
      attribute.setXYZ(i, direction.x, direction.y, side * direction.z);
    }
  }
  mesh.computeBoundingBox();
}

type Span = { byteOffset: number; byteLength: number };
type View = Span & { buffer: number; extensions?: { EXT_meshopt_compression: Span & { count: number; byteStride: number; mode: string } } };
type Texture = { index: number };
type Model = {
  asset: { copyright: string };
  scenes: { nodes: number[] }[];
  nodes: { name: string; mesh?: number; children?: number[]; extras?: Record<string, number[][]> }[];
  skins: { joints: number[]; skeleton: number }[];
  animations: { channels: { target: { node: number } }[]; samplers: { input: number; output: number }[] }[];
  meshes: { name: string; primitives: { attributes: Record<string, number>; indices: number; material: number }[] }[];
  materials: {
    name: string;
    pbrMetallicRoughness: { baseColorTexture: Texture; metallicRoughnessTexture?: Texture };
    normalTexture: Texture;
    emissiveTexture?: Texture;
  }[];
  images: { name?: string; bufferView: number; mimeType: string; extras?: { width: number } }[];
  textures: { source: number }[];
  accessors: { bufferView: number; count: number; min?: number[]; max?: number[] }[];
  bufferViews: View[];
  buffers: { byteLength: number }[];
};

// Compact each reference table in first-use order, retaining shared entries once.
function compact<T>(table: T[]) {
  const original = table.splice(0);
  return (index: number) => {
    const item = original[index]!;
    const found = table.indexOf(item);
    return found < 0 ? table.push(item) - 1 : found;
  };
}

function prune(gltf: Model) {
  const nodes = gltf.nodes;
  gltf.nodes = nodes.filter((node) => node.mesh === undefined || ['Sky', 'Humpback', 'Fir', ...islands].includes(node.name));
  const nodeIndex = (i: number) => gltf.nodes.indexOf(nodes[i]!);
  gltf.scenes[0]!.nodes = gltf.scenes[0]!.nodes.map(nodeIndex).filter((i) => i >= 0);
  const mesh = compact(gltf.meshes);
  const material = compact(gltf.materials);
  const texture = compact(gltf.textures);
  const image = compact(gltf.images);
  const accessor = compact(gltf.accessors);
  const view = compact(gltf.bufferViews);
  for (const node of gltf.nodes) {
    if (node.children) node.children = node.children.map(nodeIndex);
    if (node.mesh === undefined) continue;
    node.mesh = mesh(node.mesh);
    if (node.name === 'Sky') node.extras = { falls: [outlet] };
    const instances = positions[node.name];
    if (instances) node.extras = { instances };
  }
  for (const part of gltf.meshes) {
    const p = part.primitives[0]!;
    for (const key of Object.keys(p.attributes)) p.attributes[key] = accessor(p.attributes[key]!);
    p.indices = accessor(p.indices);
    p.material = material(p.material);
  }
  const skin = gltf.skins[0]!;
  skin.joints = skin.joints.map(nodeIndex);
  skin.skeleton = nodeIndex(skin.skeleton);
  const clip = gltf.animations[0]!;
  for (const { target } of clip.channels) target.node = nodeIndex(target.node);
  for (const sampler of clip.samplers) {
    sampler.input = accessor(sampler.input);
    sampler.output = accessor(sampler.output);
  }
  for (const m of gltf.materials) {
    const pbr = m.pbrMetallicRoughness;
    for (const map of [pbr.baseColorTexture, pbr.metallicRoughnessTexture, m.normalTexture, m.emissiveTexture]) {
      if (map) map.index = texture(map.index);
    }
  }
  for (const map of gltf.textures) map.source = image(map.source);
  for (const entry of [...gltf.accessors, ...gltf.images]) entry.bufferView = view(entry.bufferView);
}

function resizeJPEG(input: Buffer, width: number) {
  return execFileSync('ffmpeg', ['-v', 'error', '-i', '-', '-vf', `scale=${width}:-1:flags=lanczos+accurate_rnd`,
    '-c:v', 'mjpeg', '-pix_fmt', 'yuvj444p', '-q:v', '2', '-threads', '1', '-f', 'image2pipe', '-'], { input, maxBuffer: 16 * 1024 * 1024 });
}

function imageWidth(data: Buffer) {
  if (data.readUInt32BE(0) === 0x89504e47) return data.readUInt32BE(16);
  for (let i = 2; i + 9 <= data.length; i += 2 + data.readUInt16BE(i + 2)) {
    const marker = data.readUInt16BE(i);
    if (marker === 0xffc0 || marker === 0xffc2) return data.readUInt16BE(i + 7);
  }
  throw new Error('Missing JPEG frame header');
}

function pack(gltf: Model, binary: Buffer, replaced: Map<View, Buffer>) {
  const blocks: Buffer[] = [];
  let offset = 0;
  let decoded = 0;
  for (const [i, view] of gltf.bufferViews.entries()) {
    const compressed = view.extensions?.EXT_meshopt_compression;
    const span = compressed ?? view;
    const data = replaced.get(view) ?? binary.subarray(span.byteOffset, span.byteOffset + span.byteLength);
    const image = gltf.images.find((entry) => entry.bufferView === i);
    if (image) image.extras = { width: imageWidth(data) };
    span.byteOffset = offset;
    span.byteLength = data.length;
    const pad = (4 - data.length % 4) % 4;
    blocks.push(data, Buffer.alloc(pad));
    offset += data.length + pad;
    if (compressed) {
      view.byteOffset = decoded;
      decoded += Math.ceil(view.byteLength / 4) * 4;
    }
  }
  gltf.buffers[0]!.byteLength = offset;
  gltf.buffers[1]!.byteLength = decoded;
  const json = Buffer.from(JSON.stringify(gltf));
  const pad = (4 - json.length % 4) % 4;
  const length = json.length + pad;
  const header = new Uint32Array([0x46546c67, 2, 28 + length + offset, length, 0x4e4f534a]);
  const bin = new Uint32Array([offset, 0x004e4942]);
  return Buffer.concat([Buffer.from(header.buffer), json, Buffer.alloc(pad, 32), Buffer.from(bin.buffer), ...blocks]);
}

const source = execFileSync('git', ['show', 'd77903117d8eb4192bd68b5ecb7f352664fc1e72:scripts/orbit/media/archipelago.glb'],
  { maxBuffer: 100 * 1024 * 1024 });
const jsonLength = source.readUInt32LE(12);
const gltf = JSON.parse(source.toString('utf8', 20, 20 + jsonLength)) as Model;
const binary = source.subarray(28 + jsonLength);
const replaced = new Map<View, Buffer>();
const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  .register(() => ({ name: 'geometry', loadMaterial: () => Promise.resolve(new THREE.MeshBasicMaterial()) }))
  .parseAsync(new Uint8Array(source).buffer, '');

const mountain = mountains();
const cliff = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
const rocks = islands.flatMap((name) => {
  const geometry = name === 'Island' ? mountain : (scene.getObjectByName(name) as THREE.Mesh).geometry;
  geometry.computeBoundingBox();
  return positions[name]!.map((row) => {
    const mesh = new THREE.Mesh(geometry, cliff);
    mesh.matrixWorld.copy(placement(row));
    return mesh;
  });
});
const lip = new THREE.Vector3().fromArray(outlet);
const ledge = new THREE.Raycaster(lip.clone().setY(100), new THREE.Vector3(0, -1, 0)).intersectObjects(rocks, false)[0];
assert(ledge && ledge.point.distanceTo(lip) < 0.02, 'Waterfall misses rock');
for (const point of [[-42.04, 2, 90.5], [-44.29, 2, 87.71], [-30, 0, 25], [-1.2, 4.1, 40], [0, 0, 0], [15.4, 0, -12.7]]) {
  assert(!new THREE.Raycaster(new THREE.Vector3(...point), sun).intersectObjects(rocks, false).length, 'Sun blocked');
}
positions.Fir = forest(rocks);
gltf.asset.copyright = 'Reverse Tide. Scans, sky and fir needles by Poly Haven, whale by Grab3D, Alaska elevation data from USGS 3DEP.';
const horizon = gltf.materials.find((m) => m.name === 'Horizon')!;
delete horizon.emissiveTexture;
delete horizon.pbrMetallicRoughness.metallicRoughnessTexture;
prune(gltf);
const sky = gltf.images[gltf.textures[horizon.pbrMetallicRoughness.baseColorTexture.index]!.source]!;
sky.name = 'Dawn';
replaced.set(gltf.bufferViews[sky.bufferView]!, readFileSync(new URL('./sky.jpg', import.meta.url)));

const whale = (scene.getObjectByName('Humpback') as THREE.SkinnedMesh).geometry;
const skin = gltf.meshes.find((m) => m.name === 'Humpback')!.primitives[0]!.attributes;
taperPectorals(whale);
await MeshoptEncoder.ready;
for (const name of ['position', 'normal', 'tangent']) {
  const attribute = whale.getAttribute(name);
  const entry = gltf.accessors[skin[name.toUpperCase()]!]!;
  const view = gltf.bufferViews[entry.bufferView]!;
  assert(view.extensions?.EXT_meshopt_compression && attribute.array instanceof Float32Array);
  const bytes = new Uint8Array(attribute.array.buffer, attribute.array.byteOffset, attribute.array.byteLength);
  const encoded = MeshoptEncoder.encodeGltfBuffer(bytes, attribute.count, attribute.itemSize * 4, 'ATTRIBUTES');
  replaced.set(view, Buffer.from(encoded));
  if (name === 'position') {
    entry.min = whale.boundingBox!.min.toArray();
    entry.max = whale.boundingBox!.max.toArray();
  }
}

const island = gltf.meshes.find((m) => m.name === 'Island')!.primitives[0]!;
for (const [index, attribute] of [
  [island.attributes.POSITION!, mountain.getAttribute('position')],
  [island.attributes.NORMAL!, mountain.getAttribute('normal')],
  [island.attributes.TEXCOORD_0!, mountain.getAttribute('uv')],
  [island.indices, mountain.index!],
] as const) {
  const entry = gltf.accessors[index]!;
  entry.count = attribute.count;
  delete entry.min;
  delete entry.max;
  if (index === island.attributes.POSITION) {
    entry.min = mountain.boundingBox!.min.toArray();
    entry.max = mountain.boundingBox!.max.toArray();
  }
  const view = gltf.bufferViews[entry.bufferView]!;
  const compressed = view.extensions!.EXT_meshopt_compression;
  compressed.count = attribute.count;
  // Keep the exact vertex order within every triangle for the lighting bake.
  if (index === island.indices) compressed.mode = 'INDICES';
  const bytes = new Uint8Array(attribute.array.buffer, attribute.array.byteOffset, attribute.array.byteLength);
  view.byteLength = bytes.length;
  assert.equal(bytes.length, compressed.byteStride * attribute.count);
  replaced.set(view, Buffer.from(MeshoptEncoder.encodeGltfBuffer(bytes, attribute.count, compressed.byteStride, compressed.mode)));
}

for (const m of gltf.materials) {
  const { baseColorTexture, metallicRoughnessTexture } = m.pbrMetallicRoughness;
  if (!metallicRoughnessTexture) continue;
  for (const map of [baseColorTexture, m.normalTexture, metallicRoughnessTexture]) {
    const size = map === metallicRoughnessTexture ? 1024 : 2048;
    if (size === 2048 && m.name === 'Reef') continue;
    const image = gltf.images[gltf.textures[map.index]!.source]!;
    const view = gltf.bufferViews[image.bufferView]!;
    const input = binary.subarray(view.byteOffset, view.byteOffset + view.byteLength);
    replaced.set(view, resizeJPEG(input, size));
  }
}
const shore = gltf.images.find((image) => image.name === 'Shoreline')!;
shore.mimeType = 'image/png';
replaced.set(gltf.bufferViews[shore.bufferView]!, shoreline(rocks));
const relief = readFileSync(new URL('./relief.jpg', import.meta.url));
const bufferView = gltf.bufferViews.push({ buffer: 0, byteOffset: 0, byteLength: relief.length }) - 1;
replaced.set(gltf.bufferViews[bufferView]!, relief);
const image = gltf.images.push({ name: 'Relief', bufferView, mimeType: 'image/jpeg' }) - 1;
const normalTexture = { index: gltf.textures.push({ source: image }) - 1 };
island.material = gltf.materials.push({ ...gltf.materials[island.material]!, name: 'Highland', normalTexture }) - 1;

const model = pack(gltf, binary, replaced);
writeFileSync(new URL('./media/archipelago.glb', import.meta.url), model);
const payload = model.subarray(28 + model.readUInt32LE(12));
const smaller = new Map<View, Buffer>();
for (const { bufferView, extras } of gltf.images) {
  const width = extras!.width;
  if (width <= 1024) continue;
  const view = gltf.bufferViews[bufferView]!;
  const input = payload.subarray(view.byteOffset, view.byteOffset + view.byteLength);
  smaller.set(view, resizeJPEG(input, Math.max(1024, width / 2)));
}
const portable = pack(gltf, payload, smaller);
writeFileSync(new URL('./media/portable.glb', import.meta.url), portable);
console.log(`${rocks.length} rocks, ${positions.Fir.length} trees, ${gltf.images.length} images, ${model.length} / ${portable.length} bytes`);
