import { airVertex, airFragment, motes } from './atmosphere.ts';
import { morse } from './music.ts';
import { blocking, dolly } from './blocking.ts';
import { crossing } from './portals.ts';
import { sculpture } from './models.ts';
import { surfaceVertex, surfaceFragment, shadowVertex, shadowFragment } from './studio.ts';
import { bird, birdPosition } from './bird.ts';
import { camera, ease, finale, prologue, type Camera } from './camera.ts';
import { choreograph } from './choreography.ts';
import { environments } from './environments.ts';
import { printSection, typesetter } from './print.ts';
import type { Chapter } from './story.ts';
import { handwriting, kineticFragment, kineticVertex, legendFragment, legendVertex, pageFragment, pageVertex, worldFragment } from './stage.ts';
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

const palette = [
  [[0.03, 0.98, 1], [1, 0.09, 0.66]],
  [[0.16, 0.68, 1], [1, 0.41, 0.05]],
  [[1, 0.75, 0.31], [0.3, 0.47, 0.73]],
  [[0.31, 1, 0.93], [1, 0.18, 0.31]],
  [[0.33, 1, 0.64], [0.02, 0.66, 1]],
  [[1, 0.89, 0.03], [0.67, 0.1, 1]],
  [[1, 0.58, 0.32], [0.58, 0.32, 1]],
  [[1, 0.72, 0.19], [1, 0.09, 0.02]],
];

function grid(cols: number, rows: number) {
  const data = [];
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const u = i / cols;
      const v = j / rows;
      const x = (i + 1) / cols;
      const y = (j + 1) / rows;
      data.push(u, v, x, v, u, y, x, v, x, y, u, y);
    }
  }
  return new Float32Array(data);
}

