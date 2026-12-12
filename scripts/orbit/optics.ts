const lighting = `
precision highp float;
uniform sampler2D uFilm;
uniform vec2 uView, uCentre, uCover;
uniform float uTime, uRadius, uReturn;
out vec4 rgba;

float sq(float x) { return x * x; }
float light(float x, float n) { return pow(clamp(x, 0., 1.), n); }
float hash(float x) { return fract(sin(x * 39.147) * 4375.61); }
vec3 sun() { return mix(vec3(1., .658, .275), vec3(.54, .957, 1.), uReturn); }
vec3 film(vec2 uv) {
  vec2 mapped = (uv - .5) * uCover + .5;
  if (max(uCover.x, uCover.y) > 1. && max(abs(mapped.x - .5), abs(mapped.y - .5)) > .5) return vec3(0.);
  return texture(uFilm, mapped).rgb;
}
`;

export const paperVertex = `
precision highp float;
in vec3 position;
out vec2 vUv;
void main() {
  vUv = .5 * position.xy + .5;
  gl_Position = vec4(position.xy, 0., 1.);
}
`;

export const paperFragment = lighting + `
uniform sampler2D uPage, uDetail;
uniform vec2 uOrigin, uDetailSize;
uniform float uZoom, uFocal, uGlyph;
uniform mat3 uSheet;
uniform mat4 uPrevious;
in vec2 vUv;

vec3 streak(sampler2D sheet, vec2 at, vec2 stepUV) {
  vec3 base = texture(sheet, at).rgb;
  if (uTime < .12) return base;
  vec3 mid = texture(sheet, at - .5 * stepUV).rgb + texture(sheet, at + .5 * stepUV).rgb;
  vec3 ends = texture(sheet, at - stepUV).rgb + texture(sheet, at + stepUV).rgb;
  return .32 * base + .23 * mid + .11 * ends;
}

void main() {
  vec2 windowPx = (vUv - .5) * uView;
  vec3 ray = vec3(windowPx, -uFocal);
  vec3 aim = vec3(uCentre - .5 * uView, -uFocal) / uZoom;
  vec3 n = uSheet[2];
  vec3 hit = ray * (dot(n, aim) / dot(n, ray));
  vec2 p = (transpose(uSheet) * (hit - aim)).xy;
  vec3 old = (uPrevious * vec4(p / uGlyph, 0., 1.)).xyz;
  vec2 motion = windowPx - old.xy * uFocal / max(.0001, -old.z);
  vec2 shift = (transpose(uSheet) * vec3(motion, 0.)).xy / uZoom;
  vec2 direction = shift * min(.16, .44 / max(.001, length(shift)));
  direction *= smoothstep(.15, .48, uTime);
  vec2 coord = (uOrigin + p) / uView;
  vec2 closeUV = .5 + p / uDetailSize;
  vec2 bank = min(closeUV, 1. - closeUV);
  float detail = smoothstep(.015, .09, min(bank.x, bank.y)) * smoothstep(1.09, 2.75, uZoom);
  vec3 page = vec3(0.);
  if (detail < 1.) {
    vec2 margin = min(coord, 1. - coord) * uView;
    page = mix(vec3(16., 19., 16.) / 255., streak(uPage, coord, direction / uView),
      smoothstep(0., 2., min(margin.x, margin.y)));
  }
  if (detail > 0.) page = mix(page, streak(uDetail, closeUV, direction / uDetailSize), detail);
  if (uTime < .32) {
    rgba = vec4(page, 1.);
    return;
  }
  float dye = clamp((page.g - .075) * 1.19, 0., 1.);
  vec2 offset = (vUv * uView - uCentre) / min(uView.x, uView.y);
  float d = length(offset);
  float macro = smoothstep(.32, .82, uTime);
  float dissolve = smoothstep(.61, 1.07, uTime);
  vec3 night = vec3(.018, .031, .061) + vec3(.03, .055, .091) * exp(-3.1 * d);
  float drift = .5 + .5 * sin(6. * offset.x - 4. * offset.y + 1.9);
  vec3 sheen = mix(vec3(.32, .54, .78), vec3(.96, .752, .46), drift);
  vec3 tint = mix(vec3(.9, .91, .867), sheen, .52 * macro);
  vec3 base = night + tint * dye * mix(1., .068, dissolve);
  base += .097 * sheen * exp(-4.0 * d) * dissolve;
  base *= 1. - .21 * smoothstep(.19, 1., length(vUv - .5));
  rgba = vec4(mix(page, base, macro), 1.);
}
`;

