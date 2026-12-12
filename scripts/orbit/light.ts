import { grade } from './grade.ts';

export const screen = `
attribute vec2 position;
varying vec2 uv;
void main() {
  uv = position * .5 + .5;
  gl_Position = vec4(position,0.,1.);
}`;

export const common = `
precision highp float;
uniform vec3 eye;
uniform vec3 right;
uniform vec3 up;
uniform vec3 forward;
uniform vec3 fire;
uniform float aspect;
uniform float lens;
uniform float focus;
uniform float mood;
uniform float time;
uniform float glow;
const vec3 paper = vec3(.063,.075,.063);
const vec3 honey = vec3(1.,.545,.18);
const vec3 sea = vec3(.16,.68,.72);
float gather(float x){return smoothstep(11.91,13.33,time-x*.41);}
float sat(float t){return clamp(t,0.,1.);}
float sq(float t){return t*t;}
float hash(vec2 p){
  vec3 k=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  k+=dot(k,k.yzx+33.33);
  return fract((k.x+k.y)*k.z);
}
float noise(vec2 p){
  vec2 u=floor(p);
  vec2 v=fract(p);
  v=v*v*(3.-2.*v);
  return mix(mix(hash(u),hash(u+vec2(1.,0.)),v.x),
             mix(hash(u+vec2(0.,1.)),hash(u+1.),v.x),v.y);
}
vec4 project(vec3 p){
  vec3 v=p-eye;
  float z=dot(v,forward);
  return vec4(2.*lens*vec2(dot(v,right)/aspect,dot(v,up)),.99994*z-clamp(focus*.035,.009,.28),z);
}
`;

export const background = common + `
varying vec2 uv;
uniform sampler2D copy;
uniform vec4 page;
void main() {
  vec2 q=(uv-.5)*vec2(aspect,1.);
  vec3 v=normalize(forward*lens+q.x*right+q.y*up);
  vec2 p=vec2(v.x,v.y)+eye.xy*.018+vec2(-time*.009,.02);
  float dust=noise(p*3.)+.45*noise(p*6.3)+.14*noise(p*23.);
  float beam=p.x-.37*p.y+.017*time;
  float rays=noise(vec2(beam*21.,.088*time))*.65+noise(vec2(beam*84.,.19*time))*.20;
  float hot=.35+.65*sin(time*.34-1.1);
  float haze=exp(-4.1*abs(v.y-.08+sin(v.x*5.+time*.11)*.047));
  vec3 gas=mix(vec3(.069,.31,.32),vec3(.58,.26,.09),smoothstep(.1,.8,v.x*.7+hot*.48+.17));
  vec3 c=vec3(.009,.017,.026)+gas*(.08+.31*haze+.23*rays)*sq(dust);
  c+=vec3(.05,.23,.285)*(.093+sq(rays)*.75)*smoothstep(-.05,.42,v.y+.27*v.x);
  c+=honey*.087*exp(-abs(v.x-.35)*3.)*haze;
  c=mix(paper,c,mood);
  float fade=(1.-smoothstep(1.45,5.72,time))+smoothstep(19.15,22.87,time);
  float coc=mood;
  if(fade>0. && v.z<0.){
    vec2 xy=eye.xy+v.xy*((page.w-eye.z)/v.z);
    vec2 at=.5+(xy-page.xy)/vec2(aspect*page.z,-page.z);
    if(all(greaterThan(at,vec2(0.))) && all(lessThan(at,vec2(1.)))){
      vec4 text=texture2D(copy,at);
      c=mix(c,text.rgb,text.a*fade);
      coc*=1.-text.a*fade;
    }
  }
  gl_FragColor=vec4(c,mix(.5,1.,coc));
}
`;

export const letterVertex = common + `
attribute vec3 position;
attribute vec3 normal;
attribute float pigment;
uniform vec4 transform;
varying vec3 surface;
varying vec3 face;
varying float ink;
varying float localZ;
void main(){
  vec3 p = position * transform.w + transform.xyz;
  p.z+=position.z*transform.w*(smoothstep(2.81,5.5,time)*(1.-smoothstep(19.35,22.02,time))-1.);
  surface=p;
  localZ=position.z;
  face=normal;
  ink=pigment;
  gl_Position=project(p);
}
`;

