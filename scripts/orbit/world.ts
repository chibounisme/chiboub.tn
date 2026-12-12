import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import modelUrl from './media/archipelago.glb?url';
import { aim, guide, waveTime, worldTime } from './flight.ts';
import { droplets, flock, instances, jellyfish, noiseTextures, school, seaGrid, trail } from './geometry.ts';
import { phase, radius, resolution } from './motion.ts';
import common from './shaders/common.glsl?raw';
import screenVertex from './shaders/screen.vert?raw';
import skyFragment from './shaders/sky.frag?raw';
import rockVertex from './shaders/rock.vert?raw';
import rockFragment from './shaders/rock.frag?raw';
import towerVertex from './shaders/tower.vert?raw';
import towerFragment from './shaders/tower.frag?raw';
import whaleVertex from './shaders/whale.vert?raw';
import whaleFragment from './shaders/whale.frag?raw';
import surge from './shaders/surge.glsl?raw';
import oceanVertex from './shaders/ocean.vert?raw';
import oceanFragment from './shaders/ocean.frag?raw';
import fallsVertex from './shaders/falls.vert?raw';
import fallsFragment from './shaders/falls.frag?raw';
import wildlifeVertex from './shaders/wildlife.vert?raw';
import wildlifeFragment from './shaders/wildlife.frag?raw';
import medusaVertex from './shaders/medusa.vert?raw';
import medusaFragment from './shaders/medusa.frag?raw';
import trailVertex from './shaders/trail.vert?raw';
import trailFragment from './shaders/trail.frag?raw';
import sprayVertex from './shaders/spray.vert?raw';
import sprayFragment from './shaders/spray.frag?raw';
import lensFragment from './shaders/lens.frag?raw';

const header = 'precision highp float;\nprecision highp int;\n' + common + '\n';

export async function createWorld(canvas: HTMLCanvasElement, signal: AbortSignal, mobile: boolean) {
  const context = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  if (!context) return null;
  const response = await fetch(modelUrl, { signal });
  if (!response.ok) throw new Error('Scene unavailable');
  const data = await response.arrayBuffer();
  signal.throwIfAborted();
  const model = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(data, '');
  signal.throwIfAborted();
  const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: false });
  renderer.debug.onShaderError = (gl, program) => {
    throw new Error(gl.getProgramInfoLog(program) || 'WebGL shader failed to link');
  };
  const world = assemble(renderer, model, mobile);
  try {
    await world.prepare(context, signal);
    signal.throwIfAborted();
    return world;
  } catch (error) {
    world.dispose();
    throw error;
  }
}