export const letterVertex = `
precision highp float;
uniform mat4 modelViewMatrix, projectionMatrix;
uniform mat3 normalMatrix;
in vec3 position, normal;
out vec3 vNormal, vEye, vPosition;
void main() {
  vec4 eye = modelViewMatrix * vec4(position, 1.);
  vEye = -eye.xyz;
  vNormal = normalMatrix * normal;
  vPosition = position;
  gl_Position = projectionMatrix * eye;
}
`;

export const letterFragment = lighting + `
uniform float uOpacity;
in vec3 vNormal, vEye, vPosition;
void main() {
  vec3 v = normalize(vEye);
  vec3 n = normalize(vNormal);
  vec3 r = reflect(-v, n);
  float edge = 1. - clamp(dot(n, v), 0., 1.);
  float gold = smoothstep(-.8, .68, r.y - .39 * r.x);
  vec3 alloy = mix(vec3(.105, .245, .43), vec3(.96, .79, .55), gold);
  vec3 sheen = mix(vec3(.88, .91, .93), alloy, .54 + .33 * edge);
  float caustic = light(1. - abs(.62 + r.x * .36 - r.y), 23.);
  float sliver = light(dot(r, normalize(vec3(-.62, .53, .61))), 83.);
  sheen += sun() * (.51 * caustic + 1.32 * sliver);
  float glint = .93 + .07 * sin(51. * vPosition.y + 7. * vPosition.x);
  sheen *= glint * (1. - .65 * smoothstep(.69, 1., uTime));
  rgba = vec4(sheen, uOpacity);
}
`;

export const inkVertex = `
precision highp float;
uniform mat4 modelViewMatrix, projectionMatrix;
uniform vec2 uCentre, uView;
uniform mat4 uPrevious;
uniform float uFocal, uTime;
in vec3 position;
in vec4 aCell, aGrain;
out vec2 vPoint, vAxis;
out vec4 vSeed;
out float vTrail, vSize;
void main() {
  vec3 cell = aCell.xyz;
  cell.z *= smoothstep(.55, 1.07, uTime);
  vec3 eye = (modelViewMatrix * vec4(cell, 1.)).xyz;
  float z = max(-eye.z, .0001);
  vec2 radial = eye.xy * uFocal / z + .5 * uView - uCentre;
  vec3 old = (uPrevious * vec4(cell, 1.)).xyz;
  vec2 movement = eye.xy * uFocal / z - old.xy * uFocal / max(.0001, -old.z);
  vec2 axis = length(movement) > .001 ? normalize(movement) : vec2(1., 0.);
  float dust = aGrain.w;
  float size = aCell.w * uFocal / z;
  if (eye.z > -.0005 || any(greaterThan(abs(radial), uView + size * 3.))) {
    gl_Position = vec4(2., 2., 2., 1.);
    return;
  }
  float r = max(.27, size);
  float blur = length(movement) / r;
  float tail = mix(min(1.85, .21 * blur), min(68., 1.04 * blur), dust);
  vec2 local = position.xy * vec2(1.38 + tail, 1.38);
  eye.xy += (axis * local.x + vec2(-axis.y, axis.x) * local.y) * r * z / uFocal;
  gl_Position = projectionMatrix * vec4(eye, 1.);
  vSeed = aGrain;
  vTrail = tail;
  vPoint = local;
  vAxis = axis;
  vSize = size;
}
`;

