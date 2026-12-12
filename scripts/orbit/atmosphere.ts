import { common } from './light.ts';

export function motes() {
  const geometry = [];
  const quad = [[-1, -1], [1, -1], [-1, 1], [-1, 1], [1, -1], [1, 1]];
  for (let id = 0; id < 864; id++) {
    for (const corner of quad) geometry.push(...corner, id);
  }
  return new Float32Array(geometry);
}

const air = common + `
uniform vec3 dawn;
uniform vec3 dusk;
uniform float chapter;
uniform float clock;
uniform float pulse;
uniform float motion;
varying vec2 uv;
varying vec3 tint;
varying vec3 seed;
varying float opacity;
`;

export const airVertex = air + `
attribute vec2 corner;
attribute float id;
void main(){
  vec3 rnd=vec3(hash(vec2(id,1.)),hash(vec2(id,3.)),hash(vec2(id,4.)));
  seed=rnd;
  uv=corner;
  float angle=6.28318*rnd.x;
  float speed=.057+rnd.y*.065;
  float stage=clock*.25;
  float surge=floor(stage+.5)+smoothstep(.22,.78,fract(stage+.5))-1.;
  float z=fract(rnd.z-clock*speed-.29*surge)*2.6+.12;
  float a=angle+.066*clock;
  float r=.13+.81*rnd.y;
  vec2 p=vec2(cos(a),sin(a))*r;
  p-=.086*eye.xy;
  float size=.0013+.0021*rnd.x;
  float bright=.43+.28*motion;
  vec2 span=vec2(1.+11.*motion,1.);
  tint=mix(dawn,dusk,rnd.z);
  if(chapter==0.){
    p+=vec2(.02*sin(clock*1.32+id),.06*cos(clock*1.02+id));
    bright*=.81+.32*pulse;
    tint+=.26;
  }else if(chapter==1.){
    p=vec2(sign(p.x)*(.15+abs(p.x)),p.y);
    span=vec2(3.+14.*motion,.7);
    a=atan(p.y,p.x);
    tint=mix(dawn,dusk,step(0.,p.x));
    bright*=.95;
  }else if(chapter==2.){
    z=.31+2.3*rnd.z;
    p=vec2(2.4*(rnd.x-.5),fract(rnd.y+.054*clock)-.5)*1.3;
    p+=vec2(.039*cos(clock+angle),.047*sin(.84*clock+id))-.133*eye.xy;
    size=.00152+.0025*rnd.z;
    span=vec2(1.);
    tint=vec3(1.,.83,.46);
    bright*=.14+.67*pow(.5+.5*sin(6.*p.x-3.*p.y+.36*clock),4.);
  }else if(chapter==3.){
    span=vec2(.51+.46*sin(2.1*clock+id),1.);
    size=.009+.035*sq(rnd.x);
    a+=clock*(rnd.z-.41)*1.7;
    bright*=.7+.47*sin(2.4*clock+id);
    p.x*=1.67;
  }else if(chapter==5.){
    size=.0013+motion*.002;
    span=vec2(8.+68.*motion,1.);
    a=atan(p.y,p.x);
    bright*=.064+.72*motion;
  }else if(chapter==6.){
    z=1.41+rnd.z*.5;
    float x=clock*.078-.76-.042*id;
    p=z*vec2(x*aspect,.312+.085*sin(1.6+x*4.)+(.1*rnd.y-.05));
    a=.18*sin(clock+id*.47);
    span=vec2(1.,.52);
    size=(.021+.022*rnd.z)*min(1.,aspect);
    tint=mix(vec3(.025,.013,.157),vec3(1.,.89,.67),smoothstep(11.57,12.32,clock));
    bright=.86;
  }else{
    z=fract(rnd.z-.088*clock)*2.6+.29;
    p=vec2(1.41*(rnd.x-.5)+.102*sin(clock*1.6+id),fract(rnd.y-.19*clock)-.51);
    size=.004+.008*sq(rnd.x);
    a+=clock*(rnd.x-.42)*3.2;
    span=vec2(.27+.28*sin(6.*clock+id),1.);
    float foil=pow(.5+.5*cos(5.*clock+id),3.);
    bright*=.42+foil;
    tint=mix(vec3(.9,.27,.04),vec3(1.,.92,.46),foil);
  }
  float coc=sat(abs(z-1.)/z);
  float blur=1.+3.*sq(coc);
  if(chapter==6.)blur=1.;
  vec2 screen=p/z;
  float clear=smoothstep(.05,.51,length(screen*vec2(1./aspect,1.67)));
  float falloff=smoothstep(.14,.47,z)*(1.-smoothstep(2.43,2.71,z));
  opacity=bright*clear*falloff/blur;
  mat2 spin=mat2(cos(a),sin(a),-sin(a),cos(a));
  vec2 extent=p+spin*(corner*span*size*blur);
  gl_Position=vec4(2.*extent/vec2(aspect,1.),.99994*z-.035,z);
}
`;

export const airFragment = air + `
void main(){
  float d=length(uv);
  float a=1.-smoothstep(.05,1.,d);
  vec3 c=tint;
  if(chapter==3.){
    vec2 u=uv*.5+.5;
    float y=u.y-.5;
    float slab=min(min(u.x,u.y),1.-u.x-u.y);
    if(slab<0.)discard;
    a=.21+.57*exp(-slab*37.)+.41*step(0.,y);
    c+=.33*exp(-slab*57.);
  }else if(chapter==6.){
    float wing=abs(uv.x);
    float flap=.64*sin(clock*5.+seed.z*32.);
    float h=uv.y-wing*flap-.37*sin(3.14159*wing);
    a=(1.-smoothstep(.03,.21,abs(h)))*(1.-wing*wing);
  }else if(chapter==7.){
    a=1.-smoothstep(.32,.91,max(abs(uv.x),abs(uv.y)));
    c+=.52*step(0.,uv.x+uv.y*.27);
  }
  gl_FragColor=vec4(c,a*opacity);
}`;