function assemble(renderer: THREE.WebGLRenderer, model: GLTF, mobile: boolean) {
  const scene = new THREE.Scene();
  const finish = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.055, 4200);
  const reflected = camera.clone();
  const look = new THREE.Vector2();
  const flip = new THREE.Matrix4().makeScale(1, -1, 1);
  const direction = new THREE.Vector3();
  const eyeFrame = new THREE.Matrix4();
  const sun = new THREE.Vector3(0.224, 0.115, -1).normalize();
  const { noise, grain } = noiseTextures();
  const textures = new Set<THREE.Texture>([noise, grain]);
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const mixer = new THREE.AnimationMixer(model.scene);
  const motion = mixer.clipAction(model.animations[0]!).play();
  const whale = model.scene.getObjectByName('Humpback') as THREE.SkinnedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  const head = whale.skeleton.bones[1]!;
  const hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  const settings = {
    type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType,
    minFilter: THREE.LinearMipmapLinearFilter,
    generateMipmaps: true,
  };
  const frame = new THREE.WebGLRenderTarget(1, 1, settings);
  const mirror = new THREE.WebGLRenderTarget(1, 1, settings);
  const transmission = new THREE.WebGLRenderTarget(1, 1, settings);

  function asset(name: string) {
    return model.scene.getObjectByName(name) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  }

  function texture(map: THREE.Texture) {
    map.colorSpace = THREE.NoColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = 2;
    textures.add(map);
    return map;
  }

  const sky = asset('Sky');
  const environment = texture(sky.material.map!);
  const trailLength = mobile ? 4200 : 7200;
  const uniforms = {
    t: { value: 0 }, slow: { value: 0 }, flash: { value: 0 }, focal: { value: 0 },
    vp: { value: new THREE.Matrix4() }, invVP: { value: new THREE.Matrix4() },
    eye: { value: new THREE.Vector3() }, lightDir: { value: sun }, guide: { value: new THREE.Vector3() },
    noiseField: { value: noise }, environment: { value: environment },
    bands: { value: texture(sky.material.emissiveMap!) }, discharge: { value: texture(sky.material.roughnessMap!) },
    mirrorPass: { value: 0 }, mirrorVP: { value: new THREE.Matrix4() }, mirror: { value: mirror.texture },
    coast: { value: texture(sky.material.normalMap!) }, transmission: { value: transmission.texture },
    swimmer: { value: false }, swimDepth: { value: 0 },
    joints: { value: whale.skeleton.boneMatrices }, corneaRay: { value: new THREE.Vector3() },
    sun: { value: sun }, underwater: { value: false }, grain: { value: grain }, capture: { value: environment },
    inlay: { value: texture(whale.material.emissiveMap!) }, pigment: { value: texture(whale.material.map!) },
    relief: { value: texture(whale.material.normalMap!) }, trailLength: { value: trailLength },
    sceneMap: { value: frame.texture }, sunUV: { value: new THREE.Vector2() },
    uView: { value: new THREE.Vector2() }, uRadius: { value: 0 }, uProgress: { value: 0 }, uReturn: { value: 0 },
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

  function add<T extends THREE.Mesh | THREE.Points>(object: T, layer = 0) {
    geometries.add(object.geometry);
    object.layers.set(layer);
    object.frustumCulled = false;
    scene.add(object);
    return object;
  }

  const backdrop = { depthTest: false, depthWrite: false };
  const alpha = { transparent: true, depthWrite: false };
  const skyDome = add(new THREE.Mesh(sky.geometry, shader(screenVertex, skyFragment, backdrop)));
  skyDome.renderOrder = -1;
  const lens = new THREE.Mesh(sky.geometry, shader(screenVertex, lensFragment, backdrop));
  lens.frustumCulled = false;
  finish.add(lens);

  const cliffs = ['Basalt', 'Spire', 'Reef', 'Island', 'Stack'].map((name) => {
    const rock = asset(name);
    const placements = rock.userData.instances as number[][];
    const material = shader(rockVertex, rockFragment, {
      uniforms: {
        ...uniforms,
        diffuseMap: { value: texture(rock.material.map!) },
        normalMap: { value: texture(rock.material.normalMap!) },
      },
    });
    const field = add(new THREE.InstancedMesh(rock.geometry, material, placements.length));
    const transform = new THREE.Object3D();
    const matrices = placements.map((row) => {
      transform.position.fromArray(row);
      transform.scale.fromArray(row, 3);
      transform.rotation.set(row[7]! * Math.PI / 180, row[6]! * Math.PI / 180, row[8]! * Math.PI / 180, 'YXZ');
      transform.updateMatrix();
      return transform.matrix.clone();
    });
    return { field, matrices };
  });

  const brass = shader(towerVertex, towerFragment);
  function landmark(name: string) {
    const part = asset(name);
    const mesh = add(new THREE.Mesh(part.geometry, brass));
    mesh.position.copy(part.position);
    mesh.frustumCulled = true;
    return mesh;
  }
  const arch = landmark('Arch');
  const palace = landmark('Palace');
  const city = landmark('Citadel');
  const beacon = landmark('Beacon');
  const bell = landmark('Bell');
  const animal = add(new THREE.Mesh(whale.geometry, shader(whaleVertex, whaleFragment)), 2);
  const ocean = add(new THREE.Mesh(seaGrid(mobile ? 144 : 216), shader(surge + oceanVertex, oceanFragment)), 1);
  ocean.renderOrder = 2;

  const stream = new THREE.PlaneGeometry(2, 1, 4, 22).translate(0, 0.5, 0);
  const falls = add(new THREE.Mesh(
    instances(stream, asset('Citadel').userData.falls as number[][], 'origin', 'launch'),
    shader(fallsVertex, fallsFragment, alpha),
  ), 1);
  const animals = shader(wildlifeVertex, wildlifeFragment);
  const birds = add(new THREE.Mesh(instances(asset('Gull').geometry, flock(), 'start', 'flight'), animals), 1);
  const fish = add(new THREE.Mesh(instances(asset('Sardine').geometry, school(), 'start', 'flight'), animals), 1);
  const medusae = add(new THREE.Mesh(jellyfish(sky.userData.swarm as number[][]), shader(medusaVertex, medusaFragment, alpha)), 1);
  const spark = add(new THREE.Points(trail(trailLength), shader(trailVertex, trailFragment, {
    ...alpha, blending: THREE.AdditiveBlending,
  })), 1);
  const spray = add(new THREE.Points(droplets(mobile ? 9500 : 21000), shader(surge + sprayVertex, sprayFragment, alpha)), 1);

  const frustum = new THREE.Frustum();
  const sphere = new THREE.Sphere();
  function coast(t: number) {
    frustum.setFromProjectionMatrix(uniforms.vp.value);
    for (const { field, matrices } of cliffs) {
      field.visible = t < 24.45;
      if (!field.visible) continue;
      field.count = 0;
      for (const transform of matrices) {
        sphere.center.setFromMatrixPosition(transform);
        sphere.radius = transform.getMaxScaleOnAxis() * 1.72;
        if (frustum.intersectsSphere(sphere)) field.setMatrixAt(field.count++, transform);
      }
      field.instanceMatrix.needsUpdate = true;
    }
  }

  function project(view: THREE.PerspectiveCamera) {
    uniforms.eye.value.copy(view.position);
    uniforms.vp.value.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse);
    uniforms.invVP.value.copy(view.matrixWorld).setPosition(0, 0, 0).multiply(view.projectionMatrixInverse);
  }

  function animate(t: number, aspect: number, reduced: boolean) {
    uniforms.t.value = t;
    uniforms.slow.value = waveTime(t);
    uniforms.flash.value = reduced
      ? 0
      : 0.36 * Math.exp(-(((t - 8.2) / 0.106) ** 2)) +
        1.12 * Math.exp(-(((t - 18.92) / 0.095) ** 2)) + 0.21 * Math.exp(-(((t - 21.15) / 0.22) ** 2));
    guide(t, uniforms.guide.value);
    animal.visible = t >= 9.8;
    if (animal.visible) {
      motion.time = Math.min(t, 29.9999);
      mixer.update(0);
      model.scene.updateMatrixWorld();
      whale.skeleton.update();
    }
    aim(camera, t, aspect, head.matrixWorld, look);
    project(camera);
    coast(t);
    uniforms.swimmer.value = (t >= 9.8 && t < 13.2) || (t > 21.8 && t < 23.8);
    uniforms.swimDepth.value = Math.min(-1.53, head.position.y);
    uniforms.underwater.value = t > 22.86;
    uniforms.corneaRay.value.copy(camera.position).applyMatrix4(eyeFrame.copy(head.matrixWorld).invert());
    uniforms.corneaRay.value.sub(direction.set(3.799, 0.276, 1.29)).normalize();
    arch.visible = t < 3.5;
    palace.visible = t < 7.6;
    city.visible = falls.visible = t < 24.45;
    beacon.visible = t < 6.8;
    bell.visible = t > 5 && t < 10.97;
    const q = Math.max(0, t - 8.174);
    const lift = 0.41 + 7.1 / 0.26 * (q - (1 - Math.exp(-0.26 * q)) / 0.26);
    bell.position.set(3.34 - 0.53 * q, lift + 0.22 * Math.sin(3.7 * t), 42.48 + 0.28 * q);
    bell.rotation.set(0.12 * Math.sin(t * 4) + 0.34 * q, 0.34 * t, 0.22 - 0.57 * Math.min(q, 1) - 0.39 * q * q, 'ZXY');
    birds.visible = t < 8;
    fish.visible = t > 23.4;
    medusae.visible = t > 23.86;
    spark.visible = t > 0.48 && t < 5.52;
    spray.visible = t < 11.55 || t > 12;
  }

  function draw(width: number, height: number, seconds: number, x: number, y: number, budget: number, reduced: boolean) {
    const [w, h] = resolution(width, height, window.devicePixelRatio || 1, budget);
    if (renderer.domElement.width !== w || renderer.domElement.height !== h || frame.width === 1) {
      renderer.setSize(w, h, false);
      frame.setSize(w, h);
      mirror.setSize(Math.ceil(w / 3), Math.ceil(h / 3));
      transmission.setSize(Math.ceil(w / 3), Math.ceil(h / 3));
    }
    look.set(x, y);
    const t = worldTime(seconds);
    animate(t, width / height, reduced);
    uniforms.focal.value = h * camera.projectionMatrix.elements[5] * 0.5;
    uniforms.uView.value.set(width, height);
    const progress = reduced ? 1 : phase(seconds);
    uniforms.uProgress.value = progress;
    uniforms.uRadius.value = radius(progress, width, height);
    uniforms.uReturn.value = seconds > 30 ? 1 : 0;
    direction.copy(sun).add(camera.position).project(camera);
    uniforms.sunUV.value.set(direction.x * 0.5 + 0.5, direction.y * 0.5 + 0.5);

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
      project(reflected);
      uniforms.mirrorPass.value = 1;
      uniforms.mirrorVP.value.copy(uniforms.vp.value);
      renderer.setRenderTarget(mirror);
      renderer.render(scene, reflected);
      uniforms.mirrorPass.value = 0;
      project(camera);
    }
    camera.layers.enableAll();
    renderer.setRenderTarget(frame);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(finish, camera);
  }

  function dispose() {
    mixer.stopAllAction();
    mixer.uncacheRoot(model.scene);
    for (const { field } of cliffs) field.dispose();
    for (const resource of [...materials, ...geometries, ...textures, frame, mirror, transmission]) resource.dispose();
    for (const texture of textures) {
      if (typeof ImageBitmap !== 'undefined' && texture.image instanceof ImageBitmap) texture.image.close();
    }
    renderer.dispose();
  }

  async function prepare(gl: WebGL2RenderingContext, signal: AbortSignal) {
    renderer.setClearColor(0, 0);
    camera.layers.enableAll();
    await Promise.all([renderer.compileAsync(scene, camera), renderer.compileAsync(finish, camera)]);
    // Prime the GPU pipelines and textures before starting the flight clock.
    for (const seconds of [10, 23, 51]) {
      signal.throwIfAborted();
      draw(192, 108, seconds, 0, 0, 192 * 108, false);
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
  }

  return { draw, dispose, prepare };
}
