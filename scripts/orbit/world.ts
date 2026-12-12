import * as THREE from 'three';
import { cover } from './motion.ts';
import { vertex, fragment } from './optics.ts';

export function createWorld(canvas: HTMLCanvasElement, video: HTMLVideoElement) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl });
  const budget = matchMedia('(pointer:coarse)').matches ? 960000 : 1800000;
  let scale = 1;
  let valid = true;
  renderer.debug.onShaderError = () => {
    valid = false;
  };
  const camera = new THREE.Camera();
  const scene = new THREE.Scene();
  const film = new THREE.VideoFrameTexture();
  const uniforms = {
    uFilm: { value: film },
    uView: { value: new THREE.Vector2() },
    uCover: { value: new THREE.Vector2() },
    uProgress: { value: 0 },
    uReturn: { value: 0 },
    uRadius: { value: 0 },
  };
  const plane = new THREE.PlaneGeometry(2, 2);
  const material = new THREE.RawShaderMaterial({
    uniforms,
    vertexShader: vertex,
    fragmentShader: fragment,
    glslVersion: THREE.GLSL3,
    depthTest: false,
    depthWrite: false,
  });
  const screen = new THREE.Mesh(plane, material);
  screen.frustumCulled = false;
  scene.add(screen);

  function draw(width: number, height: number, radius: number, progress: number, returning: boolean, slow: boolean) {
    if (!valid || renderer.getContext().isContextLost()) return false;
    if (slow) scale = 0.72;
    const ratio = scale * Math.min(
      window.devicePixelRatio || 1,
      Math.sqrt(budget / (width * height)),
      renderer.capabilities.maxTextureSize / Math.max(width, height),
    );
    const w = Math.ceil(width * ratio);
    const h = Math.ceil(height * ratio);
    if (canvas.width !== w || canvas.height !== h) renderer.setSize(w, h, false);
    film.setFrame(video);
    uniforms.uView.value.set(width, height);
    uniforms.uCover.value.set(...cover(width, height, video.videoWidth, video.videoHeight));
    uniforms.uProgress.value = progress;
    uniforms.uReturn.value = returning ? 1 : 0;
    uniforms.uRadius.value = radius;
    renderer.render(scene, camera);
    return valid;
  }

  function dispose() {
    film.dispose();
    plane.dispose();
    material.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }

  return { prepare: () => renderer.compileAsync(scene, camera), draw, dispose };
}