export const inkFragment = lighting + `
uniform float uDots;
in vec2 vPoint, vAxis;
in vec4 vSeed;
in float vTrail, vSize;

float field(vec2 p) {
  vec3 a = fract(p.xyx * vec3(.103, .113, .137));
  a += dot(a, a.zyx + 17.2);
  return fract((a.x + a.z) * a.y);
}

float haze(vec2 p) {
  vec2 c = floor(p);
  vec2 a = fract(p);
  a = a * a * (3. - 2. * a);
  float a0 = mix(field(c), field(c + vec2(1., 0.)), a.x);
  float a1 = mix(field(c + vec2(0., 1.)), field(c + vec2(1.)), a.x);
  return mix(a0, a1, a.y);
}

vec3 globe(vec2 surface, float z, float seed, vec3 tint, float hot) {
  vec2 uv = surface * (1.03 + .21 * (1. - z));
  vec2 p = uv * vec2(4.7, 3.9) + vec2(119.3 * seed, .37 * uTime + 32.8 * seed);
  float n = .59 * haze(p) + .26 * haze(p.yx * 2.4) + .15 * haze(p * 6.2);
  float vapor = .61 * n + .39 * haze(p * 7.8 + 3.4 * n);
  float kind = fract(seed * 12.137);
  vec3 deep = vec3(.009, .025, .092);
  vec3 sky = mix(vec3(.147, .42, .83), tint, .57);
  vec3 lightTone = mix(vec3(.87, .91, 1.), sun(), .55 * hot);
  if (kind < .35) {
    float shore = smoothstep(.48, .52, n);
    vec3 sea = mix(deep, sky, .55 * n);
    vec3 stone = mix(tint * .53, lightTone * .67, smoothstep(.47, .8, n));
    vec3 land = mix(sea, stone, shore);
    return mix(land, lightTone, smoothstep(.49, .81, vapor) * .82);
  }
  if (kind < .69) {
    float lat = uv.y + .12 * sin(uv.x * 5. + seed * 5.) + .28 * n;
    float band = .47 + .29 * cos(23. * lat) + .12 * sin(67. * lat + 8. * n);
    vec3 silk = mix(deep, tint, band * (.45 + n));
    return mix(silk, lightTone, .56 * smoothstep(.48, .75, vapor));
  }
  float mountain = .08 + .52 * abs(haze(vec2(p.x, seed)) - .54) + .16 * n;
  float ridge = smoothstep(mountain - .019, mountain + .019, uv.y + .21);
  float dusk = exp(-sq(3.4 * (uv.y - .09)));
  vec3 skyLight = mix(sky * .58, sun() * 1.13, dusk);
  vec3 land = mix(deep, sky * .3, vapor);
  vec3 sea = mix(sky * .23, sun(), haze(vec2(p.x, 29. * uv.y + n)) * .68);
  return mix(sea, mix(land, skyLight, ridge), smoothstep(-.22, -.2, uv.y));
}

void main() {
  vec2 p = vPoint;
  float seed = vSeed.x;
  float hot = smoothstep(.836, .99, seed);
  vec3 flame = mix(vec3(.26, .594, 1.), sun(), smoothstep(.31, .74, seed));
  float tail = vTrail;
  if (vSeed.w > .5) {
    float blade = exp(-3.7 * sq(p.y) - 2.3 * sq(p.x / (1. + tail)));
    float alpha = blade * smoothstep(.47, 1.1, uTime) * min(.92, vSize * 1.7 + .065);
    rgba = vec4(flame * (1.82 + hot), uDots * alpha);
    return;
  }
  float blur = min(.92, tail * .78);
  p.x /= 1. + .54 * tail;
  float d = length(p);
  if (d > 1.3) discard;
  float aa = min(.40, .64 / max(.1, vSize)) + .12 * blur;
  float disk = 1. - smoothstep(1. - aa, 1. + aa, d);
  vec2 q = vAxis * p.x + vec2(-vAxis.y, vAxis.x) * p.y;
  float z = sqrt(max(0., 1. - dot(q, q)));
  vec3 n = vec3(q, z);
  float yaw = 6.283 * vSeed.z + .41 * uTime;
  vec3 ray = normalize(vec3(cos(yaw), sin(yaw), .36));
  float key = clamp(dot(n, ray) * .72 + .34, 0., 1.);
  float spec = light(dot(n, normalize(ray + vec3(0., 0., 1.))), 62.);
  float rim = light(1. - z, 2.);
  float burn = exp(-6. * abs(d - .91)) * max(0., dot(q, ray.xy));
  float reveal = smoothstep(.68, 1.14, uTime);
  vec3 pearl = mix(vec3(.834, .878, .89), flame, .33 + .18 * seed);
  vec2 rot = vec2(q.x * ray.x + q.y * ray.y, q.y * ray.x - q.x * ray.y);
  vec3 gas = mix(vec3(.026, .051, .096), flame, .15 + .35 * key);
  if (vSize > 3. && uTime > .73) {
    vec3 planet = globe(rot, z, seed, flame, hot);
    gas = mix(gas, planet, smoothstep(3., 10., vSize) * smoothstep(.73, .96, uTime));
  }
  vec3 world = gas * (.18 + 1.13 * key);
  world += flame * (1.07 * burn + .14 * rim + .036) * (.57 + hot);
  world += sun() * spec * (.88 + 1.26 * hot);
  world += hot * flame * (.47 + .54 * key) * exp(-1.32 * d);
  vec3 color = mix(pearl * (.81 + .31 * key), world, reveal);
  float alpha = disk * (1. - .17 * blur);
  rgba = vec4(color, alpha * uDots * sqrt(vSeed.y));
}
`;

