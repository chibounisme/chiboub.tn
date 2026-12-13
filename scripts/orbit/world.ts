import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { createHDRDisplay } from './display.ts';
import lightUrl from './media/irradiance.bin?url';
import modelUrl from './media/archipelago.glb?url';
import portableUrl from './media/portable.glb?url';
import { aim } from './flight.ts';
import { droplets, grid, instances, islands, noiseTextures, placement, refracted, runoff, seaGrid, sun, wavePeriods, whaleParticles, windSpectrum } from './geometry.ts';
import { FPS, LENGTH, resolution, shotAt, shutterOpen, worldTime } from './motion.ts';
import { createWhalePose } from './whale.ts';
import common from './shaders/common.glsl?raw';
import screenVertex from './shaders/screen.vert?raw';
import skyFragment from './shaders/sky.frag?raw';
import surfaceShader from './shaders/surface.glsl?raw';
import rockVertex from './shaders/rock.vert?raw';
import rockFragment from './shaders/rock.frag?raw';
import highlandFragment from './shaders/highland.frag?raw';
import firVertex from './shaders/fir.vert?raw';
import firFragment from './shaders/fir.frag?raw';
import motionVertex from './shaders/shutter.vert?raw';
import motionFragment from './shaders/shutter.frag?raw';
import whaleVertex from './shaders/whale.vert?raw';
import whaleFragment from './shaders/whale.frag?raw';
import surge from './shaders/surge.glsl?raw';
import causticVertex from './shaders/caustics.vert?raw';
import causticFragment from './shaders/caustics.frag?raw';
import foamFragment from './shaders/foam.frag?raw';
import fourier from './shaders/fourier.glsl?raw';
import transformFragment from './shaders/fourier.frag?raw';
import wavesFragment from './shaders/waves.frag?raw';
import oceanVertex from './shaders/ocean.vert?raw';
import oceanFragment from './shaders/ocean.frag?raw';
import cascade from './shaders/cascade.glsl?raw';
import fallsVertex from './shaders/falls.vert?raw';
import fallsFragment from './shaders/falls.frag?raw';
import breach from './shaders/breach.glsl?raw';
import sheetVertex from './shaders/sheet.vert?raw';
import sheetFragment from './shaders/sheet.frag?raw';
import sprayShader from './shaders/spray.glsl?raw';
import runoffVertex from './shaders/runoff.vert?raw';
import sprayVertex from './shaders/spray.vert?raw';
import sprayFragment from './shaders/spray.frag?raw';
import breathVertex from './shaders/breath.vert?raw';
import driftVertex from './shaders/drift.vert?raw';
import driftFragment from './shaders/drift.frag?raw';
import underwater from './shaders/underwater.glsl?raw';
import mistFragment from './shaders/mist.frag?raw';
import resolveFragment from './shaders/resolve.frag?raw';
import lensFragment from './shaders/lens.frag?raw';

const header = 'precision highp float;\nprecision highp int;\nprecision highp sampler2D;\n' + common + '\n';

