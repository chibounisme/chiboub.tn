import * as THREE from 'three';
import { type Anchor, MASK, FOV, GRAIN, INTRO, cover, detailSize, opacity, pose, preferLite } from './motion.ts';
import { type PageAnchor, capturePage, findAnchor, glyphBitmap } from './paper.ts';
import { solid } from './type.ts';
import * as optics from './optics.ts';

export function placeLetters(group: THREE.Group, anchor: PageAnchor, frame: ReturnType<typeof pose>, width: number, height: number) {
  const { x, y, distance, focal, pitch, yaw, roll } = frame;
  group.position.set((x - width / 2) * distance / focal, (y - height / 2) * distance / focal, -distance);
  group.rotation.set(pitch, yaw, roll);
  for (let i = 0; i < group.children.length; i++) {
    const glyph = anchor.letters[i]!;
    const mesh = group.children[i]!;
    mesh.position.set((glyph.x - anchor.x) / anchor.height, (anchor.y - glyph.y) / anchor.height, 0);
    mesh.scale.setScalar(glyph.height / anchor.height);
  }
  group.updateMatrix();
}

export function shutter(matrix: THREE.Matrix4, progress: number, width: number, height: number, anchor: Anchor) {
  const f = pose(Math.max(0, progress - 1 / (120 * INTRO)), width, height, anchor);
  const rotation = new THREE.Euler(f.pitch, f.yaw, f.roll);
  const scale = f.distance / f.focal;
  return matrix.makeRotationFromEuler(rotation).setPosition(
    (f.x - width / 2) * scale, (f.y - height / 2) * scale, -f.distance,
  );
}

// The crop, the meshes and this field all use the selected grain as the
// origin. A mask from the rendered text determines which grains carry ink.
export function inkSeeds(mask: Uint8Array, glyphHeight: number) {
  let seed = 5162;
  function random() {
    seed = Math.imul(seed, 1664525) + 1013904223 >>> 0;
    return seed / 4294967296;
  }
  const [w, h] = MASK;
  const step = GRAIN * glyphHeight;
  const nx = Math.floor((w / 2 - step) / step);
  const ny = Math.floor((h / 2 - step) / (step * 0.866));
  const ink = [];
  const dust = [];
  for (let row = -ny; row <= ny; row++) {
    for (let col = -nx; col <= nx; col++) {
      if (row === 0 && col === 0) continue;
      const x = (col + (row & 1) * 0.5 + (random() - 0.5) * 0.24) * GRAIN;
      const y = (row * 0.866 + (random() - 0.5) * 0.24) * GRAIN;
      const ix = Math.floor((w / 2 + x * glyphHeight) * 3);
      const iy = Math.floor((h / 2 - y * glyphHeight) * 3);
      const coverage = Math.min(1, Math.max(0, (mask[iy * w * 3 + ix]! - 34) / 191));
      if (!coverage) continue;
      const variant = random();
      const z = (0.05 + random() ** 3 * 0.35) * GRAIN;
      const r = GRAIN * (0.315 + 0.152 * random()) * Math.sqrt(coverage);
      ink.push(x, y, z, r, variant, coverage, random(), 0);
    }
  }
  for (let i = 0; i < 1400; i++) {
    const theta = random() * Math.PI * 2;
    const range = GRAIN * (0.46 + 138 * random() ** 3);
    const x = Math.cos(theta) * range;
    const y = Math.sin(theta) * range;
    const z = Math.min(0.55, range * 0.45) * random();
    const r = GRAIN * (0.006 + 0.048 * random() ** 3) * Math.min(1, range * 2.8);
    dust.push(x, y, z, r, random(), random(), random(), 1);
  }
  return new Float32Array([...ink, ...dust]);
}

function grains(points: Float32Array) {
  const data = new THREE.InstancedInterleavedBuffer(points, 8);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0,
  ], 3));
  geometry.setIndex([0, 1, 2, 2, 3, 0]);
  geometry.setAttribute('aCell', new THREE.InterleavedBufferAttribute(data, 4, 0));
  geometry.setAttribute('aGrain', new THREE.InterleavedBufferAttribute(data, 4, 4));
  geometry.instanceCount = points.length / 8;
  return geometry;
}

function material(kind: 'letter' | 'ink' | 'paper' | 'gate', uniforms: Record<string, THREE.IUniform<unknown>>) {
  return new THREE.RawShaderMaterial({
    uniforms,
    glslVersion: THREE.GLSL3,
    vertexShader: optics[`${kind}Vertex`],
    fragmentShader: optics[`${kind}Fragment`],
    transparent: true,
    depthTest: kind === 'letter',
    depthWrite: kind === 'letter',
  });
}