export const gateVertex = `
precision highp float;
uniform vec2 uCentre, uView;
uniform float uRadius, uTime;
in vec3 position;
out vec2 vUv;
void main() {
  vUv = .5 * position.xy + .5;
  if (uTime < .94) {
    float extent = max(148., uRadius * 9.);
    vec2 lo = max(vec2(0.), (uCentre - extent) / uView);
    vec2 hi = min(vec2(1.), (uCentre + extent) / uView);
    vUv = mix(lo, hi, vUv);
  }
  gl_Position = vec4(2. * vUv - 1., 0., 1.);
}
`;

export const gateFragment = lighting + `
in vec2 vUv;

vec3 wisps(vec2 point, float d, float t) {
  float power = smoothstep(.96, 1.40, t) * (1. - smoothstep(1.41, 1.85, t));
  if (power < .001) return vec3(0.);
  float theta = atan(point.y, point.x) * .15915494 + .5;
  float sector = theta * 394.;
  float id = floor(sector);
  float s = hash(id);
  float r = hash(21.4 * id);
  float a = fract(sector) - .5;
  float beam = exp(-sq(a * (9. + 23. * r)));
  float travel = fract(r + t * (.71 + .41 * s));
  float feather = smoothstep(.05, .54, d) * exp(-sq((d - 1.14 * travel) * 7.));
  vec3 tint = mix(vec3(.18, .55, 1.), sun(), s);
  return power * tint * beam * feather * (.14 + .88 * light(s, 4.));
}

void main() {
  float t = uTime;
  vec2 p = vUv * uView - uCentre;
  float d = length(p);
  float r = uRadius;
  float unit = min(uView.x, uView.y);
  float rho = d / r;
  float escape = smoothstep(1.24, 1.585, t);
  float flight = 1. - smoothstep(1.52, 2.08, t);
  vec3 trails = wisps(p, d / unit, t);
  float core = max(.66, r);
  float scale = .593 * unit / r;
  vec2 radial = 2. * p / uView;
  float gain = sqrt((1. + sq(scale)) / (1. + sq(scale) * dot(radial, radial)));
  vec2 ray = .5 + p / uView * gain;
  vec2 uv = mix(vUv, ray, flight);
  if (t >= 1.585) {
    rgba = vec4(film(uv) + trails, 1.);
    return;
  }

  float rise = smoothstep(.03, .31, t);
  float reveal = smoothstep(.83, 1.31, t);
  float corona = exp(-4.2 * abs(rho - .89));
  float flare = (.7 + .9 * sin(3.14159 * smoothstep(.52, 1.28, t))) * (1. - reveal);
  vec3 blue = vec3(.176, .48, 1.);
  vec3 warm = sun();
  vec3 atmosphere = mix(blue, warm, smoothstep(-.64, .76, (p.y - .63 * p.x) / core));
  float glow = exp(-2.62 * d / (core + 6.));
  float reach = 4. + 19. * smoothstep(.22, .96, t);
  float diamond = exp(-abs(p.y + p.x * .094) / (.64 + .085 * r) - abs(p.x) / (reach + .44 * r));
  diamond += .73 * exp(-abs(p.x - p.y * .094) / (.57 + .065 * r) - abs(p.y) / (.48 * reach + .26 * r));
  float shutter = max(.66, r * mix(.006, .041, smoothstep(1.12, 1.52, t)));
  float h = smoothstep(-shutter, shutter, core - d);
  float rim = exp(-sq((rho - 1.) * 18.));
  float outer = (.19 * corona + .13 * glow + .47 * rim) * (1. - escape);
  vec3 glint = warm * flare * (1.79 * diamond + .86 * glow);
  vec3 air = atmosphere * outer + glint + trails;
  float alpha = max(h, max(air.r, max(air.g, air.b)) * .86);
  if (alpha < .002 || rise == 0.) discard;
  vec3 color = vec3(0.);
  if (h > 0.) {
    vec3 terrain = vec3(0.);
    if (t >= .83) terrain = film(uv);
    float fresnel = light(rho, 4.);
    vec3 planet = terrain + .22 * terrain * (1. - terrain) * (1. - escape);
    planet += atmosphere * (.51 * fresnel + .024) * (1. - escape);
    color = mix(warm * 1.62, planet, reveal);
  }
  rgba = vec4((color * h + air) / max(.01, alpha), rise * min(1., alpha));
}
`;