export const letterFragment = common + `
varying vec3 surface;
varying vec3 face;
varying float ink;
varying float localZ;
uniform float layer;
void main(){
  vec3 delta=eye-surface;
  vec3 n=normalize(face);
  vec3 v=normalize(delta);
  float depth=dot(-delta,forward);
  float coc=clamp((depth-focus)/max(depth,.001)*1.15,-1.,1.);
  vec3 base=mix(vec3(.64,.68,.63),vec3(.926,.926,.887),sat((ink-.64)/.286));
  vec3 key=normalize(vec3(-.66+.26*sin(time*.44),.62,.57));
  vec3 reflection=reflect(-v,n);
  vec3 spark=fire-surface;
  float sd=length(spark);
  vec3 toLight=spark/max(.0001,sd);
  float direct=sat(dot(toLight,n));
  float strength=glow/(1.+sd*sd*9.2);
  float spec=pow(sat(dot(reflection,toLight)),28.);
  float rim=pow(1.-sat(dot(v,n)),2.6);
  float front=smoothstep(.77,1.,n.z);
  vec3 light=vec3(.385,.45,.48)+sat(dot(n,key))*vec3(.86,.76,.58);
  float glint=pow(sat(dot(reflection,normalize(vec3(-.47,.44,.78)))),48.);
  float panel=exp(-abs(reflection.y+.16)*15.)+.65*exp(-abs(reflection.z-.42)*21.);
  float copper=exp(-abs(reflection.x-.31+.14*sin(time*.6))*16.);
  float cut=abs(localZ);
  float foil=exp(-abs(cut-.024)*610.)+.6*exp(-abs(cut-.033)*860.);
  float bore=smoothstep(9.,10.09,time)*(1.-smoothstep(12.3,12.8,time))*(1.-smoothstep(.204,.258,length(surface.xy)));
  float theta=atan(surface.y,surface.x);
  float band=fract(cut*12.+.1*sin(theta*3.-time));
  float ridge=exp(-abs(band-.46)*69.);
  float bars=smoothstep(.54,.93,sin(theta*109.))*smoothstep(.68,.91,band);
  float wave=.5+.5*cos(3.*theta-time*1.97+cut*14.);
  float grain=noise(surface.xy*1930.+surface.z*840.)-.5;
  float brush=noise(vec2(40.*(surface.x+surface.y),cut*1080.));
  vec3 wall=vec3(.042,.097,.114)*(.62+1.1*sat(dot(n,key))+.37*brush);
  wall+=vec3(.16,.54,.56)*(.065+panel*.48);
  wall+=honey*(.48*copper+foil*(.48+.87*copper));
  wall+=vec3(.21,.52,.57)*rim*.4;
  wall+=bore*(mix(sea,honey,wave)*(.05+.54*ridge+.22*bars)*(1.+.22*wave));
  wall+=bore*sea*.35*pow(1.-wave,3.);
  vec3 enamel=mix(vec3(.81,.88,.84),vec3(1.,.925,.776),sat(surface.x*.2+.42));
  enamel*=light;
  enamel+=vec3(.48,.31,.14)*glint;
  vec3 c=mix(wall,enamel,front);
  float edge=(1.-abs(n.z-.64)*2.4);
  c+=max(0.,edge)*(vec3(.9,.72,.42)*(.29+.73*panel+glint)+vec3(.16,.31,.36)*rim);
  c+=honey*strength*(.12+direct*1.04+spec*1.23)*(1.-.87*bore);
  c+=.042*grain;
  if(layer>1.5){
    float form=gather(surface.x);
    float amount=1.-smoothstep(7.,8.58,time)*(1.-form);
    if(layer>2.5) amount=form*(1.-smoothstep(18.6,20.9,time));
    if(amount<.001 || amount<hash(floor(surface.xy*960.+localZ*10.))) discard;
    float gleam=surface.x-.56*surface.y-1.24*(time-15.4);
    vec3 sheen=honey*.37*exp(-abs(gleam)*4.)+sea*.22*exp(-abs(gleam+.54)*3.);
    c*=1.-.135*front;
    c+=front*(sheen+vec3(.08,.096,.104)*(.5+.5*sin(10.*surface.y+time)))+honey*6.*form*(1.-form);
  }
  float fog=1.-exp(-.042*max(0.,depth-focus*.84));
  c=mix(c,vec3(.038,.093,.104),fog*.82);
  gl_FragColor=vec4(mix(base,c,mood),.5+.493*coc*mood);
}
`;