export async function createWorld(
  canvas: HTMLCanvasElement, signal: AbortSignal, report: (message: string, megabytes?: number, compact?: boolean) => void, fallback = false,
) {
  const context = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  if (!context) return null;
  const compact = fallback || (navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches);
  const stage = 'Loading coast and light';
  let bytes = 0;
  let displayed = 0;
  async function load(url: string) {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error('Scene unavailable');
    if (!response.body || typeof TransformStream === 'undefined') return response.arrayBuffer();
    const progress = new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        bytes += chunk.byteLength;
        const mb = Math.floor(bytes / 1e5) / 10;
        if (mb > displayed) report(stage, displayed = mb, compact);
        controller.enqueue(chunk);
      },
    });
    return new Response(response.body.pipeThrough(progress)).arrayBuffer();
  }
  report(stage);
  const [data, light] = await Promise.all([load(compact ? portableUrl : modelUrl), load(lightUrl)]);
  signal.throwIfAborted();
  report('Preparing the scene');
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  if (fallback) {
    loader.register((parser) => ({
      name: 'CoastTextures',
      loadTexture(index) {
        const { textures, images } = parser.json as {
          textures: { source: number }[];
          images: { extras: { width: number } }[];
        };
        const source = textures[index]!.source;
        const width = images[source]!.extras.width;
        if (width <= 1024 || !(parser.textureLoader instanceof THREE.ImageBitmapLoader)) return null;
        const decoder = new THREE.ImageBitmapLoader().setOptions({ premultiplyAlpha: 'none', resizeWidth: 1024, resizeQuality: 'high' });
        return parser.loadTextureImage(index, source, decoder);
      },
    }));
  }
  const model = await loader.parseAsync(data, '');
  signal.throwIfAborted();
  report('Preparing graphics');
  const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: false });
  renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
    const log = gl.getShaderInfoLog(vertex) || gl.getShaderInfoLog(fragment) || gl.getProgramInfoLog(program);
    throw new Error(log || 'WebGL shader failed to link');
  };
  let world: ReturnType<typeof assemble> | undefined;
  try {
    world = assemble(renderer, model, light, compact, fallback);
    await world.prepare(signal);
    signal.throwIfAborted();
    return world;
  } catch (error) {
    if (world) world.dispose();
    else renderer.dispose();
    throw error;
  }
}

