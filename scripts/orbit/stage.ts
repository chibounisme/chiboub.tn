import { common } from './light.ts';

const stage = common + `
uniform float chapter;
uniform float clock;
uniform float pulse;
uniform float motion;
uniform vec3 dawn;
uniform vec3 dusk;
uniform mat4 model;
uniform float age;
uniform float opacity;
uniform vec3 mark;
uniform float plate;

mat2 spin(float a){
  float s=sin(a), c=cos(a);
  return mat2(c,s,-s,c);
}
`;

export function worldFragment(environment: string) {
  return stage + environment + `
uniform vec2 caption;
uniform vec4 contact;
varying vec2 uv;
void main(){
  vec2 q=(uv-.5)*vec2(aspect,1.);
  vec3 ray=normalize(forward*lens+q.x*right+q.y*up);
  vec3 color=world(q,ray,eye,clock,pulse);
  vec2 delta=(uv-.5-caption)*vec2(1.95,3.41);
  float pool=1.-smoothstep(.15,1.,length(delta));
  color*=1.-(.12+.37*smoothstep(.16,.63,dot(color,vec3(.24,.62,.14))))*pool*(1.-motion);
  if(contact.w>0. && (chapter==2.||chapter==6.)){
    vec2 foot=(q-contact.xy*vec2(aspect,1.))/max(.001,contact.z);
    float ao=exp(-dot(foot*vec2(2.04,6.4),foot*vec2(2.04,6.4)));
    color*=1.-.93*ao*contact.w;
    if(chapter==6.){
      float wave=foot.y+.038*sin(foot.x*16.-clock*4.)-.19*foot.x*foot.x;
      color+=vec3(.61,.89,1.)*.53*contact.w*exp(-abs(wave)*25.-abs(foot.x)*1.16);
    }
  }
  gl_FragColor=vec4(color,.536+.065*motion);
}`;
}

export const kineticVertex = stage + `
attribute vec3 position;
attribute vec3 normal;
attribute float center;
varying vec3 point;
varying vec3 direction;
varying vec3 local;
varying float depth;
void main(){
  float seed=fract(62.313*center+chapter*.109);
  float a=age<2.? age:4.-age;
  float loose=1.-smoothstep(-.21,.68+seed*.25,a);
  float signT=age<2.?-1.:1.;
  vec3 p=position-vec3(center,0.,0.);
  vec3 n=normal;
  mat2 pitch=spin((seed-.5)*1.84*loose);
  mat2 yaw=spin(signT*loose*(1.32+2.*seed));
  p.yz=pitch*p.yz;
  n.yz=pitch*n.yz;
  p.xz=yaw*p.xz;
  n.xz=yaw*n.xz;
  p+=vec3(center,(seed-.51)*loose*.91,-loose*seed*.61);
  if(chapter==1. && clock<4.){
    p.x+=sign(center+.3)*loose*.96;
    p.z+=sign(center+.3)*.24*loose;
  }
  if(chapter==3.) p.y+=sin(clock*3.4+center*5.)*.012;
  if(chapter==5.) p-=vec3(.033,.048,.091)*plate;
  if(chapter==7.) p.y+=.14*center*center*loose;
  if(chapter==5.) p.z+=.016*sin(floor(clock*12.)*.63+center*18.)*pulse;
  local=position;
  point=(model*vec4(p,1.)).xyz;
  direction=mat3(model)*n;
  gl_Position=project(point);
  depth=gl_Position.w;
}`;