export const dustVertex = common + `
attribute vec3 position;
attribute float kind;
uniform float resolution;
uniform vec3 trail[16];
uniform vec4 title;
varying vec3 tint;
varying float energy;
void main(){
  vec3 p=position;
  float k=kind;
  p.y+=sin(p.x*7.+time*.31+k*15.)*.069;
  p.x+=sin(p.z*3.+time*.64+k*11.)*.046;
  float r=.0018+.0028*k;
  vec3 col=mix(sea,vec3(1.,.77,.34),smoothstep(.1,.62,k));
  float amount=.42+.31*sin(time*1.9+k*22.);
  if(kind>=3.){
    float phase=position.y;
    float t=time-12.;
    float angle=(position.x-.5)*8.37+.21*t;
    float a=angle*1.9+phase*.88-t*.57;
    float h=(.74+phase*.94)*sin(a)+.52*sin(angle*2.8+t*.47);
    float spread=pow(position.z,4.);
    p=vec3(angle, h*.51-.19+spread*(kind-3.5), -4.76-.68*phase-.28*cos(a*2.));
    float warm=smoothstep(-.58,.58,sin(a+angle+t*.39));
    col=mix(sea,vec3(1.,.69,.32),warm);
    r=.0058+.009*pow(kind-3.,6.);
    amount=smoothstep(10.,12.4,time)*(1.-smoothstep(16.82,19.4,time));
    amount*=1.03*(.68+.46*sin(position.x*230.+t*2.3))+.44*spread;
  }else if(kind>=2.){
    float f=kind-2.;
    p=vec3(position.xy,.004)*title.w+title.xyz;
    float form=gather(p.x);
    float loose=1.-smoothstep(.01,.94,form);
    float a=f*6.2832+loose*5.+position.z*.7;
    p+=vec3(cos(a)*.64,sin(a)*.79,position.z*1.96-1.)*(.48+position.z)*loose;
    p.y+=.41*loose*sin(p.x*2.6+time*2.);
    col=mix(sea,vec3(1.,.63,.27),smoothstep(.13,.8,f+form*.35));
    r=.0045+.004*position.z;
    amount=smoothstep(9.1,11.6,time)*(1.-smoothstep(.70,1.,form))*(.44+form);
  }else if(kind>=1.){
    float d=kind-1.;
    int i=int(d*15.);
    vec3 q=mix(trail[i],trail[i+1],fract(d*15.));
    float wobble=d*(.016+.014*sin(time*3.+d*5.));
    p=q+vec3(cos(d*9.+time),sin(d*14.-time*2.),0.)*wobble;
    p+=position*d*(.003+.029*d);
    r=.0018+.0016*(1.-d);
    col=mix(vec3(1.,.71,.25),sea,d);
    amount=glow*(1.-d)*.55;
  }
  gl_Position=project(p);
  float z=max(.0001,gl_Position.w);
  float blur=abs(clamp(1.-focus/z,-1.,1.));
  if(kind>=2.) blur*=.34;
  float size=clamp(resolution*(r*lens/z+.017*blur),1.5,57.);
  gl_PointSize=size;
  tint=col;
  energy=mood*amount*min(1.,z*2.3)/(1.+blur*3.6)*(1.-smoothstep(2.,13.,z));
}
`;

export const dustFragment = `
precision mediump float;
varying vec3 tint;
varying float energy;
void main(){
  vec2 d=gl_PointCoord*2.-1.;
  float r=dot(d,d);
  gl_FragColor=vec4(tint*energy*(1.-smoothstep(.32,1.,r)),0.);
}
`;

export const finish = common + `
uniform sampler2D source;
uniform vec2 pixel;
varying vec2 uv;
  ` + grade + `
void main(){
  vec4 sample0=texture2D(source,uv);
  float coc=abs(sample0.a-.5)*2.;
  vec3 c=sample0.rgb;
  float points=smoothstep(10.65,12.63,time)*(1.-smoothstep(17.9,19.45,time));
  coc*=1.-points*.78*smoothstep(.18,.52,max(c.r,c.g));
  float factor=1.;
  float radius=.011*pow(coc,1.26)+pixel.y*mix(.23,.61,mood);
  vec2 span=vec2(1./aspect,1.)*radius;
  vec2 dir=vec2(.88,.48);
  vec3 bloom=vec3(0.);
  for(int i=0;i<16;i++){
    float r=sqrt((float(i)+.5)/16.);
    vec4 a=texture2D(source,uv+span*dir*r);
    float weight=smoothstep(-.26,.15,.093+abs(a.a-.5)*2.-r*coc);
    c+=a.rgb*weight;
    factor+=weight;
    dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
    vec3 b=texture2D(source,uv+dir*r*vec2(.026/aspect,.026)).rgb;
    bloom+=max(vec3(0.),b-.58);
  }
  c/=factor;
  c+=bloom*(.03*mood);
  vec4 p=project(fire);
  vec2 q=(uv-.5)*vec2(aspect,1.);
  vec2 d=(uv-.5-.5*p.xy/max(.01,p.w))*vec2(aspect,1.);
  float f=length(d);
  float halo=.1*exp(-f*8.)+.4*exp(-f*49.)+.97*exp(-f*221.);
  float line=.49*exp(-abs(d.y)*749.-abs(d.x)*7.);
  float axial=.23*exp(-abs(d.x)*670.-abs(d.y)*32.);
  c+=glow*smoothstep(.12,.4,p.w)*(honey*(halo+line+axial)+vec3(1.,.93,.82)*exp(-f*442.));
  c=processFilm(c,q);
  c*=1.-mood*.32*smoothstep(.3,1.1,length(q));
  c+=.015*mood*(hash(gl_FragCoord.xy+floor(time*24.))-.5);
  gl_FragColor=vec4(c,1.);
}
`;
