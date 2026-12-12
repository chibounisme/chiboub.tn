import { camera, clamp, ease, mix, type Vec } from './camera.ts';
import type { Layout } from './type.ts';

const { cos, sin, abs, hypot, PI } = Math;
const trailSegments = 24;

// Each four-second phrase has an entry, an exit, a flight lane and a depth at the cut.
const path: [number, number, number, number][] = [
  [-0.24, -0.43, -1, 0.37], [0.01, 0.44, 1, 1.75], [0.24, -0.36, -1, 1.76], [-0.23, 0.42, -1, 1.52],
  [-0.32, -0.72, -1, 0.362], [-0.4, 0.4, 1, 1.92], [0.09, -0.54, -1, 0.48], [-0.3, 0.48, -1, 1.7],
  [-0.38, -0.46, 1, 0.42], [0.17, 0.45, -1, 1.63], [0.05, -0.41, 1, 0.52],
  [0.24, 0.73, 1, 0.363], [0.46, -0.34, -1, 2.5], [0.33, 0.62, -1, 0.5], [0.1, -0.45, 1, 1.5],
  [0.3, 0.77, -1, 0.344], [0.64, -0.53, 1, 1.7], [-0.32, 0.45, -1, 1.36],
  [-0.35, -0.59, 1, 0.355], [-0.47, 0.41, -1, 2], [-0.15, -0.83, 1, 0.42], [-0.68, 0.43, 1, 1.93],
  [-0.32, -0.43, -1, 0.459], [0.16, 0.54, 1, 2.2], [0.57, -0.24, 1, 1.37], [-0.23, 0.081, -1, 0.83],
  [-0.028, -0.61, 1, 0.384], [-0.41, 0.44, -1, 1.91], [0.12, -0.45, 1, 0.4],
  [0.34, 0.48, -1, 0.321],
];

function dot(layout: Layout | undefined, t: number, aspect: number): Vec {
  if (!layout) return [0.05, 0.08, 0.9];
  const { layers, eye, forward, right, up, lens } = camera(layout, aspect, t);
  const [x, y, z, k] = layers[1]!;
  const a = x + (layout.roleX + layout.dot[0]) * k - eye[0];
  const b = y + (layout.roleY + layout.dot[1]) * k - eye[1];
  const project = (v: Vec) => a * v[0] + b * v[1] + (z - eye[2]) * v[2];
  const size = lens / project(forward);
  return [project(right) * size / aspect, project(up) * size, 0.83];
}

function track(t: number, aspect: number, anchor: Vec): Vec {
  const i = clamp(Math.round((t - 16) / 4), 0, path.length - 1);
  const local = t - 16 - i * 4;
  const next = path[i]!;
  const last = path[i - 1] ?? [0.06, 0.38, 1, 1];
  const glide = (line: number[], p: number): Vec => {
    const u = line[0]!;
    const v = line[1]!;
    const lift = 0.416 - 0.098 * clamp(1.56 - aspect);
    return [mix(u, v, p), line[2]! * (lift + sin(p * PI * 2) * 0.012), 1.5 + 0.11 * cos(t * 1.3)];
  };
  const a = glide(last, 1 + local / 4);
  const b = glide(next, local / 4);
  const f = ease(-0.79, 0.79, local);
  const d = mix(next[3], b[2], ease(0, 0.8, abs(local)));
  const x = mix(a[0], b[0], f) - (a[0] + b[0]) * (2 * f * (1 - f)) * clamp(2.1 - 1.3 * aspect);
  const dip = next[2] === last[2] && next[3] < 0.7 ? 1 - ease(0, 0.74, abs(local)) : 0;
  const bank = 0.11 * (1 - ease(0, 1.37, abs(t - 114)));
  const y = mix(a[1], b[1], f) * (1 - dip) - bank + 0.038 * sin(t * 4) * (4 * f * (1 - f));
  const birth = ease(14.68, 15.76, t);
  const home = ease(132.58, 135.53, t);
  const u = birth * (1 - home);
  return [mix(anchor[0], x, u), mix(anchor[1], y, u) + sin(home * PI) * 0.35, mix(anchor[2], d, u)];
}