export const kineticFragment = stage + `
varying vec3 point;
varying vec3 direction;
varying vec3 local;
varying float depth;
void main(){
  vec3 v=normalize(eye-point);
  vec3 n=normalize(direction);
  vec3 r=reflect(-v,n);
  float front=abs(dot(n,normalize(model[2].xyz)));
  float cap=smoothstep(.60,.99,front);
  float edge=pow(sat(1.-abs(dot(v,n))),3.);
  vec3 key=normalize(.6*up+right*(.46*sin(clock*.91)-.4)-.65*forward);
  float lambert=sat(dot(key,n));
  float band=dot(r,up);
  float side=dot(r,right);
  float strip=.63*exp(-abs(band-.56)*16.)+.44*exp(-abs(side-.41)*23.);
  float spec=pow(sat(dot(key,r)),35.);
  float bevel=1.-smoothstep(.17,.4,abs(front-.63));
  float x=local.x-.65*local.y;
  float sweep=x-1.36*(age-1.84);
  float polish=exp(-abs(sweep)*6.);
  float ripple=.5+.5*sin(x*3.+clock*1.6);
  vec3 tint=mix(dawn,dusk,.26+.32*ripple);
  vec3 metal=tint*(.081+.19*lambert+.41*strip+.29*edge)+spec;
  float foil=exp(-abs(local.z+.013)*850.)+.58*exp(-abs(local.z+.019)*875.);
  metal+=foil*tint*.94+vec3(.08,.14,.26)*strip;
  float grain=hash(floor(local.xy*1536.))-.5;
  vec3 bright=mix(vec3(1.),dawn,.26);
  vec3 enamel=bright*(.66+.28*lambert)+.12*dusk*ripple;
  if(chapter==1.){
    enamel=mix(dawn*.42+.67,dusk*.56+.58,smoothstep(-.06,.12,x));
    enamel*=.93+.07*step(.5,fract(local.y*254.));
  }else if(chapter==2. || chapter==7.){
    float leaf=.51+.21*sin(17.*local.y+band*4.+side)+.106*grain;
    enamel=mix(vec3(1.,.56,.12),vec3(1.,1.,.87),leaf);
    if(chapter==2.) enamel=mix(enamel,vec3(1.,.97,.91),.6);
    metal=mix(.16*dusk,dawn,sat(.11+.53*lambert+strip))+dawn*foil;
  }else if(chapter==3.){
    float oil=.5+.5*sin(14.*local.y+5.*local.x+clock*1.73+side);
    enamel=mix(dusk,dawn,oil)*.45+vec3(.67,.63,.68);
    metal+=.22*mix(dawn,dusk,ripple)*sin(15.*side);
  }else if(chapter==4.){
    enamel=mix(vec3(.86,1.,.96),dawn,.22+.08*sin(local.y*550.));
  }else if(chapter==5.){
    enamel=mix(vec3(1.,.91,.17),vec3(.96,.99,1.),step(-.055,local.y-.052*local.x));
    metal=dusk*(.18+.57*step(.33,lambert));
  }else if(chapter==6.){
    enamel=vec3(1.,.96,.82)-.06*grain;
    metal=mix(vec3(.13,.038,.24),dawn,.38*lambert+strip);
  }
  vec3 color=mix(metal,enamel,cap);
  color+=bevel*(.47*bright+.51*strip+.21*edge)+.042*grain;
  color+=polish*(.22+.24*pulse)*bright+.18*spec+.047*pulse*tint;
  if(chapter==5. && plate>.5){
    float screen=step(.48,fract(local.x*76.+local.y*39.));
    color=mix(vec3(.047,.006,.117),vec3(.97,.07,.39),screen*.48+.32);
  }
  if(mark.z>0. && distance(local.xy,mark.xy)<mark.z){
    float gather=smoothstep(1.73,1.98,age);
    vec3 lamp=vec3(1.,.61,.096)*(.98+.31*pulse);
    color=mix(color*(chapter==0.?.12:.83),lamp,gather);
  }
  float coc=clamp((depth-focus)/max(depth,.002),-1.,1.);
  gl_FragColor=vec4(color*opacity,.5+.33*coc*(.51+.49*motion));
}`;

export const legendVertex = stage + `
attribute vec2 position;
uniform float halfHeight;
varying vec2 uv;
void main(){
  uv=position;
  vec2 xy=vec2(2.*position.x-1.,(1.-2.*position.y)*halfHeight);
  vec3 p=vec3(xy,.012);
  p.y+=sign(xy.y)*.18*motion;
  gl_Position=project((model*vec4(p,1.)).xyz);
}`;

export const legendFragment = stage + `
uniform sampler2D print;
uniform vec3 banner;
varying vec2 uv;
void main(){
  float ink=texture2D(print,uv).a;
  float shadow=texture2D(print,uv-vec2(.00087,.0021)).a;
  float entry=.22+.13*(uv.y>.5?1.:0.);
  float alpha=smoothstep(entry,entry+.37,age)*(1.-smoothstep(3.21,3.77,age))*opacity;
  float u=uv.x-.5;
  vec2 box=vec2(abs(u),abs(uv.y-banner.x));
  vec3 accent=mix(dawn,vec3(1.),.38);
  vec3 color=uv.y<.44?accent:vec3(1.,.995,.958);
  if(chapter==5.){
    float dx=box.x-.48*u*(uv.y-banner.x);
    if(dx<banner.y+.04 && box.y<banner.z+.008){
      float edge=max(dx-banner.y-.033,box.y-banner.z);
      vec3 yellow=mix(vec3(1.,.87,.025),vec3(1.,.54,.064),.5+u);
      vec3 black=vec3(.037,.008,.114);
      gl_FragColor=vec4(mix(yellow,black,max(ink,step(0.,edge))),alpha);
      return;
    }
  }else if(chapter==7.){
    float x=box.x-banner.y;
    float line=exp(-box.y*525.)*smoothstep(.021,.056,x)*(1.-smoothstep(.193,.32,x));
    float jewel=1.-smoothstep(.009,.013,abs(x-.045)+box.y*.55);
    if(max(line,jewel)>.05){
      gl_FragColor=vec4(dawn,alpha*max(line,jewel));
      return;
    }
  }
  if(max(ink,shadow)<.01)discard;
  gl_FragColor=vec4(color*min(1.,ink*1.55),max(ink,shadow*.78)*alpha);
}`;

