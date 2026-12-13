import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js';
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
const Island = [
  [142, -1, -1030, 806, 183, 281, 0, 0, 0],
  [94, 0, -492, 416, 74, 135, 172, 0, 0],
];
// The two cliff scans are open shells. Bury a solid core inside each one.
const Stack = [...Basalt, ...Spire].map((row) => row.map((v, i) => i === 4 ? v * 0.72 : v));
const positions: Record<string, number[][]> = { Basalt, Spire, Reef, Island, Stack };
const outlet = [-41.98, 6.64, 32.75, 0.36, 0.24, 0.93295];

function mountains() {
  const mesh = new THREE.PlaneGeometry(2, 2, 2048, 20).rotateX(-Math.PI / 2);
  const points = mesh.getAttribute('position');
  THREE.MathUtils.seededRandom(7826);
  const noise = new SimplexNoise({ random: THREE.MathUtils.seededRandom });
  const profile = [
    [-1, 0.29], [-0.81, 0.71], [-0.65, 0.59], [-0.51, 0.82], [-0.46, 0.68], [-0.409, 0.72],
    [-0.318, 0.445], [-0.277, 0.495], [-0.22, 0.32], [-0.185, 0.214], [-0.148, 0.179], [-0.119, 0.206],
    [-0.06, 0.148], [-0.04, 0.139], [0.026, 0.09], [0.062, 0.087], [0.135, 0.146], [0.186, 0.155],
    [0.245, 0.314], [0.271, 0.338], [0.305, 0.443], [0.345, 0.462], [0.383, 0.672], [0.405, 0.624],
    [0.42, 0.554], [0.46, 0.563], [0.49, 0.637], [0.565, 0.878], [0.604, 0.819], [0.617, 0.755],
    [0.725, 0.681], [0.8, 0.621], [1, 0.58],
  ] as const;
  const skyline = new THREE.CubicInterpolant(Float64Array.from(profile, ([x]) => x), Float64Array.from(profile, ([, y]) => y), 1);
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i);
    const z = points.getZ(i);
    const ridge = skyline.evaluate(x)[0]!;
    const u = x + z * (0.042 + 0.036 * noise.noise(5 * x, 0.52));
    let crags = 0;
    for (let f = 5.5; f < 1024; f *= 2) {
      const strata = noise.noise(f * u + 9, z * f * 0.19 + 6);
      const folds = 0.38 - Math.abs(noise.noise(f * u, z * f * 0.211));
      crags += (0.42 * strata + 0.58 * folds) / f ** 0.82;
    }
    const slope = Math.abs(z);
    points.setY(i, (ridge + 0.83 * Math.sqrt(ridge) * crags) * (1 - slope ** 1.23) - 0.083 * slope);
    points.setZ(i, z + 0.157 * noise.noise(2.7 * x, 0.4) + 0.025 * noise.noise(8.6 * x, 0.7));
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

type Span = { byteOffset: number; byteLength: number };
type View = Span & { buffer: number; extensions?: { EXT_meshopt_compression: Span } };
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
gltf.asset.copyright = 'Reverse Tide. Scans, sky and fir needles by Poly Haven, whale by Grab3D, clouds by Reto Stöckli, NASA Earth Observatory.';
const horizon = gltf.materials.find((m) => m.name === 'Horizon')!;
horizon.emissiveTexture = gltf.materials.find((m) => m.name === 'Eclipse')!.pbrMetallicRoughness.baseColorTexture;
delete horizon.pbrMetallicRoughness.metallicRoughnessTexture;
prune(gltf);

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
  delete view.extensions;
  view.buffer = 0;
  replaced.set(view, Buffer.from(attribute.array.buffer));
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
    replaced.set(view, execFileSync('ffmpeg', ['-v', 'error', '-i', '-', '-vf', `scale=${size}:${size}:flags=lanczos+accurate_rnd`,
      '-c:v', 'mjpeg', '-pix_fmt', 'yuvj444p', '-q:v', '2', '-threads', '1', '-f', 'image2pipe', '-'], { input, maxBuffer: input.length }));
  }
}
const shore = gltf.images.find((image) => image.name === 'Shoreline')!;
shore.mimeType = 'image/png';
replaced.set(gltf.bufferViews[shore.bufferView]!, shoreline(rocks));
const model = pack(gltf, binary, replaced);
writeFileSync(new URL('./media/archipelago.glb', import.meta.url), model);
console.log(`${rocks.length} rocks, ${positions.Fir.length} trees, ${gltf.images.length} images, ${model.length} bytes`);