export function birdPosition(t: number, aspect: number) {
  return track(t, aspect, [0, 0, 1]);
}

function pose(t: number, aspect: number, anchor: Vec) {
  const [x, y, z] = track(t, aspect, anchor);
  const before = track(t - 0.136, aspect, anchor);
  const after = track(t + 0.136, aspect, anchor);
  const dx = (after[0] - before[0]) * aspect * 0.63;
  const dy = (after[1] - before[1]) * 0.63;
  // Keep the beak turning toward the viewer when a climb crosses the vertical.
  const dz = (before[2] - after[2]) * 0.12 * ease(0.023, 0.13, abs(dx)) + 0.016 + abs(dy) * 0.06;
  const pitch = Math.atan2(dy, hypot(dx, dz) + 0.023);
  const yaw = Math.atan2(dz, dx);
  const flyby = 1 - ease(0.36, 0.96, z);
  const climb = clamp(1.15 - aspect) * ease(0.03, 0.12, dy);
  const tilt = (0.84 + 0.32 * sin(t * 1.632) + climb) * Math.tanh(dx * 13 / clamp(aspect, 0.4, 1));
  const roll = mix(0.81 * sin(2.21 * t) + 0.24 * cos(PI * t / 4), tilt, flyby);
  const bank = mix(-2.07, roll, ease(0.065, 0.51, abs(t - 120)));
  const stroke = t * PI * 3.5 + 0.61 * sin(t * 3);
  const flap = (0.26 + ease(-0.32, 0.64, sin(t * 3.27)) * 0.54) * (1 - 0.64 * flyby);
  const span = Math.min(aspect * 0.9, 1);
  const open = ease(14.63, 15.43, t) * (1 - ease(134.54, 135.6, t));
  const size = 0.13 * span * open;
  const a = cos(yaw);
  const b = sin(yaw);
  const c = cos(pitch);
  const d = sin(pitch);
  const r = cos(bank);
  const s = sin(bank);
  const transform = ([u, v, w]: Vec): Vec => {
    const up = v * r - w * s;
    const side = v * s + w * r;
    const f = u * c - up * d;
    const depth = z - size * (f * b + side * a);
    return [x * depth + size * (f * a - side * b) / aspect,
      y * depth + size * (u * d + up * c - 0.047 * flap * sin(stroke)), depth];
  };
  return { transform, stroke, flap, size, z, open };
}

