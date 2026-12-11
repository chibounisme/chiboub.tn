export const skyVertex = `
attribute vec2 point;
varying vec2 uv;
void main(){
  uv = point * 0.5 + 0.5;
  gl_Position = vec4(point,0.,1.);
}`;

const noise = `
precision highp float;
varying vec2 uv;
uniform sampler2D grain;
mat2 turn(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
float sat(float a){return clamp(a,0.,1.);}
float sq(float x){return x*x;}
float n(vec2 p){return texture2D(grain,(p+.5)/256.).r;}
float cloud(vec2 p){
  mat2 m=mat2(1.61,1.19,-1.19,1.61);
  float a=.5*n(p);
  p=m*p+7.21; a+=.25*n(p);
  p=m*p+4.39; a+=.125*n(p);
  p=m*p+7.4; a+=.0625*n(p);
  p=m*p+8.9; a+=.03125*n(p);
  return a+.015625*n(m*p);
}
`;

// Cache the fine dust and distant stars once. Only the foreground needs to move.
export const nebula = noise + `
vec3 stars(vec2 p,float threshold, float brightness){
  vec4 r=texture2D(grain,(floor(p)+.5)/256.);
  vec2 q=fract(p)-.12-.76*r.gb;
  float d=dot(q,q);
  float glow=.0013/(d+.0008);
  glow+=.26*exp(-d*28.)+.38*exp(-abs(q.x*q.y)*2600.-d*15.);
  vec3 temperature=mix(vec3(.47,.73,1.),vec3(1.,.8,.63),r.a);
  return temperature*glow*smoothstep(threshold,1.,r.r)*brightness;
}
void main(){
  vec2 p=(uv-.5)*vec2(2.9,1.55);
  vec2 t=turn(-.48)*p+vec2(.13,-.19);
  vec2 w=vec2(cloud(t*3.4+7.),cloud(t*4.9-3.))-.5;
  vec2 q=t+.25*w;
  float f=cloud(q*6.+w*2.);
  float k=cloud(q*16.+w*4.);
  float dust=cloud(t*26.+w*8.+f*2.);
  float band=exp(-abs(q.y+.125*sin(q.x*3.5)+.15*(f-.48))*4.);
  float arm=exp(-abs(q.y+.12*sin(q.x*3.5)+.055)*17.);
  float lane=smoothstep(.48,.72,f*.48+dust*.52);
  float ridges=pow(max(0.,f*.52+k*.32+dust*.16),3.);
  vec3 gas=mix(vec3(.10,.48,.76),vec3(.92,.38,.20),smoothstep(.26,.66,cloud(q*3.+6.)+.15*w.x));
  vec3 col=vec3(.006,.011,.036)+vec3(.012,.037,.072)*k*1.4;
  col+=gas*(.13+band*1.9)*ridges;
  col+=vec3(.22,.28,.42)*(ridges+.12)*band;
  col+=vec3(.64,.57,.48)*arm*ridges;
  col+=vec3(.024,.06,.105)*pow(sat(1.-abs(f-.57)*12.),4.)*band;
  col*=1.-.82*lane;
  col+=stars(p*405.,.74,.58+band);
  col+=stars(p*128.,.87,1.3);
  col+=stars(p*37.,.966,1.78);
  gl_FragColor=vec4(col,1.);
}
`;