export function renderer(gl: WebGLRenderingContext, page: Page & { chapters: Chapter[] }) {
  const buffers = new Set<WebGLBuffer>();
  const programs: WebGLProgram[] = [];
  function upload(data: Float32Array) {
    const buffer = gl.createBuffer();
    buffers.add(buffer);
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
      gl.attachShader(id, shader);
      gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER, vs);
    attach(gl.FRAGMENT_SHADER, fs);
    const inputs = Object.entries(attributes).map(([name, size], loc) => {
      gl.bindAttribLocation(id, loc, name);
      return { loc, size };
    });
    gl.linkProgram(id);
    let linked = false;
    const stride = inputs.reduce((s, a) => s + a.size, 0);
    const locations = new Map<string, WebGLUniformLocation | null>();
    function uniform(name: string) {
      if (!locations.has(name)) locations.set(name, gl.getUniformLocation(id, name));
      return locations.get(name)!;
    }
    function use(cam: Camera) {
      if (!linked) {
        if (!gl.getProgramParameter(id, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(id) ?? 'Link error');
        linked = true;
      }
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
  const swallow = bird(gl, page.layout);
  const sky = program(screen, background, { position: 2 });
  const type = program(letterVertex, letterFragment, { position: 3, normal: 3, pigment: 1 });
  const dust = program(dustVertex, dustFragment, { position: 3, kind: 1 });
  const portal = program(screen, crossing, { position: 2 });
  const lens = program(screen, finish, { position: 2 });
  const kinetic = program(kineticVertex, kineticFragment, { position: 3, normal: 3, center: 1 });
  const legend = program(legendVertex, legendFragment, { position: 2 });
  const spark = program(screen, handwriting, { position: 2 });
  const paper = program(pageVertex, pageFragment, { position: 2 });
  const material = { position: 3, normal: 3, pigment: 3, coating: 1 };
  const sculptureLight = program(surfaceVertex, surfaceFragment, material);
  const shadow = program(shadowVertex, shadowFragment, material);
  const cameraRig = dolly();
  const skies = environments.map((world) => program(screen, worldFragment(world), { position: 2 }));
  const atmosphere = program(airVertex, airFragment, { corner: 2, id: 1 });
  const mist = upload(motes());
  const scroll = upload(grid(56, 36));
  const plane = upload(grid(1, 1));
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
  const cast = gl.createFramebuffer();
  const shadowMap = texture(gl.TEXTURE3);
  const shadowDepth = gl.createRenderbuffer();
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 512, 512, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, cast);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, shadowMap, 0);
  gl.bindRenderbuffer(gl.RENDERBUFFER, shadowDepth);
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, 512, 512);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, shadowDepth);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Shadow map unavailable');
  const copy = texture(gl.TEXTURE1);
  const { width, height, data } = page.copy;
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(data.buffer));
  const geography = texture(gl.TEXTURE5);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  let mapped = false;
  function mapEarth(atlas: TexImageSource) {
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, geography);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
    gl.activeTexture(gl.TEXTURE0);
    mapped = true;
  }
  const previous = texture(gl.TEXTURE4);
  const source = texture(gl.TEXTURE0);
  let w = 0;
  let h = 0;
  function printMap({ width, height, data }: ReturnType<typeof printSection>) {
    const handle = texture(gl.TEXTURE2);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.ALPHA, width, height, 0, gl.ALPHA, gl.UNSIGNED_BYTE, data);
    return handle;
  }

  const arrange = typesetter(gl.drawingBufferWidth, gl.drawingBufferHeight);
  const { chapters, layout, atName } = page;
  function prepare(scene: number, index: number) {
    const { vertices, labels, height, mark, banner } = arrange(chapters[scene]!.shots[index]!, scene);
    return { mesh: upload(vertices), label: printMap(labels), height, mark, banner };
  }
  const shots = new Map<number, ReturnType<typeof prepare>>();
  const pages = new Map<number, WebGLTexture>();
  function buildModel(scene: number) {
    const { rig, groups } = sculpture(scene);
    return { rig, parts: groups.map(({ node, vertices }) => ({ node, mesh: upload(vertices) })) };
  }
  const models = new Map<number, ReturnType<typeof buildModel>>();
  function release(mesh: ReturnType<typeof upload>) {
    gl.deleteBuffer(mesh.buffer);
    buffers.delete(mesh.buffer);
  }
  function load(t: number) {
    for (const [i, chapter] of chapters.entries()) {
      const end = chapter.start + chapter.shots.length * 4;
      if (t > chapter.start - 5 && t < end + 1) {
        if (!models.has(i)) models.set(i, buildModel(i));
      } else if (models.has(i)) {
        for (const part of models.get(i)!.parts) release(part.mesh);
        models.delete(i);
      }
      if (t > chapter.start - 7 && t < end + 1) {
        if (!pages.has(i)) pages.set(i, printMap(printSection(chapter.text)));
        for (let j = 0; j < chapter.shots.length; j++) {
          const at = chapter.start + j * 4;
          if (t > at - 3 && t < at + 5 && !shots.has(at)) shots.set(at, prepare(i, j));
        }
      } else if (pages.has(i)) {
        gl.deleteTexture(pages.get(i)!);
        pages.delete(i);
      }
    }
    for (const [at, shot] of shots) {
      if (t < at - 3 || t >= at + 5) {
        release(shot.mesh);
        gl.deleteTexture(shot.label);
        shots.delete(at);
      }
    }
  }

  function journey(cam: Camera, seconds: number, scene: number) {
    const chapter = chapters[scene]!;
    const clock = seconds - chapter.start;
    const beat = Math.min(chapter.shots.length - 1, Math.max(0, Math.floor(clock / 4)));
    const local = clock - beat * 4;
    const cameraFrame = choreograph(scene, beat, local, cam.aspect);
    const lens = { ...cam, ...cameraFrame, glow: 0, mood: 1, t: seconds };
    const pulse = (1 - ease(0, 0.36, seconds % 0.5)) * (seconds % 2 < 0.5 ? 1 : 0.56);
    function use(shader: ReturnType<typeof program>, atlas?: WebGLTexture) {
      shader.use(lens);
      gl.uniform1f(shader.uniform('chapter'), scene);
      gl.uniform1f(shader.uniform('clock'), clock);
      gl.uniform1f(shader.uniform('pulse'), pulse);
      gl.uniform1f(shader.uniform('motion'), cameraFrame.motion);
      gl.uniform3fv(shader.uniform('dawn'), palette[scene]![0]!);
      gl.uniform3fv(shader.uniform('dusk'), palette[scene]![1]!);
      if (atlas) {
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, atlas);
        gl.uniform1i(shader.uniform('print'), 2);
      }
    }
    const { rig, parts } = models.get(scene)!;
    const studio = cameraRig(rig, scene, clock, cam.aspect);
    const sky = skies[scene]!;
    use(sky);
    if (scene === 4) {
      gl.uniform1i(sky.uniform('earth'), 5);
      gl.uniform1i(sky.uniform('mapped'), Number(mapped));
    }
    const { textX, textY } = blocking(scene, beat, cam.aspect);
    gl.uniform2f(sky.uniform('caption'), textX, textY);
    gl.uniform4fv(sky.uniform('contact'), studio?.contact ?? [0, 0, 1, 0]);
    sky.draw(triangle);
    if (scene !== 6 || cameraFrame.motion > 0.4) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      use(paper, pages.get(scene));
      paper.draw(scroll);
      gl.disable(gl.BLEND);
    }
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    if (studio) {
      const { view, shade, sun, opacity } = studio;
      function paint(shader: ReturnType<typeof program>) {
        gl.uniformMatrix4fv(shader.uniform('lightSpace'), false, shade.elements);
        for (const { node, mesh } of parts) {
          gl.uniformMatrix4fv(shader.uniform('world'), false, node.matrixWorld.elements);
          shader.draw(mesh);
        }
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, cast);
      gl.viewport(0, 0, 512, 512);
      gl.clearColor(1, 1, 1, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      use(shadow);
      paint(shadow);
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.viewport(0, 0, w, h);
      use(sculptureLight);
      gl.uniform1i(sculptureLight.uniform('shadow'), 3);
      gl.uniformMatrix4fv(sculptureLight.uniform('view'), false, view.elements);
      gl.uniform3f(sculptureLight.uniform('sun'), sun.x, sun.y, sun.z);
      gl.uniform1f(sculptureLight.uniform('opacity'), opacity);
      const radio = morse.some((i) => local * 8 >= i && local * 8 < i + (i === 14 || i === 20 ? 1 : 3));
      gl.uniform1f(sculptureLight.uniform('signal'), Number(radio));
      if ((scene === 6 || scene === 2) && studio.contact[3]! > 0.01) {
        gl.uniform4fv(sculptureLight.uniform('contact'), studio.contact);
        gl.uniform1i(sculptureLight.uniform('mirror'), 1);
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
        paint(sculptureLight);
        gl.disable(gl.BLEND);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.uniform1i(sculptureLight.uniform('mirror'), 0);
      }
      paint(sculptureLight);
    }
    for (let j = Math.max(0, beat - 1); j <= Math.min(beat + 1, chapter.shots.length - 1); j++) {
      const age = clock - 4 * j;
      if (age < -1 || age >= 5) continue;
      const pose = j === beat ? cameraFrame : choreograph(scene, j, age, cam.aspect);
      if (pose.opacity <= 0) continue;
      const data = shots.get(chapter.start + j * 4)!;
      function place(shader: ReturnType<typeof program>) {
        gl.uniformMatrix4fv(shader.uniform('model'), false, pose.model);
        gl.uniform1f(shader.uniform('age'), age);
        gl.uniform3fv(shader.uniform('mark'), data.mark);
        gl.uniform1f(shader.uniform('opacity'), pose.opacity);
      }
      use(kinetic);
      place(kinetic);
      if (scene === 5) {
        gl.uniform1f(kinetic.uniform('plate'), 1);
        kinetic.draw(data.mesh);
        gl.uniform1f(kinetic.uniform('plate'), 0);
      }
      kinetic.draw(data.mesh);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      gl.depthMask(false);
      use(legend, data.label);
      place(legend);
      gl.uniform1f(legend.uniform('halfHeight'), data.height);
      gl.uniform3fv(legend.uniform('banner'), data.banner);
      legend.draw(plane);
      if (data.mark[2]! > 0 && age > 0.65 && age < 3.44) {
        const origin = birdPosition(seconds - age + 0.82, cam.aspect);
        use(spark);
        place(spark);
        gl.uniform2f(spark.uniform('bird'), origin[0], origin[1]);
        gl.blendFunc(gl.ONE, gl.ONE);
        spark.draw(triangle);
      }
      gl.disable(gl.BLEND);
      gl.depthMask(true);
    }
    if (scene !== 4) {
      const count = [740, 560, 830, 138, 0, 295, 9, 714][scene]!;
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      const blend = scene === 6 ? gl.ONE_MINUS_SRC_ALPHA : gl.ONE;
      gl.blendFuncSeparate(gl.SRC_ALPHA, blend, gl.ZERO, gl.ONE);
      use(atmosphere);
      atmosphere.draw({ buffer: mist.buffer, length: 18 * count });
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    return lens;
  }

  function draw(t: number) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    if (w !== gl.drawingBufferWidth || h !== gl.drawingBufferHeight) {
      w = gl.drawingBufferWidth;
      h = gl.drawingBufferHeight;
      gl.viewport(0, 0, w, h);
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D, previous);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, source);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, source, 0);
      gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Framebuffer unavailable');
    }
    load(t);
    const base = camera(layout, w / h, t);
    const scene = t >= prologue && t < finale ? chapters.findIndex((c) => t < c.start + 4 * c.shots.length) : -1;
    const boundary = chapters.findIndex((chapter) => Math.abs(t - chapter.start) <= 0.82);
    const gate = boundary < 0 ? chapters.length : boundary;
    const cut = (t - (chapters[gate]?.start ?? finale)) / 0.82;
    let cam: Camera;
    if (Math.abs(cut) < 1) {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, previous, 0);
      const before = renderScene(base, t, gate - 1);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, source, 0);
      const after = renderScene(base, t, gate);
      cam = cut < 0 ? before : after;
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      portal.use(cam);
      gl.uniform1i(portal.uniform('previous'), 4);
      gl.uniform1f(portal.uniform('gate'), gate);
      gl.uniform1f(portal.uniform('cut'), cut);
      portal.draw(triangle);
      gl.disable(gl.BLEND);
      gl.enable(gl.DEPTH_TEST);
      gl.clear(gl.DEPTH_BUFFER_BIT);
    } else cam = renderScene(base, t, scene);
    swallow.draw(t, cam.aspect);
    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, source);
    lens.use(cam);
    gl.uniform2f(lens.uniform('pixel'), 1 / w, 1 / h);
    gl.uniform1f(lens.uniform('cut'), cut);
    gl.uniform1f(lens.uniform('scene'), scene);
    gl.uniform1f(lens.uniform('seconds'), t);
    lens.draw(triangle);
  }
  function renderScene(cam: Camera, t: number, scene: number) {
    gl.disable(gl.DEPTH_TEST);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    if (scene >= 0 && scene < chapters.length) return journey(cam, t, scene);
    sky.use(cam);
    gl.uniform4fv(sky.uniform('page'), cam.page);
    gl.uniform1i(sky.uniform('copy'), 1);
    sky.draw(triangle);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    type.use(cam);
    layers.forEach((layer, i) => {
      const index = Math.min(1, i);
      const transform = cam.layers[index]!;
      if (i === 2) {
        const airborne = ease(14.68, 15.09, t) * (1 - ease(135.19, 135.6, t));
        if (airborne === 1) return;
        const [x, y, z, scale] = transform;
        const px = (layout.roleX + layout.dot[0]) * scale;
        const py = (layout.roleY + layout.dot[1]) * scale;
        gl.uniform4f(type.uniform('transform'), x + px * airborne, y + py * airborne, z, scale * (1 - airborne));
      } else gl.uniform4fv(type.uniform('transform'), transform);
      gl.uniform1f(type.uniform('layer'), index === 1 && !atName ? 3 : index + 1);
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
    return cam;
  }
  function dispose() {
    for (const item of shots.values()) gl.deleteTexture(item.label);
    for (const atlas of pages.values()) gl.deleteTexture(atlas);
    swallow.dispose();
    gl.deleteFramebuffer(cast);
    gl.deleteTexture(shadowMap);
    gl.deleteRenderbuffer(shadowDepth);
    gl.deleteFramebuffer(frame);
    gl.deleteTexture(geography);
    gl.deleteTexture(previous);
    gl.deleteTexture(source);
    gl.deleteTexture(copy);
    gl.deleteRenderbuffer(depth);
    for (const buffer of buffers) gl.deleteBuffer(buffer);
    for (const id of programs) gl.deleteProgram(id);
  }
  return { draw, mapEarth, dispose };
}