export const pageVertex = stage + `
attribute vec2 position;
varying vec2 uv;
varying float strength;
void main(){
  uv=position;
  float side=position.y<.5?1.:-1.;
  float t=clock*.47+chapter*2.37;
  float a=(position.x-.5)*2.97+.46*sin(t*.74);
  float p=(.5-position.y)*2.;
  float bank=.13*sin(.4*t)+motion*.42*side;
  vec3 v=vec3(sin(a)*(1.55*aspect),p*.72+side*.38,1.18+cos(a)*.27);
  v.y+=.142*sin(a*2.3+t*2.4+p*2.)+.11*motion;
  v.xy=spin(bank)*v.xy;
  v.z+=.19*cos(2.*a+p*4.+t);
  vec3 pos=eye+(right*v.x/lens+up*v.y/lens+forward*v.z)*focus;
  gl_Position=project(pos);
  strength=smoothstep(.0,.17,position.x)*(1.-smoothstep(.83,1.,position.x));
}`;

export const pageFragment = stage + `
uniform sampler2D print;
varying vec2 uv;
varying float strength;
void main(){
  if(abs(uv.y-.4861)<.014)discard;
  float alpha=texture2D(print,uv).a;
  float p=fract(uv.x*.75-.18*clock+uv.y*.42);
  vec3 color=mix(dawn,dusk,uv.y);
  float bright=.76+1.44*exp(-abs(p-.5)*18.);
  float edge=smoothstep(.015,.046,abs(uv.y-.4861));
  float visibility=chapter==6.?.14*smoothstep(.4,1.,motion):.073+.27*motion;
  gl_FragColor=vec4(color*strength*alpha*bright*visibility*edge,0.);
}`;

export const handwriting = stage + `
varying vec2 uv;
uniform vec2 bird;
float beam(vec2 p,vec2 a,vec2 b) {
  vec2 u=b-a;
  return length(p-a-u*sat(dot(p-a,u)/max(.00001,dot(u,u))));
}
vec2 curve(vec2 a,vec2 b,vec2 c,float t) {
  return mix(mix(a,b,t),mix(b,c,t),t);
}
vec3 write(vec2 p,vec2 a,vec2 b,vec2 c,float t,vec3 ink){
  vec2 tip=curve(a,b,c,t);
  vec2 u=tip;
  float tail=0.;
  for(int i=1;i<=9;i++){
    float h=float(i)/9.;
    vec2 v=curve(a,b,c,max(0.,t-h*.54));
    float d=beam(p,u,v);
    tail=max(tail,(1.-h)*exp(-d*742.));
    u=v;
  }
  vec2 d=p-tip;
  float light=exp(-length(d)*76.)+.46*exp(-abs(d.y)*474.-abs(d.x)*41.);
  return ink*(1.64*tail+light)+vec3(exp(-length(d)*244.));
}
void main(){
  vec2 scale=vec2(aspect,1.);
  vec2 p=(uv-.5)*scale;
  vec4 dest=project((model*vec4(mark.xy,0.,1.)).xyz);
  vec2 end=.5*dest.xy*scale/dest.w;
  float progress=smoothstep(.82,2.,age);
  vec3 gold=vec3(1.,.607,.125);
  vec3 c;
  if(chapter==1.){
    float reach=min(.71,.46*aspect);
    vec2 left=vec2(-reach,end.y-.072);
    vec2 right=vec2(reach,end.y-.072);
    c=write(p,left,left+vec2(.15,-.047),end,progress,vec3(.093,.82,1.));
    c+=write(p,right,right+vec2(-.15,-.047),end,progress,gold);
  }else{
    vec2 start=bird*scale;
    vec2 arc=mix(start,end,.43)+vec2((chapter==0.?.23:-.14)*min(aspect,1.),chapter==0.?-.091:.073);
    c=write(p,start,arc,end,progress,gold);
  }
  float f=smoothstep(.69,.94,age)*(1.-smoothstep(2.,2.41,age));
  float d=length(p-end);
  float ripple=.42*exp(-abs(d-.42*(age-2.))*478.)*exp(-max(0.,age-2.)*5.);
  c=c*f+gold*(ripple+.25*exp(-d*51.)*progress*(1.-smoothstep(3.,3.4,age)));
  gl_FragColor=vec4(c,0.);
}`;