export function createWorld(canvas: HTMLCanvasElement, video: HTMLVideoElement) {
  const small = matchMedia('(pointer:coarse)').matches;
  const light = preferLite(navigator, small);
  const gl = canvas.getContext('webgl2', {
    alpha: true, antialias: !small && !light, premultipliedAlpha: true, powerPreference: 'low-power',
  });
  if (!gl) return null;
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl, alpha: true });
  renderer.setClearColor(0, 0);
  let invalid = false;
  renderer.debug.onShaderError = () => {
    invalid = true;
  };
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.0005, 2500);
  const scene = new THREE.Scene();
  const uniforms = {
    uView: { value: new THREE.Vector2() }, uCover: { value: new THREE.Vector2(1, 1) },
    uCentre: { value: new THREE.Vector2() }, uOrigin: { value: new THREE.Vector2() },
    uDetailSize: { value: new THREE.Vector2() }, uSheet: { value: new THREE.Matrix3() },
    uPrevious: { value: new THREE.Matrix4() }, uGlyph: { value: 0 },
    uFilm: new THREE.Uniform<THREE.VideoFrameTexture | null>(null),
    uPage: new THREE.Uniform<THREE.CanvasTexture | null>(null),
    uDetail: new THREE.Uniform<THREE.CanvasTexture | null>(null),
    uRadius: { value: 0 }, uTime: { value: 0 }, uReturn: { value: 0 }, uOpacity: { value: 0 },
    uFocal: { value: 0 }, uZoom: { value: 0 }, uDots: { value: 0 },
  };
  const plane = new THREE.PlaneGeometry(2, 2);
  const paper = new THREE.Mesh(plane, material('paper', uniforms));
  const gate = new THREE.Mesh(plane, material('gate', uniforms));
  const dots = new THREE.Mesh(new THREE.BufferGeometry(), material('ink', uniforms));
  paper.frustumCulled = gate.frustumCulled = dots.frustumCulled = false;
  paper.renderOrder = -2;
  dots.renderOrder = 1;
  gate.renderOrder = 2;
  const letterMaterial = material('letter', uniforms);
  const word = new THREE.Group();
  scene.add(paper, word, dots, gate);
  const letters = new Map<string, THREE.BufferGeometry>();
  const film = new THREE.VideoFrameTexture();
  let width: number, height: number;
  let anchor: PageAnchor;
  let lettering: string;
  let revision = 0;
  let ready = false;
  let reduced = false;

  function clearLetters() {
    for (const geometry of letters.values()) geometry.dispose();
    word.clear();
    letters.clear();
  }

  function size(ratio: number) {
    const w = Math.ceil(width * ratio);
    const h = Math.ceil(height * ratio);
    if (canvas.width !== w || canvas.height !== h) renderer.setSize(w, h, false);
  }

  function layout(w: number, h: number) {
    width = w;
    height = h;
    const max = renderer.capabilities.maxTextureSize;
    const budget = small ? 1080000 : 2100000;
    const ratio = Math.min(window.devicePixelRatio || 1, Math.sqrt((light ? 660000 : budget) / (w * h)), max / Math.max(w, h));
    size(ratio);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    anchor = findAnchor(w, h, true);
    const density = Math.min(light ? 4 : 6, Math.floor(max / Math.max(...detailSize(w, h))));
    const { page, detail, mask } = capturePage(w, h, ratio, anchor, density);
    uniforms.uView.value.set(w, h);
    uniforms.uDetailSize.value.set(...detailSize(w, h));
    uniforms.uGlyph.value = anchor.height;
    uniforms.uOrigin.value.set(anchor.x, h - anchor.y);
    uniforms.uPage.value?.dispose();
    uniforms.uDetail.value?.dispose();
    uniforms.uPage.value = new THREE.CanvasTexture(page);
    uniforms.uDetail.value = new THREE.CanvasTexture(detail);
    dots.geometry.dispose();
    dots.geometry = grains(inkSeeds(mask, anchor.height));
    const { fontStyle, fontWeight, fontFamily } = anchor.style;
    const key = [fontStyle, fontWeight, fontFamily, ...anchor.letters.map((g) => g.ch + g.width / g.height)].join('/');
    if (lettering === key) return;
    clearLetters();
    for (const g of anchor.letters) {
      if (!letters.has(g.ch)) letters.set(g.ch, solid(glyphBitmap(g.ch, anchor.style), g.width / g.height));
      const mesh = new THREE.Mesh(letters.get(g.ch), letterMaterial);
      mesh.frustumCulled = false;
      word.add(mesh);
    }
    lettering = key;
  }

  function draw(progress: number, returning: boolean, slow = false, warm = false) {
    if (invalid || renderer.getContext().isContextLost()) return false;
    if (slow && !reduced) {
      reduced = true;
      size(canvas.width / width * 0.72);
    }
    const frame = pose(progress, width, height, anchor);
    if (!warm && (!uniforms.uFilm.value || frame.t >= 0.83)) {
      film.setFrame(video);
      uniforms.uFilm.value = film;
      uniforms.uCover.value.set(...cover(width, height, video.videoWidth, video.videoHeight));
    }
    const alpha = opacity(progress);
    uniforms.uTime.value = frame.t;
    uniforms.uReturn.value = returning ? 1 : 0;
    uniforms.uOpacity.value = alpha.letter;
    uniforms.uDots.value = alpha.dots;
    uniforms.uRadius.value = frame.radius;
    uniforms.uCentre.value.set(frame.x, frame.y);
    uniforms.uFocal.value = frame.focal;
    uniforms.uZoom.value = frame.zoom;
    shutter(uniforms.uPrevious.value, progress, width, height, anchor);
    placeLetters(word, anchor, frame, width, height);
    uniforms.uSheet.value.setFromMatrix4(word.matrix);
    dots.position.copy(word.position);
    dots.quaternion.copy(word.quaternion);
    dots.visible = alpha.dots > 0.001;
    word.visible = alpha.letter > 0.001;
    paper.visible = frame.t < 1.55;
    renderer.render(scene, camera);
    return !invalid;
  }

  async function prepare() {
    const id = ++revision;
    ready = false;
    layout(window.innerWidth, window.innerHeight);
    await renderer.compileAsync(scene, camera);
    if (id === revision) ready = draw(0.39, false, false, true);
  }

  function cancel() {
    revision++;
    ready = false;
  }

  function dispose() {
    cancel();
    film.dispose();
    uniforms.uPage.value?.dispose();
    uniforms.uDetail.value?.dispose();
    clearLetters();
    plane.dispose();
    dots.geometry.dispose();
    for (const m of [letterMaterial, paper.material, dots.material, gate.material]) m.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }

  return {
    prepare, draw, cancel, dispose,
    get ready() {
      return ready;
    },
    get anchor() {
      return anchor;
    },
  };
}