function assemble(renderer: THREE.WebGLRenderer, model: GLTF, light: ArrayBuffer, compact: boolean, fallback: boolean) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.055, 4200);
  const reflected = camera.clone();
  const windowView = new THREE.PerspectiveCamera(78, 1.8, camera.near, camera.far);
  windowView.position.set(15.4, 0.5, -12.7);
  windowView.lookAt(15.624, 0.69, -13.7);
  windowView.layers.enable(3);
  windowView.layers.enable(4);
  windowView.updateMatrixWorld();
  const flip = new THREE.Matrix4().makeScale(1, -1, 1);
  const direction = new THREE.Vector3();
  const { noise, grain } = noiseTextures();
  const textures = new Set<THREE.Texture>([noise, grain]);
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const whale = model.scene.getObjectByName('Humpback') as THREE.SkinnedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  const poseWhale = createWhalePose(model.scene, model.animations[0]!, whale);
  const joints = whale.skeleton.boneMatrices!;
  const hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  let display: Awaited<ReturnType<typeof createHDRDisplay>>;
  const settings = {
    type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType,
    minFilter: THREE.LinearMipmapLinearFilter,
    generateMipmaps: true,
  };
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const maxDimension = Math.min(renderer.capabilities.maxTextureSize, gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number,
    ...gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array);
  const anisotropy = renderer.capabilities.getMaxAnisotropy() || 1;
  const counts = (format: number) =>
    (gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES) as Int32Array | null) ?? new Int32Array();
  const supported = counts(hdr ? gl.RGBA16F : gl.RGBA8);
  const depthSamples = counts(gl.DEPTH_COMPONENT24);
  const samples = compact ? 0 : Math.max(0, ...supported.filter((n) => n > 1 && n <= 4 && depthSamples.includes(n)));
  const frame = new THREE.WebGLRenderTarget(1, 1, {
    type: settings.type, samples, depthTexture: new THREE.DepthTexture(1, 1),
  });
  const developed = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  let resolved = new THREE.WebGLRenderTarget(1, 1, { ...settings, depthBuffer: false });
  let prior = resolved.clone();
  const mist = new THREE.WebGLRenderTarget(1, 1, { type: settings.type, depthBuffer: false });
  const previousVP = new THREE.Matrix4();
  const jitter = [[1, -3], [-3, 3], [5, -7], [-5, -1], [3, 5], [-1, -5], [7, 1], [-7, 7]] as const;
  let lastFrame = -1;
  const spectrum = windSpectrum();
  textures.add(spectrum);
  const sizeFFT = spectrum.image.width;
  const ping = new THREE.WebGLRenderTarget(sizeFFT, 2 * sizeFFT, {
    type: settings.type, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
  });
  const pong = ping.clone();
  const ripples = new THREE.WebGLRenderTarget(sizeFFT, sizeFFT, {
    ...settings, count: 3, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false, anisotropy,
  });
  const caustics = new THREE.WebGLRenderTarget(512, 512, {
    format: THREE.RedFormat, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
    minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true,
  });
  const foam = new THREE.WebGLRenderTarget(1024, 1024, {
    wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false,
    minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy,
  });
  const mirror = new THREE.WebGLRenderTarget(1, 1, settings);
  const transmission = new THREE.WebGLRenderTarget(1, 1, { ...settings, depthTexture: new THREE.DepthTexture(1, 1) });
  const size = Math.min(compact ? 2048 : 4096, maxDimension);
  const depth = new THREE.DepthTexture(size, size);
  depth.compareFunction = THREE.LessEqualCompare;
  depth.magFilter = depth.minFilter = THREE.LinearFilter;
  const shadow = new THREE.WebGLRenderTarget(size, size, { depthTexture: depth, format: THREE.RedFormat });
  const animalLight = new THREE.OrthographicCamera(-8.6, 8.6, 8.6, -8.6, 1, 40);
  animalLight.layers.set(2);
  const dynamicSize = fallback ? 1024 : 2048;
  const animalDepth = new THREE.DepthTexture(dynamicSize, dynamicSize);
  animalDepth.compareFunction = THREE.LessEqualCompare;
  animalDepth.magFilter = animalDepth.minFilter = THREE.LinearFilter;
  const dynamicShadow = new THREE.WebGLRenderTarget(dynamicSize, dynamicSize, {
    depthTexture: animalDepth, format: THREE.RedFormat,
  });

  function asset(name: string) {
    return model.scene.getObjectByName(name) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  }

  function texture(map: THREE.Texture) {
    map.colorSpace = THREE.NoColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = anisotropy;
    if (typeof ImageBitmap !== 'undefined' && map.image instanceof ImageBitmap) {
      const image = map.image;
      map.onUpdate = () => image.close();
    }
    textures.add(map);
    return map;
  }

  const islandVertices = islands.reduce((count, name) => {
    const mesh = asset(name);
    return count + mesh.geometry.attributes.position!.count * (mesh.userData.instances as number[][]).length;
  }, 0);
  const atlasWidth = 1024;
  const rows = Math.ceil(islandVertices / atlasWidth);
  const atlas = new Uint8Array(rows * atlasWidth * 4);
  const offset = islandVertices * 4;
  atlas.set(new Uint8Array(light, 0, offset));
  const cliffLight = new THREE.DataTexture(atlas, atlasWidth, rows);
  cliffLight.needsUpdate = true;
  textures.add(cliffLight);
  const { width, height, depth: slices, pitch, centerZ } = grid;
  if (light.byteLength !== offset + width * height * slices * 6 * 4) throw new Error('Invalid scene lighting');
  const probes = new THREE.Data3DTexture(new Uint8Array(light, offset), width, height * 6, slices);
  probes.minFilter = probes.magFilter = THREE.LinearFilter;
  probes.needsUpdate = true;
  textures.add(probes);

  const sky = asset('Sky');
  const panorama = texture(sky.material.map!);
  panorama.wrapT = THREE.ClampToEdgeWrapping;
  const stone = asset('Stack').material;
  const uniforms = {
    shot: { value: 0 }, t: { value: 0 }, sprayShutter: { value: 0 },
    causticMap: { value: caustics.texture }, foamMap: { value: foam.texture }, focal: { value: 0 },
    spectrum: { value: spectrum }, wavePeriods: { value: wavePeriods }, field: { value: pong.texture }, span: { value: 0 },
    displacement: { value: ripples.textures[0] }, chopMap: { value: ripples.textures[1] }, slopes: { value: ripples.textures[2] },
    vp: { value: new THREE.Matrix4() }, invVP: { value: new THREE.Matrix4() },
    eye: { value: new THREE.Vector3() }, lightDir: { value: sun },
    noiseField: { value: noise }, cliffLight: { value: cliffLight }, probes: { value: probes }, probeGrid: { value: new THREE.Vector2(pitch, centerZ) },
    strata: { value: texture(stone.map!) }, fissures: { value: texture(stone.normalMap!) },
    panorama: { value: panorama }, lightVP: { value: new THREE.Matrix4() }, shadowDepth: { value: depth },
    windowVP: { value: new THREE.Matrix4() },
    transmissionPass: { value: 0 }, transmissionDepth: { value: transmission.depthTexture },
    mirrorPass: { value: 0 }, mirrorVP: { value: new THREE.Matrix4() }, mirror: { value: mirror.texture },
    coast: { value: texture(sky.material.normalMap!) }, transmission: { value: transmission.texture },
    animalVP: { value: new THREE.Matrix4() }, animalDepth: { value: animalDepth },
    joints: { value: joints }, openJoints: { value: joints.slice() },
    grain: { value: grain }, pigment: { value: texture(whale.material.map!) },
    relief: { value: texture(whale.material.normalMap!) },
    currentFrame: { value: frame.texture }, priorFrame: { value: prior.texture },
    sceneMap: { value: resolved.texture },
    sceneDepth: { value: frame.depthTexture }, scattering: { value: mist.texture },
    jitterUV: { value: new THREE.Vector2() }, historyWeight: { value: 0 }, reproject: { value: new THREE.Matrix4() },
    clipRange: { value: new THREE.Vector2(camera.near, camera.near / camera.far) },
    grainFrame: { value: 0 }, paperWhite: { value: 1 },
    viewSize: { value: new THREE.Vector2() }, reduced: { value: false },
  };

  function shader(vertex: string, fragment: string, options: THREE.ShaderMaterialParameters = {}) {
    const material = new THREE.RawShaderMaterial({
      vertexShader: header + vertex, fragmentShader: header + fragment,
      glslVersion: THREE.GLSL3, uniforms, side: THREE.DoubleSide, ...options,
    });
    material.forceSinglePass = true;
    materials.add(material);
    return material;
  }

  function add<T extends THREE.Mesh | THREE.Points | THREE.LineSegments>(object: T, layer = 0) {
    geometries.add(object.geometry);
    object.layers.set(layer);
    object.frustumCulled = false;
    scene.add(object);
    return object;
  }

  const backdrop = { depthTest: false, depthWrite: false };
  const alpha = { transparent: true, depthWrite: false };
  const skyDome = add(new THREE.Mesh(sky.geometry, shader(screenVertex, skyFragment, { depthWrite: false })));
  skyDome.renderOrder = 3;
  function screen(fragment: string, vertex = screenVertex) {
    const pass = new THREE.Mesh(sky.geometry, shader(vertex, fragment, backdrop));
    geometries.add(pass.geometry);
    pass.frustumCulled = false;
    return pass;
  }
  const bubbles = screen(foamFragment);
  const quad = 'in vec3 position; void main(){ gl_Position=vec4(position.xy,0.,1.); }';
  const transform = screen(fourier + transformFragment, quad);
  const waves = screen(fourier + wavesFragment, quad);
  if (!hdr) transform.material.defines.PACKED = waves.material.defines.PACKED = 1;

  function simulateWaves() {
    uniforms.span.value = 0;
    uniforms.field.value = pong.texture;
    renderer.setRenderTarget(ping);
    renderer.render(transform, camera);
    let input = ping;
    for (const axis of [1, -1]) {
      for (let span = 4; span <= sizeFFT; span *= 4) {
        uniforms.span.value = axis * span;
        uniforms.field.value = input.texture;
        input = input === ping ? pong : ping;
        renderer.setRenderTarget(input);
        renderer.render(transform, camera);
      }
    }
    uniforms.field.value = input.texture;
    renderer.setRenderTarget(ripples);
    renderer.render(waves, camera);
  }
  const rays = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.25, 384, 384), shader(surge + causticVertex, causticFragment, {
    ...backdrop, transparent: true, blending: THREE.AdditiveBlending,
  }));
  rays.frustumCulled = false;
  geometries.add(rays.geometry);
  const volume = screen(mistFragment);
  const resolve = screen(resolveFragment);
  const lens = screen(lensFragment);
  if (!hdr) skyDome.material.defines.PACKED = lens.material.defines.PACKED = 1;
  const texel = new THREE.Vector2();
  const finish = new THREE.Mesh(sky.geometry, new THREE.ShaderMaterial({
    ...backdrop, ...FXAAShader,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = .5 + .5 * position.xy; gl_Position = vec4(position.xy, 0., 1.); }',
    uniforms: { tDiffuse: { value: developed.texture }, resolution: { value: texel } },
  }));
  finish.frustumCulled = false;
  materials.add(finish.material);

  let base = 0;
  const cliffs = [...islands, 'Fir'].map((name) => {
    const rock = asset(name);
    const { instances: placements, reflected = placements.length } = rock.userData as {
      instances: number[][]; reflected?: number;
    };
    const fir = name === 'Fir';
    const surface = {
      ...uniforms, diffuseMap: { value: texture(rock.material.map!) }, normalMap: { value: texture(rock.material.normalMap!) },
    };
    const material = fir
      ? shader(firVertex, surfaceShader + firFragment, {
          alphaToCoverage: samples > 0,
          defines: { LEAF_CUTOFF: samples ? 0.04 : 0.5 },
          uniforms: { ...surface, needles: { value: texture(rock.material.emissiveMap!) } },
        })
      : shader(rockVertex, name === 'Island' ? highlandFragment : surfaceShader + rockFragment, { uniforms: {
          ...surface, weatherMap: { value: texture(rock.material.roughnessMap!) }, scanned: { value: rock.material !== stone },
        } });
    const field = add(new THREE.InstancedMesh(rock.geometry, material, placements.length), fir ? 3 : 0);
    const offsets = new THREE.InstancedBufferAttribute(new Float32Array(placements.length), 1);
    if (!fir) rock.geometry.setAttribute('lightOffset', offsets);
    field.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    rock.geometry.computeBoundingSphere();
    const parts = placements.map((row, i) => {
      const matrix = placement(row);
      field.setMatrixAt(i, matrix);
      const start = base;
      if (!fir) base += rock.geometry.attributes.position!.count;
      return { matrix, start, bounds: rock.geometry.boundingSphere!.clone().applyMatrix4(matrix) };
    });
    return { field, parts, offsets, reflected, count: 0 };
  });

  function cacheShadows() {
    const light = new THREE.OrthographicCamera(-112, 112, 103, -57, 1, 700);
    const center = new THREE.Vector3(0, 0, 20);
    light.position.copy(center).addScaledVector(sun, 380);
    light.lookAt(center);
    light.updateMatrixWorld();
    uniforms.lightVP.value.multiplyMatrices(light.projectionMatrix, light.matrixWorldInverse);
    const caster = new THREE.MeshDepthMaterial({ colorWrite: false, side: THREE.DoubleSide });
    skyDome.visible = false;
    scene.overrideMaterial = caster;
    renderer.setRenderTarget(shadow);
    renderer.render(scene, light);
    const foliage = new THREE.MeshDepthMaterial({
      alphaMap: asset('Fir').material.map, alphaTest: 0.36, side: THREE.DoubleSide, colorWrite: false,
    });
    light.layers.set(3);
    scene.overrideMaterial = foliage;
    renderer.autoClear = false;
    renderer.render(scene, light);
    renderer.autoClear = true;
    foliage.dispose();
    scene.overrideMaterial = null;
    skyDome.visible = true;
    caster.dispose();
  }
  add(new THREE.Mesh(whale.geometry, shader(surge + whaleVertex, whaleFragment)), 2);
  const velocity = new THREE.Mesh(whale.geometry, shader(motionVertex, motionFragment));
  velocity.frustumCulled = false;
  const silhouette = shader(surge + whaleVertex, 'void main(){}', { colorWrite: false });
  function castWhaleShadow(shot: number) {
    const center = direction.setFromMatrixPosition(whale.skeleton.bones[0]!.matrixWorld);
    animalLight.position.copy(center).addScaledVector(shot === 0 || shot === 2 ? sun : refracted, 20);
    animalLight.lookAt(center);
    animalLight.updateMatrixWorld();
    uniforms.animalVP.value.multiplyMatrices(animalLight.projectionMatrix, animalLight.matrixWorldInverse);
    uniforms.vp.value.copy(uniforms.animalVP.value);
    scene.overrideMaterial = silhouette;
    renderer.setRenderTarget(dynamicShadow);
    renderer.render(scene, animalLight);
    scene.overrideMaterial = null;
    project(camera);
  }
  const outlets = sky.userData.falls as [number, number, number, number, number, number][];
  const pools = new Float32Array(outlets.length * 4);
  const streams = outlets.map(([x, y, z, dx, width, dz], i) => {
    const reach = 1.95 * Math.sqrt(y / 4.905) + 0.13;
    const px = x + dx * reach + 1.06;
    const pz = z + dz * reach + 0.32;
    pools.set([px, pz, width * dx, width * dz], i * 4);
    return [x, y, z, px, width, pz];
  });
  const surface = shader(surge + oceanVertex, underwater + oceanFragment, {
    defines: { CASCADES: streams.length },
    uniforms: { ...uniforms, pools: { value: pools } },
  });
  const ocean = add(new THREE.Mesh(seaGrid(440), surface), 1);
  ocean.renderOrder = 2;

  const stream = new THREE.PlaneGeometry(1, 1, 24, 48);
  const falls = add(new THREE.Mesh(
    instances(stream, streams, 'origin', 'pool'),
    shader(surge + cascade + fallsVertex, cascade + fallsFragment, { ...alpha, side: THREE.FrontSide }),
  ), 4);
  const spume = add(new THREE.Points(
    instances(droplets(5120), streams, 'origin', 'pool'),
    shader(surge + cascade + sprayShader + fallsVertex, sprayFragment, { ...alpha, defines: { DROPS: 1 } }),
  ), 1);
  const { plume, particles } = whaleParticles(whale, poseWhale);
  const breath = add(new THREE.Points(plume, shader(sprayShader + breathVertex, sprayFragment, alpha)), 1);
  const drift = add(new THREE.Points(particles, shader(driftVertex, driftFragment, alpha)), 1);
  const sheet = add(new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1, 768, 116), shader(surge + breach + sheetVertex, sheetFragment, alpha),
  ), 1);
  const spray = add(new THREE.Points(droplets(336000), shader(surge + breach + sprayShader + sprayVertex, sprayFragment, alpha)), 1);
  const { drops, filaments } = runoff(whale, poseWhale);
  const runoffSpray = add(new THREE.Points(drops, shader(sprayShader + runoffVertex, sprayFragment, alpha)), 1);
  const rivulets = add(new THREE.LineSegments(filaments, shader(
    sprayShader + runoffVertex, 'in vec4 light; out vec4 frag; void main(){frag=light;}',
    { ...alpha, defines: { STREAMS: 1 } },
  )), 1);

  const frustum = new THREE.Frustum();
  const mirrorFrustum = new THREE.Frustum();
  function coast(submerged: boolean) {
    frustum.setFromProjectionMatrix(submerged ? uniforms.windowVP.value : uniforms.vp.value);
    mirrorFrustum.setFromProjectionMatrix(uniforms.mirrorVP.value);
    for (const group of cliffs) {
      const { field, parts, offsets, reflected } = group;
      field.visible = true;
      // The largest rocks come first, so both passes share one matrix upload.
      group.count = field.count = 0;
      for (let i = 0; i < parts.length; i++) {
        const { bounds, matrix, start } = parts[i]!;
        if (!frustum.intersectsSphere(bounds) && (submerged || i >= reflected || !mirrorFrustum.intersectsSphere(bounds))) continue;
        offsets.setX(group.count, start);
        field.setMatrixAt(group.count++, matrix);
        if (submerged || i < reflected) field.count++;
      }
      offsets.needsUpdate = field.instanceMatrix.needsUpdate = true;
    }
  }

  function project(view: THREE.PerspectiveCamera) {
    uniforms.eye.value.copy(view.position);
    uniforms.vp.value.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse);
    uniforms.invVP.value.copy(view.matrixWorld).setPosition(0, 0, 0).multiply(view.projectionMatrixInverse);
  }

  function animate(seconds: number, aspect: number, reduced: boolean, resized: boolean) {
    const shot = shotAt(seconds);
    const time = worldTime(seconds);
    const delta = seconds - lastFrame;
    const continuous = !resized && uniforms.shot.value === shot && uniforms.reduced.value === reduced &&
      lastFrame >= 0 && seconds < LENGTH && delta > 0 && delta < 0.1;
    lastFrame = seconds;
    uniforms.historyWeight.value = continuous ? Math.exp(-18 * delta) : 0;
    uniforms.shot.value = shot;
    uniforms.t.value = time;
    const opened = worldTime(shutterOpen(seconds));
    uniforms.sprayShutter.value = reduced ? 0 : time - opened;
    uniforms.grainFrame.value = reduced ? 0 : Math.round(seconds * FPS);
    uniforms.viewSize.value.set(frame.width, frame.height);
    uniforms.reduced.value = reduced;
    if (shot === 3 && !reduced) {
      poseWhale(opened);
      uniforms.openJoints.value.set(joints);
    }
    poseWhale(time);
    breath.visible = shot === 0;
    drift.visible = shot === 3;
    runoffSpray.visible = rivulets.visible = shot === 0 || shot === 2;
    sheet.visible = spray.visible = shot === 2;
    falls.visible = spume.visible = shot !== 3;
    aim(camera, seconds, aspect, reduced);
    uniforms.reproject.value.copy(previousVP).multiply(camera.matrixWorld).multiply(camera.projectionMatrixInverse);
    previousVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    uniforms.jitterUV.value.set(0, 0);
    if (continuous && !reduced) {
      const [x, y] = jitter[uniforms.grainFrame.value % jitter.length]!;
      uniforms.jitterUV.value.set(x / (16 * frame.width), y / (16 * frame.height));
      camera.projectionMatrix.elements[8] += x / (8 * frame.width);
      camera.projectionMatrix.elements[9] += y / (8 * frame.height);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    }
    project(camera);
    uniforms.focal.value = frame.height * camera.projectionMatrix.elements[5] * 0.5;
  }

  function draw(width: number, height: number, seconds: number, supersampling: number, reduced: boolean) {
    const dpr = window.devicePixelRatio || 1;
    const [w, h] = resolution(width, height, dpr, supersampling, maxDimension);
    const outWidth = Math.min(w, Math.max(1, Math.round(width * dpr)));
    const outHeight = Math.min(h, Math.max(1, Math.round(height * dpr)));
    if (renderer.domElement.width !== outWidth || renderer.domElement.height !== outHeight) {
      renderer.setSize(outWidth, outHeight, false);
    }
    const resized = frame.width !== w || frame.height !== h;
    if (resized) {
      for (const target of [frame, resolved, prior, developed]) target.setSize(w, h);
      renderer.initRenderTarget(frame);
      texel.set(1 / w, 1 / h);
      for (const target of [mist, mirror, transmission]) target.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
    }
    animate(seconds, width / height, reduced, resized);
    renderShot(uniforms.shot.value);
    present();
    if (resized && gl.getError() !== gl.NO_ERROR) throw new Error('Could not resize the scene');
  }

  function present() {
    uniforms.paperWhite.value = display?.white ?? 1;
    renderer.setRenderTarget(developed);
    renderer.render(lens, camera);
    renderer.setRenderTarget(null);
    renderer.render(finish, camera);
    display?.present();
  }

  function renderShot(shot: number) {
    simulateWaves();
    castWhaleShadow(shot);
    renderer.setRenderTarget(caustics);
    renderer.render(rays, camera);
    if (shot === 3) {
      // Reuse the transmission target for the coast visible through Snell's window.
      project(windowView);
      uniforms.windowVP.value.copy(uniforms.vp.value);
      coast(true);
      uniforms.mirrorPass.value = 1;
      renderer.setRenderTarget(transmission);
      renderer.render(scene, windowView);
      uniforms.mirrorPass.value = 0;
      project(camera);
      for (const { field } of cliffs) field.visible = false;
    } else {
      camera.layers.set(2);
      // Low lenses need more of the submerged animal below the direct frame.
      const center = camera.projectionMatrix.elements[9];
      camera.projectionMatrix.elements[9] -= shot === 1 ? 0.42 : 0.78;
      uniforms.windowVP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      uniforms.vp.value.copy(uniforms.windowVP.value);
      uniforms.transmissionPass.value = 1;
      renderer.setRenderTarget(transmission);
      renderer.render(scene, camera);
      uniforms.transmissionPass.value = 0;
      camera.projectionMatrix.elements[9] = center;
      project(camera);
      reflected.fov = camera.fov + 18;
      reflected.aspect = camera.aspect;
      reflected.updateProjectionMatrix();
      reflected.matrix.multiplyMatrices(flip, camera.matrixWorld).multiply(flip);
      reflected.matrix.decompose(reflected.position, reflected.quaternion, reflected.scale);
      reflected.updateMatrixWorld();
      reflected.layers.enable(2);
      reflected.layers.enable(3);
      reflected.layers.enable(4);
      uniforms.mirrorVP.value.multiplyMatrices(reflected.projectionMatrix, reflected.matrixWorldInverse);
      coast(false);
      project(reflected);
      uniforms.mirrorPass.value = 1;
      renderer.setRenderTarget(mirror);
      renderer.render(scene, reflected);
      uniforms.mirrorPass.value = 0;
      project(camera);
      for (const { field, count } of cliffs) field.count = count;
    }
    camera.layers.enableAll();
    renderer.setRenderTarget(frame);
    renderer.render(scene, camera);
    if (shot === 3 && !uniforms.reduced.value) {
      // The underwater view leaves the reflection target free for motion vectors.
      renderer.setRenderTarget(mirror);
      renderer.render(velocity, camera);
    }
    renderer.setRenderTarget(mist);
    renderer.render(volume, camera);
    [resolved, prior] = [prior, resolved];
    uniforms.priorFrame.value = prior.texture;
    uniforms.sceneMap.value = resolved.texture;
    renderer.setRenderTarget(resolved);
    renderer.render(resolve, camera);
  }

  function dispose() {
    display?.dispose();
    poseWhale.dispose();
    for (const { field } of cliffs) field.dispose();
    for (const resource of [...materials, ...geometries, ...textures, frame, developed, resolved, prior,
      ping, pong, ripples, foam, caustics, mirror, transmission, shadow, dynamicShadow, mist]) resource.dispose();
    for (const texture of textures) {
      if (typeof ImageBitmap !== 'undefined' && texture.image instanceof ImageBitmap) texture.image.close();
    }
    renderer.dispose();
  }

  async function prepare(signal: AbortSignal) {
    renderer.setClearColor(0, 0);
    cacheShadows();
    renderer.initRenderTarget(dynamicShadow);
    camera.layers.enableAll();
    await Promise.all([scene, velocity, bubbles, transform, waves, rays, volume, resolve, lens, finish]
      .map((pass) => renderer.compileAsync(pass, camera)));
    renderer.setRenderTarget(foam);
    renderer.render(bubbles, camera);
    for (const seconds of [2.4, 11.7, 15.5, 18.7, 29]) {
      signal.throwIfAborted();
      draw(192, 108, seconds, 1, false);
    }
    if (hdr && !fallback && !signal.aborted) {
      display = await createHDRDisplay(renderer.domElement, () => {
        display = undefined;
        if (!signal.aborted && !gl.isContextLost()) present();
      }).catch(() => undefined);
    }
  }

  async function prime(width: number, height: number, supersampling: number, reduced: boolean, signal: AbortSignal) {
    signal.throwIfAborted();
    draw(width, height, 0, supersampling, reduced);
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!fence) throw new Error('Could not prepare the first frame');
    gl.flush();
    try {
      let status = gl.clientWaitSync(fence, 0, 0);
      while (status === gl.TIMEOUT_EXPIRED) {
        await new Promise(requestAnimationFrame);
        signal.throwIfAborted();
        status = gl.clientWaitSync(fence, 0, 0);
      }
      if (status === gl.WAIT_FAILED || gl.isContextLost() || gl.getError() !== gl.NO_ERROR) {
        throw new Error('Could not render the first frame');
      }
    } finally {
      gl.deleteSync(fence);
    }
  }

  return { draw, dispose, prepare, prime };
}
