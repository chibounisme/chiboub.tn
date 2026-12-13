import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { createHDRDisplay } from './display.ts';
import lightUrl from './media/irradiance.bin?url';
import modelUrl from './media/archipelago.glb?url';
import { aim, breachOffset, guide, sprayTime, waveTime, worldTime } from './flight.ts';
import {
  droplets, flock, grid, instances, islands, jellyfish, landmarks, noiseTextures, placement, runoff, school, seaGrid, sun, trail,
  wavePeriods, windSpectrum,
} from './geometry.ts';
import { ease, eclipseAmount, FPS, orbitTime, resolution } from './motion.ts';
import common from './shaders/common.glsl?raw';
import screenVertex from './shaders/screen.vert?raw';
import skyFragment from './shaders/sky.frag?raw';
import surfaceShader from './shaders/surface.glsl?raw';
import rockVertex from './shaders/rock.vert?raw';
import rockFragment from './shaders/rock.frag?raw';
import firVertex from './shaders/fir.vert?raw';
import firFragment from './shaders/fir.frag?raw';
import towerVertex from './shaders/tower.vert?raw';
import towerFragment from './shaders/tower.frag?raw';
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
import wildlifeVertex from './shaders/wildlife.vert?raw';
import wildlifeFragment from './shaders/wildlife.frag?raw';
import medusaVertex from './shaders/medusa.vert?raw';
import medusaFragment from './shaders/medusa.frag?raw';
import trailVertex from './shaders/trail.vert?raw';
import trailFragment from './shaders/trail.frag?raw';
import breach from './shaders/breach.glsl?raw';
import sheetVertex from './shaders/sheet.vert?raw';
import sheetFragment from './shaders/sheet.frag?raw';
import sprayShader from './shaders/spray.glsl?raw';
import runoffVertex from './shaders/runoff.vert?raw';
import sprayVertex from './shaders/spray.vert?raw';
import sprayFragment from './shaders/spray.frag?raw';
import eclipseShader from './shaders/eclipse.glsl?raw';
import mistFragment from './shaders/mist.frag?raw';
import resolveFragment from './shaders/resolve.frag?raw';
import meterFragment from './shaders/meter.frag?raw';
import lensFragment from './shaders/lens.frag?raw';

const header = 'precision highp float;\nprecision highp int;\nprecision highp sampler2D;\n' + common + '\n';

export async function createWorld(
  canvas: HTMLCanvasElement, signal: AbortSignal, report: (message: string, megabytes?: number) => void,
) {
  // Multisample the HDR target. The canvas receives a single full-screen triangle.
  const context = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  if (!context) return null;
  const stage = 'Loading islands and light';
  let bytes = 0;
  let displayed = 0;
  async function load(url: string) {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error('Scene unavailable');
    if (!response.body || typeof TransformStream === 'undefined') return response.arrayBuffer();
    const progress = new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        bytes += chunk.byteLength;
        const mb = Math.floor(bytes / 1e6);
        if (mb > displayed) report(stage, displayed = mb);
        controller.enqueue(chunk);
      },
    });
    return new Response(response.body.pipeThrough(progress)).arrayBuffer();
  }
  report(stage);
  const [data, light] = await Promise.all([load(modelUrl), load(lightUrl)]);
  signal.throwIfAborted();
  report('Building the scene');
  const model = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(data, '');
  signal.throwIfAborted();
  const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: false });
  renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
    const log = gl.getShaderInfoLog(vertex) || gl.getShaderInfoLog(fragment) || gl.getProgramInfoLog(program);
    throw new Error(log || 'WebGL shader failed to link');
  };
  let world: ReturnType<typeof assemble> | undefined;
  try {
    world = assemble(renderer, model, light);
    report('Preparing the first frame');
    await world.prepare(context, signal);
    signal.throwIfAborted();
    return world;
  } catch (error) {
    if (world) world.dispose();
    else renderer.dispose();
    throw error;
  }
}

