import { camera, type Camera } from './camera.ts';
import { background, dustFragment, dustVertex, finish, letterFragment, letterVertex, screen } from './light.ts';
import type { Page } from './type.ts';

function particles(flecks: Float32Array) {
  const data: number[] = [];
  let seed = 216;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let i = 0; i < 1350; i++) {
    const near = i < 220;
    data.push((random() - 0.58) * (near ? 1.2 : 14), (random() - 0.5) * (near ? 1 : 6),
      random() * (near ? 2 : 7) - (near ? 1.4 : 5), random());
  }
  for (let i = 0; i < 520; i++) data.push(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1, 1 + i / 520);
  for (let i = 0; i < flecks.length; i += 2) data.push(flecks[i]!, flecks[i + 1]!, random(), 2 + random());
  for (let i = 0; i < 8900; i++) data.push(random(), random(), random(), 3 + random());
  return new Float32Array(data);
}

export function renderer(gl: WebGLRenderingContext, page: Page) {
  const buffers: WebGLBuffer[] = [];
  const programs: WebGLProgram[] = [];
  function upload(data: Float32Array) {
    const buffer = gl.createBuffer();
    buffers.push(buffer);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return { buffer, length: data.length };
  }
  function program(vs: string, fs: string, attributes: Record<string, number>) {
    const id = gl.createProgram();
    programs.push(id);
    function attach(type: number, source: string) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? 'Shader error');
      gl.attachShader(id, shader);
      gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER, vs);
    attach(gl.FRAGMENT_SHADER, fs);
    gl.linkProgram(id);
    if (!gl.getProgramParameter(id, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(id) ?? 'Link error');
    const inputs = Object.entries(attributes).map(([name, size]) => ({ loc: gl.getAttribLocation(id, name), size }));
    const stride = inputs.reduce((s, a) => s + a.size, 0);
    const locations = new Map<string, WebGLUniformLocation | null>();
    function uniform(name: string) {
      if (!locations.has(name)) locations.set(name, gl.getUniformLocation(id, name));
      return locations.get(name)!;
    }
    function use(cam: Camera) {
      gl.useProgram(id);
      for (const key of ['eye', 'right', 'up', 'forward', 'fire'] as const) gl.uniform3fv(uniform(key), cam[key]);
      for (const key of ['aspect', 'lens', 'focus', 'mood', 'glow'] as const) gl.uniform1f(uniform(key), cam[key]);
      gl.uniform1f(uniform('time'), cam.t);
    }
    function draw({ buffer, length }: ReturnType<typeof upload>, mode: number = gl.TRIANGLES) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      let offset = 0;
      for (const { loc, size } of inputs) {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 4 * stride, 4 * offset);
        offset += size;
      }
      gl.drawArrays(mode, 0, length / stride);
      for (const { loc } of inputs) gl.disableVertexAttribArray(loc);
    }
    return { use, draw, uniform };
  }
  const sky = program(screen, background, { position: 2 });
  const type = program(letterVertex, letterFragment, { position: 3, normal: 3, pigment: 1 });
  const dust = program(dustVertex, dustFragment, { position: 3, kind: 1 });
  const lens = program(screen, finish, { position: 2 });
  const triangle = upload(new Float32Array([-1, -1, 3, -1, -1, 3]));
  const points = upload(particles(page.flecks));
  const layers = page.layers.map(upload);
  const frame = gl.createFramebuffer();
  const depth = gl.createRenderbuffer();
  function texture(unit: number) {
    gl.activeTexture(unit);
    const map = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, map);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return map;
  }
  const copy = texture(gl.TEXTURE1);
  const { width, height, data } = page.copy;
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(data.buffer));
  const source = texture(gl.TEXTURE0);
  let w = 0;
  let h = 0;
  function draw(t: number) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    if (w !== gl.drawingBufferWidth || h !== gl.drawingBufferHeight) {
      w = gl.drawingBufferWidth;
      h = gl.drawingBufferHeight;
      gl.viewport(0, 0, w, h);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, source, 0);
      gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Framebuffer unavailable');
    }
    const cam = camera(page.layout, w / h, t);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    sky.use(cam);
    gl.uniform4fv(sky.uniform('page'), cam.page);
    gl.uniform1i(sky.uniform('copy'), 1);
    sky.draw(triangle);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    type.use(cam);
    layers.forEach((layer, i) => {
      gl.uniform4fv(type.uniform('transform'), cam.layers[i]!);
      gl.uniform1f(type.uniform('layer'), i === 1 && !page.atName ? 3 : i + 1);
      type.draw(layer);
    });
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    dust.use(cam);
    gl.uniform1f(dust.uniform('resolution'), h);
    gl.uniform3fv(dust.uniform('trail[0]'), cam.trail);
    gl.uniform4fv(dust.uniform('title'), cam.layers[1]!);
    dust.draw(points, gl.POINTS);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    lens.use(cam);
    gl.uniform2f(lens.uniform('pixel'), 1 / w, 1 / h);
    lens.draw(triangle);
  }
  function dispose() {
    gl.deleteFramebuffer(frame);
    gl.deleteTexture(source);
    gl.deleteTexture(copy);
    gl.deleteRenderbuffer(depth);
    for (const buffer of buffers) gl.deleteBuffer(buffer);
    for (const id of programs) gl.deleteProgram(id);
  }
  return { draw, dispose };
}