const vertex = `
attribute vec3 position;
attribute vec3 paper;
attribute vec3 seam;
attribute float material;
attribute float shade;
uniform vec2 offset;
varying vec3 uvw;
varying vec3 edge;
varying float dye;
varying float light;
void main() {
  gl_Position=vec4(position.xy*2.,.99994*position.z-.035,position.z);
  gl_Position.xy+=offset*position.z;
  uvw=paper;
  edge=seam;
  dye=material;
  light=shade;
}`;
const fragment = `
precision highp float;
varying vec3 uvw;
varying vec3 edge;
varying float dye;
varying float light;
uniform vec3 cool;
uniform vec3 warm;
uniform float size;
uniform float chapter;
uniform vec2 echo;
void main(){
  float line=min(edge.x,min(edge.y,edge.z));
  if(dye<0.){
    float intensity=max(0.,(1.-uvw.x)*(1.-abs(uvw.y)/max(edge.x,1.e-6)));
    vec3 trail=mix(cool,warm,uvw.z);
    gl_FragColor=vec4((trail+.22*pow(intensity,5.))*intensity*intensity*.86,0.);
    return;
  }
  vec3 ink=vec3(.021,.035,.08);
  vec3 ivory=vec3(1.,.964,.87);
  vec3 c=mix(ink+cool*.28,ivory,light);
  if(dye>.5)c=mix(ink,cool,.24+light*.62);
  if(dye>1.5)c=mix(ink,warm,.5+light*.46);
  if(dye>2.5)c=ink+cool*.12;
  if(dye>3.5)c=mix(ivory,warm,.09);
  if(dye>4.5)c=warm;
  vec2 printUV=uvw.xz*vec2(48.,53.);
  float tone=1.-smoothstep(.16,.28,length(fract(printUV)-.5));
  float hatching=step(.86,fract(uvw.x*43.+uvw.z*22.));
  float detail=smoothstep(65.,166.,size);
  c*=1.-detail*(tone*.27+hatching*.12)*(1.-light);
  vec2 dial=vec2(uvw.x+.171,abs(uvw.z)-.776);
  float radius=length(dial);
  if(radius<.102 && detail>0.){
    float sector=mod(.5+atan(dial.x,dial.y+1.e-7)*1.27323954,8.);
    float hand=abs(fract(sector)-.5);
    vec3 leaf=mix(ink,warm,step(floor(sector),chapter));
    float ray=1.-smoothstep(.086,.094,radius+hand*.162);
    float disc=1.-smoothstep(.024,.031,radius);
    float halo=smoothstep(.08,.09,radius)*(1.-smoothstep(.091,.1,radius));
    c=mix(c,ink,detail*(.45*halo+.64*disc));
    c=mix(c,leaf,detail*ray*smoothstep(.017,.028,radius));
    c=mix(c,ivory,detail*(1.-smoothstep(.008,.012,radius)));
  }
  c=mix(ink,c,smoothstep(.12,1.27,line));
  c+=mix(cool,warm,step(0.,uvw.z))*exp(-line*.92)*.67;
  if(uvw.x>.33 && uvw.x<.54 && abs(uvw.z)>.045){
    vec2 d=(uvw.xy-vec2(.442,.083))*vec2(1.,1.05);
    float eye=length(d);
    c=mix(c,mix(ivory,warm,.42),1.-smoothstep(.024,.028,eye));
    c=mix(c,ink,1.-smoothstep(.017,.019,eye));
    c=mix(c,ivory,1.-smoothstep(.005,.008,length(d-vec2(.007,.006))));
  }
  if(echo.x!=0.){
    float raster=length(fract(mat2(.87,.5,-.5,.87)*gl_FragCoord.xy*.225)-.5);
    if(raster>.56*echo.y)discard;
    vec3 plate=echo.x<0.?vec3(1.,.08,.38):vec3(.125,.86,1.);
    c=mix(ink,plate,(.14+.78*step(.47,c.g))*(1.-.42*tone));
  }
  gl_FragColor=vec4(c,.5);
}`;

function streamer(t: number, stroke: number, s: number): Vec {
  return [-1.01, 0.08 + 0.068 * sin(t * 3), s * (0.352 + 0.043 * sin(stroke - 0.8))];
}

type Point = Vec & { paper?: Vec };

