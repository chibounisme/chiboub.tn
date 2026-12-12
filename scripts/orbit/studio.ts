import { common } from './light.ts';

export const shadowVertex = `
attribute vec3 position;
uniform mat4 world;
uniform mat4 lightSpace;
void main(){
  gl_Position=lightSpace*world*vec4(position,1.);
}`;

export const shadowFragment = `
precision highp float;
void main(){
  vec2 z=fract(gl_FragCoord.z*vec2(1.,255.));
  gl_FragColor=vec4(z.x-z.y/255.,z.y,0.,1.);
}`;

const studio = common + `
uniform mat4 world;
uniform mat4 view;
uniform mat4 lightSpace;
uniform vec3 sun;
uniform float clock;
uniform float chapter;
uniform float pulse;
uniform float signal;
uniform vec4 contact;
uniform bool mirror;
uniform vec3 dawn;
uniform vec3 dusk;
varying vec3 point;
varying vec3 normalW;
varying vec3 base;
varying vec3 local;
varying vec3 projected;
varying float finish;
`;

export const surfaceVertex = studio + `
attribute vec3 position;
attribute vec3 normal;
attribute vec3 pigment;
attribute float coating;
void main(){
  vec3 p=position;
  vec3 n=normal;
  if(chapter==6. && p.y>-.32 && coating>.5){
    p.z+=.058*sin(8.*p.x+clock*3.6)*abs(p.x);
    n.x+=.27*cos(8.*p.x+clock*3.6)*abs(p.x);
  }
  local=p;
  point=(world*vec4(p,1.)).xyz;
  normalW=mat3(world)*n;
  base=pigment;
  finish=coating;
  projected=(lightSpace*vec4(point,1.)).xyz*.5+.5;
  gl_Position=view*vec4(point,1.);
  if(mirror){
    float k=chapter==6.?.62:.88;
    gl_Position.y=2.*contact.y*(1.+k)*gl_Position.w-k*gl_Position.y;
  }
  gl_Position.z=gl_Position.w*.99994-.14;
}`;

export const surfaceFragment = studio + `
uniform sampler2D shadow;
uniform float opacity;
float visibility(float nl) {
  float vis=0.;
  float z=projected.z-(.0016+.0023*(1.-nl));
  for(int x=-1;x<=1;x++){
    for(int y=-1;y<=1;y++){
      vec2 tap=projected.xy+vec2(float(x),float(y))*.00198;
      float d=dot(texture2D(shadow,tap).rg,vec2(1.,1./255.));
      vis+=smoothstep(z-.00068,z+.00068,d);
    }
  }
  return vis/9.;
}
vec3 studioLight(vec3 r,float blur) {
  float a=r.y+.22*r.x+.045*sin(clock*1.4);
  float b=r.x-.31*r.z-.07*cos(clock*.77);
  vec3 sky=mix(.086*dusk,vec3(.23,.31,.53),smoothstep(-.3,.75,a));
  float roof=1.-smoothstep(.05,.087+blur,abs(a-.64));
  float wall=1.-smoothstep(.042,.097+blur,abs(b-.71));
  float black=1.-smoothstep(.014,.033+blur*.42,abs(a-.43));
  float floorLight=1.-smoothstep(.008,.038+blur,abs(a+.42));
  float stripe=exp(-abs(sin(17.*b-1.4*r.z))*8.)*smoothstep(.36,.87,-r.y);
  vec3 c=sky+vec3(1.26,1.08,.86)*roof*1.85 + .96*dawn*wall;
  c+=floorLight*(.32+.85*dusk)+.58*stripe;
  return mix(c,vec3(.016,.019,.026),black);
}
void main(){
  vec3 v=normalize(vec3(0.,0.,4.)-point);
  vec3 n=normalize(normalW);
  if(dot(n,v)<0.)n=-n;
  float grain=hash(floor(local.xy*1130.)+floor(local.z*163.))-.5;
  float foil=step(finish,.5);
  float bone=step(.5,finish)*(1.-step(1.5,finish));
  float lit=step(1.5,finish)*(1.-step(2.5,finish));
  float prism=step(2.5,finish);
  float rough=.13+.3*bone+.04*grain;
  vec3 r=reflect(-v,n);
  float nv=sat(dot(n,v));
  float edge=pow(1.-nv,3.);
  float nl=sat(dot(n,sun));
  float rim=sat(dot(n,normalize(vec3(.73,.47,-.63))));
  float highlight=pow(sat(dot(n,normalize(v+sun))),mix(145.,15.,rough));
  float vis=visibility(nl);
  vec3 env=studioLight(r,rough*.26);
  vec3 pigment=base;
  if(chapter==2. && bone>.5){
    float vein=noise(local.xy*5.+.45*noise(local.xy*22.));
    pigment*=vec3(1.,.96,.88)-.19*exp(-60.*abs(vein-.52));
  }
  if(chapter==6. && bone>.5){
    pigment*=.92+.05*sin(local.y*458.)+.028*sin(local.x*530.);
  }
  vec3 fresnel=mix(mix(vec3(.045),pigment,foil),vec3(.98),edge);
  vec3 key=vec3(1.12,.99,.87)*vis;
  vec3 diffuse=key*(nl*1.1)+vec3(.135,.163,.231)*(.87+.39*n.y)+dawn*.085+dusk*rim*.42;
  vec3 light=pigment*diffuse*(1.-foil*.59);
  light+=env*fresnel*(1.-.49*bone)+key*highlight*(.71+foil*1.3);
  light+=dawn*rim*rim*.59+dusk*edge*.71;
  if(lit>.5){
    float bright=.52+.46*pulse+.65*pow(.5+.5*sin(6.*local.y-5.*clock),9.);
    if(chapter==4.)bright=.13+signal*2.9;
    light=base*bright+vec3(.17*sq(bright));
  }
  if(prism>.5){
    vec3 oil=.5+.5*cos(nv*10.+clock*.6+vec3(.2,2.1,4.2));
    light+=oil*(.11+.42*edge)+.07*env;
    if(chapter==0.)light+=base*(.11+pulse*.54);
    if(chapter==4. && local.z>.4)light+=vec3(.19,.58,.83)*signal;
  }
  vec3 color=pow(max(vec3(0.),light/(.81+.67*light)),vec3(.455));
  if(chapter==5. || (chapter==2. && clock>4. && clock<8.) || (chapter==6. && clock>8. && clock<12.)){
    float ink=smoothstep(.1,.175,nv);
    color=mix(vec3(.021,.014,.083),floor(color*5.+.6)/5.,ink);
    if(chapter==2.)color=mix(.066*dawn,dawn,edge+.2*nl+.35*highlight);
  }
  float depth=(4.-point.z)/4.;
  if(mirror){
    float d=abs(local.y+(chapter==2.?.92:.58));
    float stripe=noise(vec2(gl_FragCoord.x*.037,gl_FragCoord.y*.63+clock*2.));
    float strength=chapter==6.?.33*smoothstep(.14,.76,stripe):.29;
    gl_FragColor=vec4(color*.9,contact.w*strength*exp(-d*1.44));
  }else{
    gl_FragColor=vec4(opacity*(color+grain*.036),.5+.19*clamp(depth-1.,-.93,.94));
  }
}`;
