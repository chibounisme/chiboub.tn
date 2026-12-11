import { nebula, skyFragment, skyVertex } from './space.ts';
import { randomSource } from './course.ts';
import type { Batch, Camera } from './scene.ts';

const solidVertex = `
attribute vec3 position;
attribute vec3 color;
attribute vec2 offset;
uniform vec4 lens;
uniform vec3 eye;
varying vec3 shade;
varying vec2 uv;
void main(){
  vec3 v=position-eye;
  vec2 p=v.xy*lens.x;
  vec2 xy=vec2(p.x*lens.z-p.y*lens.w,p.x*lens.w+p.y*lens.z);
  gl_Position=vec4(xy.x*lens.y,xy.y+.13*v.z,.998*v.z-.4,v.z);
  shade=color;
  uv=offset;
}`;

const solidFragment = `
precision mediump float;
varying vec3 shade;
varying vec2 uv;
void main(){
  float f=max(0.,1.-dot(uv,uv));
  gl_FragColor=vec4(shade*f*f*f,1.);
}`;

export function renderer(gl: WebGLRenderingContext, seed: number, earth: HTMLImageElement) {
  const resources: (() => void)[] = [];
  function program(vertex: string, fragment: string) {
    const id = gl.createProgram();
    resources.push(() => gl.deleteProgram(id));
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(id, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(id);
    if (!gl.getProgramParameter(id, gl.LINK_STATUS)) {
      const errors = gl.getAttachedShaders(id)?.map((s) => gl.getShaderInfoLog(s));
      throw new Error(errors?.join('\n') || gl.getProgramInfoLog(id) || 'Shader link failed');
    }
    return id;
  }
  function buffer() {
    const b = gl.createBuffer();
    resources.push(() => gl.deleteBuffer(b));
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    return b;
  }
  function texture(unit: number, w: number, h: number, bytes: Uint8Array | null = null) {
    const t = gl.createTexture();
    resources.push(() => gl.deleteTexture(t));
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, unit === 0 ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, unit === 0 ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    return t;
  }
  const dust = program(skyVertex, nebula);
  const sky = program(skyVertex, skyFragment);
  const solid = program(solidVertex, solidFragment);
  const quad = buffer();
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const vertices = buffer();
  const random = randomSource(seed);
  texture(0, 256, 256, Uint8Array.from({ length: 256 * 256 * 4 }, () => random() * 256));
  const map = texture(1, 1792, 1024);
  texture(2, 1, 1);
  let mapped = false;
  const skyPoint = gl.getAttribLocation(sky, 'point');
  const dustPoint = gl.getAttribLocation(dust, 'point');
  function background(point: number) {
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.enableVertexAttribArray(point);
    gl.vertexAttribPointer(point, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disableVertexAttribArray(point);
  }
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, map, 0);
  gl.viewport(0, 0, 1792, 1024);
  gl.useProgram(dust);
  gl.uniform1i(gl.getUniformLocation(dust, 'grain'), 0);
  background(dustPoint);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(fb);
  gl.useProgram(sky);
  for (const [unit, name] of ['grain', 'dust', 'atlas'].entries()) {
    gl.uniform1i(gl.getUniformLocation(sky, name), unit);
  }
  const portal = gl.getUniformLocation(sky, 'portal');
  const view = gl.getUniformLocation(sky, 'view');
  const aim = gl.getUniformLocation(sky, 'aim');
  const scene = gl.getUniformLocation(sky, 'scene');
  const lens = gl.getUniformLocation(solid, 'lens');
  const eye = gl.getUniformLocation(solid, 'eye');
  const attributes = ['position', 'color', 'offset'].map((a) => gl.getAttribLocation(solid, a));
  gl.blendFunc(gl.ONE, gl.ONE);
  gl.depthFunc(gl.LEQUAL);

  function draw(batch: Batch) {
    if (batch.length === 0) return;
    gl.bufferData(gl.ARRAY_BUFFER, batch.data.subarray(0, batch.length), gl.STREAM_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, batch.length / 8);
  }

  return {
    paint(cam: Camera, opaque: Batch, glow: Batch) {
      if (!mapped && earth.naturalWidth) {
        gl.activeTexture(gl.TEXTURE2);
        gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, earth);
        mapped = true;
      }
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(sky);
      gl.uniform4fv(portal, cam.portal);
      gl.uniform4f(view, cam.aspect, cam.time, cam.flash, cam.phase);
      gl.uniform4f(aim, cam.pan, cam.tilt, -cam.roll, cam.zoom);
      gl.uniform1f(scene, cam.stage);
      background(skyPoint);
      if (!opaque.length && !glow.length) return;
      gl.useProgram(solid);
      gl.uniform3f(eye, cam.x, cam.y, -cam.depth);
      gl.uniform4f(lens, cam.focal * 2, 1 / cam.aspect, Math.cos(cam.roll), Math.sin(cam.roll));
      gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
      for (const [i, loc] of attributes.entries()) {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, i === 2 ? 2 : 3, gl.FLOAT, false, 32, i * 12);
      }
      gl.enable(gl.DEPTH_TEST);
      draw(opaque);
      gl.depthMask(false);
      gl.enable(gl.BLEND);
      draw(glow);
      gl.disable(gl.BLEND);
      gl.depthMask(true);
      gl.disable(gl.DEPTH_TEST);
      for (const a of attributes) gl.disableVertexAttribArray(a);
    },
    dispose() {
      for (const release of resources) release();
    },
  };
}