function folds(flight: ReturnType<typeof pose>, t: number, face: (a: Point, b: Point, c: Point, tag: number) => void) {
  const { stroke, flap, open } = flight;
  const bill: Vec = [0.672, 0.05, 0];
  const nose: Vec = [0.531, 0.117, 0];
  const brow: Vec = [0.37, 0.195, 0];
  const chest: Vec = [0.28, -0.158, 0];
  const throat: Vec = [0.51, -0.04, 0];
  const ridge: Vec = [-0.044, 0.103, 0];
  const belly: Vec = [-0.065, -0.111, 0];
  const back: Vec = [-0.4, 0.015, 0];

  for (const s of [-1, 1]) {
    const jaw: Vec = [0.534, 0.046, s * 0.108];
    const cheek: Vec = [0.32, 0.056, s * 0.133];
    const shoulder: Vec = [0.205, 0.059, s * 0.139];
    const hip: Vec = [-0.275, -0.002, s * 0.081];
    face(nose, bill, jaw, 2);
    face(bill, throat, jaw, 5);
    face(jaw, nose, brow, 3);
    face(brow, jaw, cheek, 3);
    face(cheek, jaw, throat, 2);
    face(cheek, throat, chest, 2);
    face(brow, ridge, shoulder, 1);
    face(brow, cheek, shoulder, 1);
    face(cheek, shoulder, chest, 4);
    face(chest, shoulder, belly, 0);
    face(shoulder, ridge, hip, 1);
    face(shoulder, hip, belly, 0);
    face(ridge, hip, back, 3);
    face(hip, belly, back, 0);

    const fan = 0.92 + 0.1 * sin(stroke - 0.8);
    const fork = streamer(t, stroke, s);
    const feather: Vec = [-0.57, 0.032, s * 0.252 * fan];
    const notch: Vec = [-0.54, 0.015, s * 0.03];
    face(hip, feather, back, 0);
    face(back, notch, feather, 1);
    const vane: Vec = [-0.755, fork[1] * 0.58, s * 0.217 * fan];
    face(notch, fork, vane, 2);
    face(notch, vane, feather, 0);
    face(vane, fork, feather, 1);

    const angle = mix(1.46, 0.21 + flap * sin(stroke) + s * 0.062 * cos(t * 2.1), open);
    const wrist = mix(1.38, 0.074 + flap * sin(stroke - 0.71), open);
    const wing = (x: number, height: number, span: number): Point => {
      const arm = Math.min(0.43, span);
      const hand = span - arm;
      const lift = arm * sin(angle) + hand * sin(wrist);
      const width = arm * cos(angle) + hand * cos(wrist);
      const p: Point = [x - hand * 0.16 * cos(stroke) * flap, 0.05 + lift + height, s * (0.112 + width)];
      p.paper = [x, 0.05 + height, s * (0.112 + span)];
      return p;
    };
    const elbow = wing(0.304, 0.019, 0.38);
    const joint = wing(0.075, 0.106, 0.51);
    const tip = wing(-0.381, -0.027, 1.17);
    const corner = wing(-0.072, 0.027, 0.865);
    const bar = wing(-0.257, -0.027, 0.456);
    const fold = wing(-0.015, 0.008, 0.291);
    face(shoulder, elbow, fold, 4);
    face(elbow, joint, fold, 1);
    face(shoulder, fold, hip, 0);
    face(fold, joint, hip, 3);
    face(hip, joint, bar, 1);
    face(elbow, joint, corner, 0);
    face(joint, corner, tip, 4);
    face(joint, bar, tip, 0);
    face(bar, tip, wing(-0.329, -0.047, 0.763), 2);
  }
}

const colors: [Vec, Vec][] = [
  [[0.08, 0.94, 1], [1, 0.61, 0.12]],
  [[0.16, 0.71, 1], [1, 0.33, 0.05]],
  [[0.31, 0.83, 1], [1, 0.71, 0.25]],
  [[0, 1, 0.92], [1, 0.32, 0.34]],
  [[0.06, 1, 0.77], [1, 0.83, 0.28]],
  [[0.32, 0.67, 1], [1, 0.37, 0.73]],
  [[0.13, 0.69, 0.94], [1, 0.54, 0.23]],
  [[0.4, 0.88, 1], [1, 0.72, 0.17]],
];