function assemble(renderer: THREE.WebGLRenderer, model: GLTF, light: ArrayBuffer) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.055, 4200);
  const reflected = camera.clone();
  const shutter = camera.clone();
  const look = new THREE.Vector2();
  const flip = new THREE.Matrix4().makeScale(1, -1, 1);
  const direction = new THREE.Vector3();
  const eyeFrame = new THREE.Matrix4();
  const { noise, grain } = noiseTextures();
  const textures = new Set<THREE.Texture>([noise, grain]);
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const mixer = new THREE.AnimationMixer(model.scene);
  const motion = mixer.clipAction(model.animations[0]!).play();
  const whale = model.scene.getObjectByName('Humpback') as THREE.SkinnedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  const head = whale.skeleton.bones[1]!;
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
  const samples = Math.max(0, ...supported.filter((n) => n > 1 && depthSamples.includes(n)));
  const frame = new THREE.WebGLRenderTarget(1, 1, {
    type: settings.type, samples, depthTexture: new THREE.DepthTexture(1, 1),
  });
  const developed = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  let resolved = new THREE.WebGLRenderTarget(1, 1, { ...settings, depthBuffer: false });
  let prior = resolved.clone();
  let exposure = new THREE.WebGLRenderTarget(1, 1, { type: settings.type, depthBuffer: false });
  let priorExposure = exposure.clone();
  let mist = new THREE.WebGLRenderTarget(1, 1, { type: settings.type, depthBuffer: false });
  let history = mist.clone();
  const previousVP = new THREE.Matrix4();
  const jitter = [[1, -3], [-3, 3], [5, -7], [-5, -1], [3, 5], [-1, -5], [7, 1], [-7, 7]] as const;
  let sample = 0;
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
  const transmission = new THREE.WebGLRenderTarget(1, 1, settings);
  const size = Math.min(4096, maxDimension);
  const depth = new THREE.DepthTexture(size, size);
  depth.compareFunction = THREE.LessEqualCompare;
  depth.magFilter = depth.minFilter = THREE.LinearFilter;
  const shadow = new THREE.WebGLRenderTarget(size, size, { depthTexture: depth, format: THREE.RedFormat });
  const animalLight = new THREE.OrthographicCamera(-8.6, 8.6, 8.6, -8.6, 1, 40);
  animalLight.layers.set(2);
  const refracted = new THREE.Vector3(sun.x / 1.333, 0, sun.z / 1.333);
  refracted.y = Math.sqrt(1 - refracted.lengthSq());
  const dynamicSize = 2048;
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

  let offset = 0;
  for (const name of landmarks) {
    const geometry = asset(name).geometry;
    const bytes = geometry.attributes.position!.count * 4;
    geometry.setAttribute('baked', new THREE.BufferAttribute(new Uint8Array(light, offset, bytes), 4, true));
    offset += bytes;
  }
  const islandVertices = islands.reduce((count, name) => {
    const mesh = asset(name);
    return count + mesh.geometry.attributes.position!.count * (mesh.userData.instances as number[][]).length;
  }, 0);
  const atlasWidth = 1024;
  const rows = Math.ceil(islandVertices / atlasWidth);
  const atlas = new Uint8Array(rows * atlasWidth * 4);
  atlas.set(new Uint8Array(light, offset, islandVertices * 4));
  offset += islandVertices * 4;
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
  const swarm = sky.userData.swarm as number[][];
  const lastJelly = swarm.at(-1)!;

  const eclipse = asset('Eclipse');
  const stone = asset('Island').material;
  const trailLength = 7200;
  const uniforms = {
    t: { value: 0 }, swellTime: { value: 0 }, sprayTime: { value: 0 }, sprayShutter: { value: new THREE.Vector3() },
    causticMap: { value: caustics.texture }, foamMap: { value: foam.texture }, flash: { value: 0 }, focal: { value: 0 },
    spectrum: { value: spectrum }, wavePeriods: { value: wavePeriods }, field: { value: pong.texture }, span: { value: 0 },
    displacement: { value: ripples.textures[0] }, chopMap: { value: ripples.textures[1] }, slopes: { value: ripples.textures[2] },
    vp: { value: new THREE.Matrix4() }, invVP: { value: new THREE.Matrix4() },
    eye: { value: new THREE.Vector3() }, lightDir: { value: sun }, guide: { value: new THREE.Vector3() },
    noiseField: { value: noise }, cliffLight: { value: cliffLight }, probes: { value: probes }, probeGrid: { value: new THREE.Vector2(pitch, centerZ) },
    strata: { value: texture(stone.map!) }, fissures: { value: texture(stone.normalMap!) },
    panorama: { value: texture(sky.material.map!) }, lightVP: { value: new THREE.Matrix4() }, shadowDepth: { value: depth },
    bands: { value: texture(sky.material.emissiveMap!) }, discharge: { value: texture(sky.material.roughnessMap!) },
    mirrorPass: { value: 0 }, mirrorVP: { value: new THREE.Matrix4() }, mirror: { value: mirror.texture },
    coast: { value: texture(sky.material.normalMap!) }, transmission: { value: transmission.texture },
    animalVP: { value: new THREE.Matrix4() }, animalDepth: { value: animalDepth },
    swimmer: { value: false }, swimDepth: { value: 0 },
    joints: { value: whale.skeleton.boneMatrices }, corneaRay: { value: new THREE.Vector3() },
    grain: { value: grain }, pigment: { value: texture(whale.material.map!) },
    clouds: { value: texture(eclipse.material.map!) }, galaxy: { value: texture(eclipse.material.emissiveMap!) },
    relief: { value: texture(whale.material.normalMap!) }, trailLength: { value: trailLength },
    currentFrame: { value: frame.texture }, priorFrame: { value: prior.texture },
    exposure: { value: exposure.texture }, priorExposure: { value: priorExposure.texture }, frameTime: { value: 0 },
    sceneMap: { value: resolved.texture }, sunUV: { value: new THREE.Vector2() },
    lastBody: { value: new THREE.Vector4().fromArray(lastJelly) },
    lastDrift: { value: new THREE.Vector4().fromArray(lastJelly, 4) },
    sceneDepth: { value: frame.depthTexture }, scattering: { value: mist.texture },
    history: { value: history.texture }, historyWeight: { value: 0 }, reproject: { value: new THREE.Matrix4() },
    clipRange: { value: new THREE.Vector2(camera.near, camera.near / camera.far) },
    shutterVP: { value: new THREE.Matrix4() }, focusDistance: { value: 0 }, grainFrame: { value: 0 },
    paperWhite: { value: 1 }, fadeIn: { value: 0 },
    viewSize: { value: new THREE.Vector2() }, crossing: { value: 0 }, eclipse: { value: 0 }, reduced: { value: false },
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
  const skyDome = add(new THREE.Mesh(sky.geometry, shader(surge + screenVertex, skyFragment, { depthWrite: false })));
  skyDome.renderOrder = 3;
  function screen(fragment: string, vertex = surge + screenVertex) {
    const pass = new THREE.Mesh(eclipse.geometry, shader(vertex, fragment, backdrop));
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
  const rays = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.25, 384, 384), shader(causticVertex, causticFragment, {
    ...backdrop, transparent: true, blending: THREE.AdditiveBlending,
  }));
  rays.frustumCulled = false;
  geometries.add(rays.geometry);
  const volume = screen(mistFragment);
  const resolve = screen(resolveFragment);
  const meter = screen(meterFragment);
  const lens = screen(eclipseShader + lensFragment);
  const texel = new THREE.Vector2();
  const finish = new THREE.Mesh(eclipse.geometry, new THREE.ShaderMaterial({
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
      : shader(rockVertex, surfaceShader + rockFragment, { uniforms: {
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

  const alloy = asset('Beacon').material;
  const masonry = asset('Arch').material;
  const brass = shader(towerVertex, surfaceShader + towerFragment, { uniforms: {
    ...uniforms, diffuseMap: { value: texture(alloy.map!) }, normalMap: { value: texture(alloy.normalMap!) },
    corrosion: { value: texture(alloy.roughnessMap!) }, brick: { value: texture(masonry.map!) },
    brickNormal: { value: texture(masonry.normalMap!) }, brickWeather: { value: texture(masonry.roughnessMap!) },
  } });
  function landmark(name: string) {
    const part = asset(name);
    const mesh = add(new THREE.Mesh(part.geometry, brass));
    mesh.position.copy(part.position);
    mesh.frustumCulled = true;
    return mesh;
  }
  const [arch, palace, city, beacon] = landmarks.map(landmark);

  function cacheShadows() {
    const light = new THREE.OrthographicCamera(-112, 112, 103, -57, 1, 700);
    const center = new THREE.Vector3(0, 0, 83);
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
  const animal = add(new THREE.Mesh(whale.geometry, shader(surge + whaleVertex, whaleFragment)), 2);
  const silhouette = shader(surge + whaleVertex, 'void main(){}', { colorWrite: false });
  function castWhaleShadow(t: number) {
    const center = direction.setFromMatrixPosition(whale.skeleton.bones[0]!.matrixWorld);
    animalLight.position.copy(center).addScaledVector(t > 12 && t < 21.5 ? sun : refracted, 20);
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
  const outlets = asset('Citadel').userData.falls as [number, number, number, number, number, number][];
  const pools = new Float32Array(outlets.length * 4);
  const streams = outlets.map(([x, y, z, dx, width, dz], i) => {
    const reach = 1.95 * Math.sqrt(y / 4.905) + 0.13;
    const px = x + dx * reach + 1.06;
    const pz = z + dz * reach + 0.32;
    pools.set([px, pz, width * dx, width * dz], i * 4);
    return [x, y, z, px, width, pz];
  });
  const aboveWater = shader(surge + oceanVertex, oceanFragment, {
    defines: { CASCADES: streams.length },
    uniforms: { ...uniforms, pools: { value: pools } },
  });
  // Restrict fragment discard to the dive so the GPU can reject hidden water early.
  const dive = shader(surge + oceanVertex, oceanFragment, {
    defines: { ...aboveWater.defines, DIVE: 1 }, uniforms: aboveWater.uniforms,
  });
  const ocean = add(new THREE.Mesh(seaGrid(440), aboveWater), 1);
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
  const animals = shader(wildlifeVertex, wildlifeFragment);
  const birds = add(new THREE.Mesh(instances(asset('Gull').geometry, flock(), 'start', 'flight'), animals), 1);
  const fish = add(new THREE.Mesh(instances(asset('Sardine').geometry, school(), 'start', 'flight'), animals), 1);
  const medusae = add(new THREE.Mesh(jellyfish(swarm), shader(medusaVertex, medusaFragment, alpha)), 1);
  const spark = add(new THREE.Points(trail(trailLength), shader(trailVertex, trailFragment, {
    ...alpha, blending: THREE.AdditiveBlending,
  })), 1);
  const sheet = add(new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1, 768, 116), shader(surge + breach + sheetVertex, sheetFragment, alpha),
  ), 1);
  const spray = add(new THREE.Points(droplets(112000), shader(surge + breach + sprayShader + sprayVertex, sprayFragment, alpha)), 1);
  const { drops, filaments } = runoff(whale, poseWhale);
  const runoffSpray = add(new THREE.Points(drops, shader(sprayShader + runoffVertex, sprayFragment, alpha)), 1);
  const rivulets = add(new THREE.LineSegments(filaments, shader(
    sprayShader + runoffVertex, 'in vec4 light; out vec4 frag; void main(){frag=light;}',
    { ...alpha, defines: { STREAMS: 1 } },
  )), 1);

  function poseWhale(t: number) {
    motion.time = Math.min(t, 29.9999);
    mixer.update(0);
    breachOffset(t, whale.skeleton.bones[0]!.position, model.scene.position);
    model.scene.updateMatrixWorld();
    whale.skeleton.update();
  }

  const frustum = new THREE.Frustum();
  const mirrorFrustum = new THREE.Frustum();
  function coast(t: number) {
    frustum.setFromProjectionMatrix(uniforms.vp.value);
    mirrorFrustum.setFromProjectionMatrix(uniforms.mirrorVP.value);
    for (const group of cliffs) {
      const { field, parts, offsets, reflected } = group;
      field.visible = t < 24.45;
      if (!field.visible) continue;
      // The largest rocks come first, so both passes share one matrix upload.
      group.count = field.count = 0;
      for (let i = 0; i < parts.length; i++) {
        const { bounds, matrix, start } = parts[i]!;
        if (!frustum.intersectsSphere(bounds) && (i >= reflected || !mirrorFrustum.intersectsSphere(bounds))) continue;
        offsets.setX(group.count, start);
        field.setMatrixAt(group.count++, matrix);
        if (i < reflected) field.count++;
      }
      offsets.needsUpdate = field.instanceMatrix.needsUpdate = true;
    }
  }

  function project(view: THREE.PerspectiveCamera) {
    uniforms.eye.value.copy(view.position);
    uniforms.vp.value.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse);
    uniforms.invVP.value.copy(view.matrixWorld).setPosition(0, 0, 0).multiply(view.projectionMatrixInverse);
  }

  function animate(t: number, aspect: number, reduced: boolean, elapsed: number) {
    uniforms.t.value = t;
    uniforms.sprayTime.value = sprayTime(t);
    uniforms.flash.value = reduced
      ? 0
      : 0.28 * Math.exp(-(((t - 8.2) / 0.14) ** 2)) +
        0.46 * Math.exp(-(((t - 18.92) / 0.16) ** 2)) + 0.13 * Math.exp(-(((t - 21.15) / 0.25) ** 2));
    guide(t, uniforms.guide.value);
    animal.visible = t >= 9.8;
    ocean.material = t > 23.4 ? dive : aboveWater;
    if (animal.visible) poseWhale(t);
    runoffSpray.visible = t > 12.58 && t < 20.9;
    rivulets.visible = t > 12.58 && t < 15.9;
    aim(camera, t, aspect, head.matrixWorld, look);
    // History tracks camera motion, excluding the subpixel sampling pattern.
    uniforms.reproject.value.copy(previousVP).multiply(camera.matrixWorld).multiply(camera.projectionMatrixInverse);
    previousVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (elapsed && !reduced) {
      const [x, y] = jitter[sample++ % jitter.length]!;
      camera.projectionMatrix.elements[8] += x / (8 * frame.width);
      camera.projectionMatrix.elements[9] += y / (9 * frame.height);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    } else sample = 0;
    project(camera);
    uniforms.swimmer.value = (t >= 9.8 && t < 13.2) || (t > 21.65 && t < 23.85);
    uniforms.swimDepth.value = Math.min(-1.53, head.matrixWorld.elements[13]);
    uniforms.corneaRay.value.copy(camera.position).applyMatrix4(eyeFrame.copy(head.matrixWorld).invert());
    const socket = direction.set(3.799, 0.276, 1.29);
    uniforms.corneaRay.value.sub(socket).normalize();
    uniforms.focusDistance.value = -socket.applyMatrix4(head.matrixWorld).applyMatrix4(camera.matrixWorldInverse).z;
    arch!.visible = t < 3.5;
    palace!.visible = t < 7.6;
    city!.visible = t < 24.45;
    falls.visible = spume.visible = t < 23.8;
    beacon!.visible = t < 6.8;
    birds.visible = t < 8;
    fish.visible = t > 23.4;
    medusae.visible = t > 23.86;
    spark.visible = t > 0.48 && t < 5.52;
    sheet.visible = (t > 7.6 && t < 10.96) || (t > 12.3 && t < 18.6) || (t > 20 && t < 22.4);
    spray.visible = t < 11.55 || t > 12;
  }

  function draw(width: number, height: number, seconds: number, x: number, y: number, supersampling: number, reduced: boolean) {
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
      for (const target of [mist, history, mirror, transmission]) target.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
    }
    const crossing = orbitTime(seconds);
    uniforms.fadeIn.value = ease(0.18, 1.6, seconds);
    uniforms.grainFrame.value = reduced ? 0 : Math.round(seconds * FPS);
    uniforms.crossing.value = crossing;
    uniforms.eclipse.value = eclipseAmount(crossing);
    uniforms.viewSize.value.set(w, h);
    uniforms.reduced.value = reduced;
    if (uniforms.eclipse.value < 1) renderFlight(width / height, seconds, x, y, h, reduced, resized);
    else lastFrame = -1;
    present();
  }

  function present() {
    uniforms.paperWhite.value = display?.white ?? 1;
    // Keep the eclipse aligned with the resolved scene, free of subpixel jitter.
    if (uniforms.eclipse.value > 0) uniforms.vp.value.copy(previousVP);
    renderer.setRenderTarget(developed);
    renderer.render(lens, camera);
    renderer.setRenderTarget(null);
    renderer.render(finish, camera);
    display?.present();
  }

  function renderFlight(aspect: number, seconds: number, x: number, y: number, h: number, reduced: boolean, resized: boolean) {
    const t = worldTime(seconds);
    look.set(x, y).multiplyScalar(ease(0, 1.65, t));
    uniforms.swellTime.value = waveTime(seconds);
    const delta = seconds - lastFrame;
    const elapsed = !resized && delta > 0 && delta < 0.1 ? delta : 0;
    animate(t, aspect, reduced, elapsed);
    if (reduced) uniforms.sprayShutter.value.setScalar(0);
    else {
      // A 180° shutter exposes for half a film frame, even if a render was late.
      const open = seconds - 0.5 / FPS;
      const before = worldTime(open);
      uniforms.sprayShutter.value.set(
        uniforms.swellTime.value - waveTime(open), uniforms.sprayTime.value - sprayTime(before), t - before,
      );
      aim(shutter, before, aspect, head.matrixWorld, look);
      uniforms.shutterVP.value.copy(previousVP).invert().premultiply(shutter.matrixWorldInverse).premultiply(shutter.projectionMatrix);
    }
    uniforms.focal.value = h * camera.projectionMatrix.elements[5] * 0.5;
    direction.copy(sun).add(camera.position).project(camera);
    uniforms.sunUV.value.set(direction.x * 0.5 + 0.5, direction.y * 0.5 + 0.5);

    simulateWaves();
    if (animal.visible) {
      castWhaleShadow(t);
      renderer.setRenderTarget(caustics);
      renderer.render(rays, camera);
    }
    if (uniforms.swimmer.value) {
      camera.layers.set(2);
      renderer.setRenderTarget(transmission);
      renderer.render(scene, camera);
    }
    if (t <= 24.5) {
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
      coast(t);
      project(reflected);
      uniforms.mirrorPass.value = 1;
      renderer.setRenderTarget(mirror);
      renderer.render(scene, reflected);
      uniforms.mirrorPass.value = 0;
      project(camera);
      for (const { field, count } of cliffs) field.count = count;
    } else {
      for (const { field } of cliffs) field.visible = false;
    }
    camera.layers.enableAll();
    renderer.setRenderTarget(frame);
    renderer.render(scene, camera);
    uniforms.frameTime.value = delta >= 0 && delta <= 0.5 ? delta : -1;
    uniforms.historyWeight.value = elapsed ? Math.exp(-18 * elapsed) : 0;
    lastFrame = seconds;
    [mist, history] = [history, mist];
    uniforms.history.value = history.texture;
    uniforms.scattering.value = mist.texture;
    renderer.setRenderTarget(mist);
    renderer.render(volume, camera);
    [resolved, prior] = [prior, resolved];
    uniforms.priorFrame.value = prior.texture;
    uniforms.sceneMap.value = resolved.texture;
    renderer.setRenderTarget(resolved);
    renderer.render(resolve, camera);
    [exposure, priorExposure] = [priorExposure, exposure];
    uniforms.exposure.value = exposure.texture;
    uniforms.priorExposure.value = priorExposure.texture;
    renderer.setRenderTarget(exposure);
    renderer.render(meter, camera);
  }

  function dispose() {
    display?.dispose();
    mixer.stopAllAction();
    mixer.uncacheRoot(model.scene);
    for (const { field } of cliffs) field.dispose();
    for (const resource of [...materials, ...geometries, ...textures, frame, developed, resolved, prior, exposure, priorExposure,
      ping, pong, ripples, foam, caustics, mirror, transmission, shadow, dynamicShadow, mist, history]) resource.dispose();
    for (const texture of textures) {
      if (typeof ImageBitmap !== 'undefined' && texture.image instanceof ImageBitmap) texture.image.close();
    }
    renderer.dispose();
  }

  async function prepare(gl: WebGL2RenderingContext, signal: AbortSignal) {
    renderer.setClearColor(0, 0);
    cacheShadows();
    renderer.initRenderTarget(dynamicShadow);
    camera.layers.enableAll();
    await Promise.all([scene, bubbles, transform, waves, rays, volume, resolve, meter, lens, finish]
      .map((pass) => renderer.compileAsync(pass, camera)));
    renderer.setRenderTarget(foam);
    renderer.render(bubbles, camera);
    // Prime the GPU pipelines and textures before starting the flight clock.
    for (const seconds of [4, 11, 15.5, 26]) {
      signal.throwIfAborted();
      draw(192, 108, seconds, 0, 0, 1, false);
    }
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!fence) return;
    gl.flush();
    try {
      while (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) {
        signal.throwIfAborted();
        await new Promise(requestAnimationFrame);
      }
    } finally {
      gl.deleteSync(fence);
    }
    if (hdr && !signal.aborted) {
      display = await createHDRDisplay(renderer.domElement, () => {
        display = undefined;
        if (!signal.aborted && !gl.isContextLost()) present();
      }).catch(() => undefined);
    }
  }

  return { draw, dispose, prepare };
}
