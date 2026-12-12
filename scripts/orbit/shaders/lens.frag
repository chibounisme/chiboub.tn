in vec2 uv;
out vec4 color;
uniform sampler2D sceneMap;
uniform vec2 sunUV;
uniform vec2 uView;
uniform float uRadius, uProgress, uReturn;

vec3 develop(vec2 coord) {
  vec2 screen=coord-.5;
  float r2=dot(screen,screen);
  float splash=sm(23.41,23.83,t)*sm(24.57,23.96,t);
  vec2 at=coord;
  if (splash>0.) {
    vec2 drops=texture(noiseField,coord*vec2(.11,.18)-vec2(.0,t*.18)).ba-.5;
    at+=drops*.056*splash;
  }
  vec3 col=textureLod(sceneMap,at,0.).rgb;
  vec3 light=textureLod(sceneMap,at,2.).rgb*.39+
             textureLod(sceneMap,at,3.65).rgb*.39+
             textureLod(sceneMap,at,5.4).rgb*.43;
  col+=light*.076+max(vec3(0.),light-.45)*.22;
  col+=vec3(.19,.33,.39)*splash*(.47+.41*fbm(coord*12.+t));
  if(t>23.66) {
    float depth=sm(23.66,24.4,t);
    vec2 beam=coord-vec2(.44,.91);
    float angle=beam.x/(.19+abs(beam.y));
    float luma=fbm(vec2(angle*7.+t*.36,t*.19));
    vec3 rays=vec3(.03,.18,.21)*(.21+luma*luma)*sm(.76,.08,length(beam));
    col=mix(col,col*vec3(.84,.95,1.03)+rays,depth);
  }
  vec2 dst=at-sunUV;
  float flare=sm(.83,.38,length(sunUV-.5))*sm(8.1,4.2,t);
  col+=warm*flare*(.08*exp(-290.*abs(dst.y)-3.2*abs(dst.x))+.06*exp(-9.*length(dst)));
  col*=1.-.64*r2;
  col*=mix(vec3(.88,.915,.981),vec3(1.05,.99,.98),sm(.1,.9,lum(col)));
  col=mix(vec3(lum(col)),col,1.+.11*sm(23.91,23.5,t)*sm(.62,.08,lum(col)));
  col=clamp(col*.85,vec3(0.),vec3(40.));
  col=clamp(col*(2.51*col+.03)/(col*(2.43*col+.59)+.14),0.,1.);
  col=pow(col,vec3(.46));
  col+=vec3(.012,.019,.027)*(1.-col);
  return col+(noise(gl_FragCoord.xy)-.5)*.009;
}

vec3 hash(vec2 p) {
  vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xxy + q.yzz) * q.zyx);
}

float stars(vec2 p, float size) {
  vec2 cell = p / size;
  vec3 seed = hash(floor(cell));
  vec2 offset = (fract(cell) - 0.1 - seed.xy * 0.8) * size;
  return seed.z * seed.z * exp(-dot(offset, offset) / (0.35 + seed.z));
}

float orbit(vec2 p, float angle, vec2 axes, float t, float mask) {
  vec2 axis = vec2(cos(angle), sin(angle));
  vec2 q = vec2(dot(axis, p), dot(vec2(-axis.y, axis.x), p));
  vec2 uv = q / axes;
  float distanceToArc = abs(length(uv) - 1.0) / max(length(uv / axes), 0.0001);
  vec2 spark = q - axes * vec2(cos(t), sin(t));
  float d = dot(spark, spark);
  float light = 0.32 * exp(-distanceToArc * 1.7) + 2.2 * exp(-d * 0.31) + 0.45 * exp(-d * 0.012);
  return light * mix(mask, 1.0, smoothstep(-0.1, 0.1, uv.y));
}

void main() {
  float progress = uProgress;
  if (progress >= .94) {
    color=vec4(develop(uv),1.);
    return;
  }
  vec2 p = (uv - 0.5) * uView;
  float r = length(p);
  float edge = r - uRadius;
  float pixel = max(0.6, fwidth(r));
  float outside = smoothstep(-pixel, pixel, edge);
  float glass = 1.0 - smoothstep(0.62, 0.94, progress);
  vec3 amber = vec3(1.0, 0.62, 0.28);
  vec3 ice = vec3(0.35, 0.78, 1.0);
  vec3 sun = mix(amber, ice, uReturn);
  vec3 fill = mix(ice, amber, uReturn);
  vec3 rgb = vec3(0.0);

  if (outside > 0.0) {
    float glow = exp(-abs(edge) / (40.0 + uRadius * 0.26));
    float dust = stars(p / (1.0 + progress * progress * 0.4), 28.0) * 0.34
               + stars(p / (1.0 + progress * progress * 1.7), 64.0) * 0.72;
    rgb = vec3(0.012, 0.027, 0.071) + vec3(0.036, 0.072, 0.13) * exp(-r / 290.0)
        + (sun * 0.26 + fill * 0.06) * glow + vec3(0.76, 0.89, 1.0) * dust;
  }

  if (outside < 1.0) {
    vec2 q = p / uRadius;
    float z = sqrt(max(0.0, 1.0 - dot(q, q)));
    vec3 n = vec3(q, z);
    vec2 center = uv - 0.5;
    float magnification = 0.85 * min(uView.x, uView.y) / uRadius;
    float bend = sqrt((1.0 + magnification * magnification) / (1.0 + dot(center, center) * 4.0 * magnification * magnification));
    vec3 ocean = develop(0.5 + center * mix(1.0, bend, glass));
    float rim = pow(1.0 - z, 2.4);
    float key = max(0.0, dot(n, normalize(vec3(-0.48 + 0.37 * progress, 0.56, 0.69))));
    float bounce = max(0.0, dot(n, normalize(vec3(0.55, -0.84, 0.15))));
    vec3 specular = (sun + 0.36) * (pow(key, 160.0) + pow(key, 12.0) * 0.22)
                  + fill * pow(bounce, 16.0) * 0.68;
    vec3 pearl = mix(0.08 * fill, sun + 0.5, pow(key, 3.0));
    ocean = mix(pearl, ocean, smoothstep(0.02, 0.44, progress));
    ocean += (specular + (sun + fill) * rim * 0.46) * glass;
    rgb = mix(ocean, rgb, outside);
  }

  float corona = exp(-abs(edge) / (pixel + 0.65));
  float flare = exp(-abs(p.y) * 0.94 - abs(p.x) / (66.0 + uRadius));
  rgb += sun * (corona * 0.64 + flare * (1.0 - smoothstep(0.04, 0.42, progress))) * glass;
  float rings = 1.0 - smoothstep(0.32, 0.68, progress);
  if (rings > 0.0) {
    float scale = clamp(min(uView.x, uView.y) * 0.001375, 0.5, 0.89) + uRadius * 0.021;
    rgb += sun * rings * orbit(p, 0.49 - 0.84 * progress, vec2(72, 19) * scale, 7.6 * progress, outside);
    rgb += fill * rings * orbit(p, -0.94 + 0.68 * progress, vec2(53, 26) * scale, 3.14 - 6.8 * progress, outside);
  }
  color = vec4(rgb, 1.0);
}