export function bird(gl: WebGLRenderingContext, layout?: Layout) {
  const program = gl.createProgram();
  for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'Bird shader');
  const names = ['position', 'paper', 'seam', 'material', 'shade'];
  const inputs = names.map((name) => gl.getAttribLocation(program, name));
  const size = gl.getUniformLocation(program, 'size');
  const chapter = gl.getUniformLocation(program, 'chapter');
  const offset = gl.getUniformLocation(program, 'offset');
  const echo = gl.getUniformLocation(program, 'echo');
  const cool = gl.getUniformLocation(program, 'cool');
  const warm = gl.getUniformLocation(program, 'warm');
  const stride = 11;
  const data = new Float32Array(stride * (64 * 3 + 12 * trailSegments));
  const buffer = gl.createBuffer();

  function draw(t: number, aspect: number) {
    if (t <= 14.63 || t >= 135.6) return;
    let anchor: Vec = [0, 0, 1];
    if (t < 16.25 || t > 132) anchor = dot(layout, t, aspect);
    const flight = pose(t, aspect, anchor);
    const height = gl.drawingBufferHeight;
    let count = 0;
    function put(p: Vec, local: Point, a: number, b: number, c: number, dye: number, shade: number) {
      data.set(p, count);
      data.set(local.paper ?? local, count + 3);
      data[count + 6] = a;
      data[count + 7] = b;
      data[count + 8] = c;
      data[count + 9] = dye;
      data[count + 10] = shade;
      count += stride;
    }
    folds(flight, t, (a, b, c, dye) => {
      const p = flight.transform(a);
      const q = flight.transform(b);
      const r = flight.transform(c);
      const u = (q[0] / q[2] - p[0] / p[2]) * aspect;
      const v = q[1] / q[2] - p[1] / p[2];
      const w = (p[2] - q[2]) / flight.z;
      const x = (r[0] / r[2] - p[0] / p[2]) * aspect;
      const y = r[1] / r[2] - p[1] / p[2];
      const z = (p[2] - r[2]) / flight.z;
      const nx = v * z - w * y;
      const ny = w * x - u * z;
      const nz = u * y - v * x;
      const lit = 0.67 + 0.38 * Math.sign(nz) * (ny - 0.5 * nx + 0.33 * nz) / (hypot(nx, ny, nz) || 1);
      const area = abs(nz) * height;
      put(p, a, area / (hypot(u - x, v - y) || 1), 0, 0, dye, lit);
      put(q, b, 0, area / (hypot(x, y) || 1), 0, dye, lit);
      put(r, c, 0, 0, area / (hypot(u, v) || 1), dye, lit);
    });
    const body = count / stride;
    const trail = Array.from({ length: trailSegments + 1 }, (_, i) => {
      const time = t - i * 0.345 / trailSegments;
      const frame = i === 0 ? flight : pose(time, aspect, anchor);
      return [-1, 1].map((s) => frame.transform(streamer(time, frame.stroke, s)));
    });
    for (const side of [0, 1]) {
      const end = (i: number) => {
        const f = i / trailSegments;
        const p = trail[i]![side]!;
        const a = trail[Math.max(0, i - 1)]![side]!;
        const b = trail[Math.min(trailSegments, i + 1)]![side]!;
        const x = (a[0] / a[2] - b[0] / b[2]) * aspect;
        const y = a[1] / a[2] - b[1] / b[2];
        const width = ease(-0.062, 0.135, f) * (1 - f * 0.58) * flight.size * 0.066;
        const scale = width / (hypot(x, y) || 1);
        return (v: number) => put([p[0] - y * scale * v / aspect, p[1] + x * scale * v, p[2]],
          [f, v * width, side], width, 0, 0, -1, 0);
      };
      let start = end(0);
      for (let i = 1; i <= trailSegments; i++) {
        const finish = end(i);
        start(-1);
        start(1);
        finish(-1);
        finish(-1);
        start(1);
        finish(1);
        start = finish;
      }
    }

    const index = [32, 48, 60, 76, 88, 104, 120, Infinity].findIndex((s) => t < s);
    gl.useProgram(program);
    gl.uniform1f(chapter, index);
    gl.uniform3fv(cool, colors[index]![0]);
    gl.uniform3fv(warm, colors[index]![1]);
    gl.uniform1f(size, flight.size * height / flight.z);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, count), gl.STREAM_DRAW);
    inputs.forEach((loc, i) => {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, i < 3 ? 3 : 1, gl.FLOAT, false, stride * 4, [0, 3, 6, 9, 10][i]! * 4);
    });
    const reflection = 1 - ease(0.06, 0.48, abs(t - 88));
    if (reflection > 0) {
      for (const side of [-1, 1]) {
        gl.uniform2f(echo, side, reflection);
        gl.uniform2f(offset, side * (0.53 + 0.14 * reflection), side * 0.17);
        gl.drawArrays(gl.TRIANGLES, 0, body);
        gl.clear(gl.DEPTH_BUFFER_BIT);
      }
      gl.uniform2f(echo, 0, 0);
      gl.uniform2f(offset, 0, 0);
    }
    gl.drawArrays(gl.TRIANGLES, 0, body);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLES, body, count / stride - body);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ZERO);
    for (const loc of inputs) gl.disableVertexAttribArray(loc);
  }
  function dispose() {
    gl.deleteProgram(program);
    gl.deleteBuffer(buffer);
  }
  return { draw, dispose };
}