export const skyFragment = noise + `
uniform sampler2D dust;
uniform sampler2D atlas;
uniform vec4 view;
uniform vec4 portal;
uniform vec4 aim;
uniform float scene;
#define aspect view.x
#define time view.y
#define warp view.z
#define phase view.w
const float PI=3.14159265;
const vec3 ice=vec3(.22,.69,1.);
const vec3 amber=vec3(1.,.47,.14);
float fade(float d, float w) {return 1.-smoothstep(0.,w,d);}
vec3 sky(vec2 p){
  vec3 a=texture2D(dust,1.-abs(1.-mod(.5+p/vec2(2.9,1.55),2.))).rgb;
  if(scene==1.) a=a.brg*vec3(1.12,1.07,1.);
  if(scene==2.) a=a.rbg*vec3(1.14,.86,1.52);
  if(scene==3.) a=a.gbr*vec3(1.08,1.32,1.85);
  if(scene==4.) a=a.bgr*vec3(1.,.92,1.2);
  return a;
}
vec3 flare(vec2 d,vec3 col,float size){
  vec2 q=d/size;
  float r=length(q);
  float halo=.14/(.03+r*r)+.11*exp(-r*.38);
  float rays=exp(-abs(q.y)*110.-abs(q.x)*.48)+.38*exp(-abs(q.x)*67.-abs(q.y)*2.2);
  return col*(halo+rays)+vec3(1.,.90,.79)*fade(r,.31);
}
vec3 moon(vec3 back,vec2 d,float s,vec3 light){
  vec2 q=d/s;
  float r=length(q);
  if(r>1.04)return back;
  vec3 normal=vec3(q,sqrt(max(0.,1.-r*r)));
  float rock=cloud(q*4.+normal.z)+.18*n(q*48.);
  vec3 m=vec3(.018,.022,.047)+vec3(.66,.72,.83)*rock*max(0.,dot(normal,light));
  return mix(back,m,fade(r-.97,.065));
}
vec3 earth(vec3 back,vec2 p,bool home){
  vec2 center=home?vec2(0.,-.49):vec2(.12,-1.349-.086*phase);
  float rad=home?.79:1.28;
  vec2 v=(p-center)/rad;
  float r=length(v);
  vec2 sun=center+normalize(vec2(-.45,.91))*rad*1.013;
  if(home)sun=vec2(-.59,.067);
  vec3 light=normalize(vec3(-.59,.64,-.73));
  float daylight=sat(.53+dot(v,light.xy)*.54);
  vec3 c=back;
  if(r<1.){
    float z=sqrt(1.-r*r);
    vec3 normal=vec3(v,z);
    float incidence=dot(normal,light);
    float day=smoothstep(-.25,.23,incidence);
    vec2 yz=turn(home?.13:.49)*vec2(v.y,z);
    float lon=atan(v.x,yz.y)+(home?.1777:.455+phase*.23);
    float lat=asin(clamp(yz.x,-1.,1.));
    vec2 st=vec2(lon*.5,-lat)/PI+.5;
    vec2 u=vec2(lon,lat);
    vec2 map=texture2D(atlas,st).rg;
    float relief=cloud(u*27.);
    float sand=smoothstep(.1,.34,lat)*fade(lat-.52,.21);
    vec3 land=mix(vec3(.106,.19,.117),vec3(.7,.47,.265),sand)*(.54+relief);
    vec3 sea=vec3(.014,.096,.21)+vec3(.015,.06,.086)*relief;
    float water=pow(max(0.,dot(normal,normalize(light+vec3(0.,0.,1.)))),52.);
    sea+=water*vec3(.95,.80,.57);
    float turbulence=cloud(u*9.+time*.005);
    float layer=cloud(u*24.+turbulence*5.+vec2(time*.018,0.));
    float clouds=smoothstep(.44,.74,layer*.75+turbulence*.25)*(.61+relief*.52);
    c=mix(mix(sea,land,map.r),vec3(.94,.954,1.),clouds);
    c*=vec3(.06,.095,.16)+day*(.32+max(incidence,0.))*.86;
    c+=vec3(.001,.018,.06)+vec3(.03,.13,.29)*day;
    c+=vec3(1.45,.76,.29)*map.g*(1.-day*.8)*(1.-clouds*.6);
    c+=vec3(.95,.37,.13)*pow(sat(1.-abs(incidence)*5.),3.)*.32;
    c+=ice*pow(1.-z,4.)*daylight;
    if(home){
      vec2 delta=u-vec2(.17767,.64233);
      float d=length(delta);
      float pulse=fract(time*.57);
      c+=vec3(.34,1.,.84)*(.00081/(.0001+d*d*4.)+.8*exp(-abs(d-pulse*.20)*490.)*(1.-pulse));
    }
  }
  float edge=abs(r-1.)*rad;
  c+=vec3(.05,.37,1.)*exp(-edge*40.)*(.24+daylight*.66);
  c+=vec3(.55,.91,1.)*exp(-edge*430.)*daylight;
  c+=flare(p-sun,vec3(1.,.72,.48),.127)*(.85+sin(phase*5.)*.12);
  return c;
}
float bands(float r){
  float grooves=n(vec2(r*118.,1.))*n(vec2(r*43.,2.));
  float base=smoothstep(1.19,1.39,r)*fade(r-2.05,.35);
  float gaps=1.-.94*fade(abs(r-1.78)-.019,.012)-.77*fade(abs(r-2.07)-.009,.003);
  return base*gaps*(.32+.5*n(vec2(r*18.,4.))+.65*grooves);
}
vec3 giant(vec3 back,vec2 p){
  float radius=.26+.09*phase;
  vec2 d=p-vec2(min(.40,aspect*.28)-phase*.06,.16+.06*phase);
  vec2 q=turn(-.39)*d/radius;
  vec3 light=normalize(vec3(-.82,.36,.36));
  float r=length(q);
  float ringR=length(q*vec2(1.,4.1));
  vec3 c=back;
  if(r<1.){
    float z=sqrt(1.-r*r);
    vec3 normal=vec3(q,z);
    float angle=atan(q.x,z);
    float y=q.y*.97-.244*z;
    vec2 st=vec2(angle*1.1+time*.026,y*11.);
    float f=cloud(st*2.7);
    float b=y+.055*(f-.45)+.022*sin(3.*st.x+sin(y*28.));
    float stripe=.12*cloud(st*5.)+.33*n(vec2(7.,b*60.))+.48*n(vec2(3.,b*11.));
    vec3 planet=mix(vec3(.24,.118,.144),vec3(1.35,1.13,.82),stripe+.20*f);
    planet=mix(planet,vec3(.25,.52,.67),smoothstep(.55,1.,abs(y))*.84);
    float shade=max(0.,dot(normal,light));
    vec3 ringHit=normal-light*(y/.261);
    float shadow=y<0.?bands(length(ringHit)):0.;
    c=planet*(.055+shade*.94*(1.-.76*shadow))+vec3(.012,.018,.042);
    c+=vec3(.48,.74,1.)*pow(1.-z,3.4)*(.26+shade);
  }
  c+=ice*.16*exp(-abs(1.-r)*28.);
  if(ringR>1.17 && ringR<2.44 && (q.y<0.||r>1.)){
    vec3 pos=vec3(q,-q.y*3.98);
    float lightDist=dot(pos,-light);
    float shadow=lightDist>0.?smoothstep(.92,1.04,length(pos+light*lightDist)):1.;
    float dustiness=bands(ringR);
    vec3 color=mix(vec3(.38,.38,.52),vec3(1.02,.84,.61),dustiness)*(.125+.875*shadow);
    c=mix(c,color,sat(dustiness));
  }
  return c;
}
vec3 eclipse(vec3 back,vec2 p){
  vec2 q=p-vec2(-min(.39,.27*aspect)+phase*.062,.145+.08*phase);
  float r=length(q);
  float a=atan(q.y,q.x);
  float size=.152+phase*.044;
  float edge=r-size;
  float fuzz=n(q*85.+time*.27)+.45*n(q*184.);
  float flame=n(vec2(a*15.,time*.21))+.72*n(vec2(a*67.,time*.41));
  vec3 corona=mix(amber,vec3(1.,.83,.65),sat(1.-abs(edge)*64.));
  vec3 c=back+corona*exp(-abs(edge)*(13.+flame*20.))*(fuzz*.4+.3);
  c+=corona*exp(-abs(edge)*240.)*3.;
  c+=vec3(.9,.36,.12)*exp(-abs(edge)*9.)*flame*.14;
  c=mix(vec3(.018,.009,.026)+ice*exp(-abs(edge)*93.)*.21,c,smoothstep(-.001,.0005,edge));
  c+=flare(q-normalize(vec2(.72,.51))*size,vec3(1.,.64,.44),.096);
  return c;
}
vec3 pulsar(vec3 back,vec2 p){
  vec2 q=turn(.38+.06*sin(time*.62))*(p-vec2(min(.38,aspect*.25),.146));
  float r=length(q), ax=abs(q.y);
  float v=cloud(vec2(q.x*80.,q.y*9.-sign(q.y)*time*1.9));
  float stream=exp(-abs(q.x)/(.003+.063*ax))*(.47+v);
  float filament=exp(-abs(q.x+.023*sin(q.y*35.-time*2.))*87.);
  vec3 c=back+ice*(stream*1.6+filament*.16)*fade(ax,.7);
  c+=vec3(.66,.27,.94)*exp(-abs(length(vec2(q.x,q.y*3.))-.115)*20.)*v;
  c+=ice*.034/(.022+r)+flare(q,vec3(.35,.82,1.),.069+.011*sin(time*4.));
  return c;
}
vec3 singularity(vec2 v, vec3 back, float clock){
  float r=max(.001,length(v)),a=atan(v.y,v.x);
  vec3 c=mix(vec3(.002,.001,.008),back,smoothstep(.995,1.13,r));
  float halo=exp(-abs(1.055-r)*6.);
  c+=amber*(.34*halo+1.6*exp(-abs(1.026-r)*103.));
  float shift=1.-.4*v.x/r;
  float y=v.y+.23*sqrt(max(0.,1.-sq(v.x/3.)));
  float d=length(vec2(v.x,y*6.));
  float arc=1.073+.32*max(0.,v.y)/r;
  float t=abs(r-arc);
  float folded=exp(-t*12.)*smoothstep(-.08,.26,v.y);
  folded+=exp(-abs(r-1.11)*23.)*smoothstep(0.,.43,-v.y)*.51;
  float stream=cloud(vec2(d*2.65,sin(a)*1.45-clock*.85));
  float disk=exp(-abs(y)*6.7)*fade(d-1.88,2.82)*(.44+1.5*stream);
  disk*=.77+.78*n(vec2(d*7.6-clock*.7,sin(a)*2.));
  float lens=folded*(.72+cloud(vec2(t*13.,a*2.-clock*.72)));
  float plasma=shift*(disk+lens);
  c+=vec3(1.,.32,.064)*plasma+vec3(.57,.79,.86)*plasma*plasma*.54;
  c+=vec3(.66,.21,.047)*shift*exp(-abs(v.y+.19)*1.65)*fade(r-1.,5.)*.31;
  c+=amber*exp(-abs(r-1.002)*205.)+vec3(.84,.55,.13)*.14*halo;
  return c;
}
void main(){
  vec2 d=(uv-.5)*vec2(aspect,1.);
  vec2 p=turn(aim.z)*d*aim.w+aim.xy;
  vec2 s=turn(sin(scene*3.8)*.32)*p;
  vec3 col=sky(s);
  if(portal.w>0. && portal.w<.52){
    col=vec3(0.);
  } else if(scene==0.||scene==5.){
    col=moon(col,p-vec2(min(.37,aspect*.27),.269),.043,vec3(-.93,-.22,.26));
    col=earth(col,p,scene==5.);
  } else if(scene==1.){
    col+=flare(p-vec2(-.51,.219),vec3(.63,.80,1.),.094);
    col=giant(col,p);
    col=moon(col,p-vec2(-.38+.07*phase,.102),.066,vec3(-.86,.48,.15));
  } else if(scene==2.){
    col=eclipse(col,p);
    col+=flare(p-vec2(.61,.32),ice,.069);
  } else if(scene==3.) col=pulsar(col,p);
  else {
    float size=.105+.098*phase;
    vec2 v=turn(-.22)*(p-vec2(-min(.34,aspect*.24)*(1.-phase*.72),.123))/size;
    col=singularity(v,sky(p-.22*v/(dot(v,v)+.12)),time);
  }
  float rr=length(d);
  col*=1.-.43*smoothstep(.3,1.12,rr);
  if(warp>.001){
    float a=atan(d.y,d.x);
    float trails=n(vec2(a*128.,time*2.))+.35*n(vec2(a*317.,rr*3.-time*2.));
    col+=vec3(.32,.66,.92)*pow(trails,3.)*rr*warp*1.9;
    col+=vec3(.64,.93,1.)*warp*warp*(.11/(.047+rr)+.13);
  }
  if(portal.w>0. && portal.w<.85){
    vec2 v=turn(-.24+1.35*portal.w*portal.w)*(d-portal.xy)/portal.z;
    float r=length(v);
    float opening=smoothstep(.52,.66,portal.w)*fade(r-.86,.17);
    vec3 surface=vec3(16.,19.,16.)/255.;
    float mixIn=smoothstep(.13,.53,portal.w);
    if(r<9.||mixIn>0.){
      vec2 bent=turn(.86/(.2+r*r))*d;
      vec3 far=mix(surface,sky(bent-portal.z*v/(r*r+.17)),mixIn);
      surface=singularity(v,far,portal.w*9.);
    }
    col=mix(surface,col,max(opening,smoothstep(.75,.85,portal.w)));
  }
  col+=.006*(n(gl_FragCoord.xy)-.5);
  gl_FragColor=vec4(col,1.);
}
`;
