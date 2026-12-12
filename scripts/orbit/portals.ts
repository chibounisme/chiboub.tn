import { common } from './light.ts';

export const crossing = common + `
uniform sampler2D previous;
uniform float gate;
uniform float cut;
varying vec2 uv;

mat2 turn(float a){
  return mat2(cos(a),sin(a),-sin(a),cos(a));
}

void main() {
  vec2 p=uv-.5;
  vec2 scale=vec2(aspect,1.);
  vec2 q=p*scale;
  float amount=smoothstep(-1.,1.,cut);
  float window=sin(3.141593*amount);
  float radius=length(q);
  float polar=atan(q.y,q.x+.00001);
  float reach=length(scale)*.5;
  float edge=0.;
  float roughness=.002;
  vec2 ray=q/(.0001+radius);
  vec2 from=uv;
  vec3 hot=vec3(1.,.85,.51);
  vec3 cool=vec3(.08,.46,1.);
  float filaments=0.;
  float lead=0.;
  if(gate==0.){
    float angle=polar+1.1*amount;
    float sector=mod(angle,1.047198)-.523599;
    float prism=radius*cos(sector);
    float band=smoothstep(.24,.47,abs(sector));
    edge=prism-(amount*1.18-.068)*reach;
    from=.5+(turn(.08*window*(band-1.))*q)*(1.-.23*window)/scale;
    filaments=(.25+.75*band)*exp(-abs(edge-.076)*110.);
    filaments+=.4*exp(-abs(edge-.15)*650.);
    hot=vec3(.32,.95,1.);
    cool=vec3(.95,.12,.6);
  }else if(gate==1.){
    vec2 paper=vec2(p.x+.36*p.y,p.y);
    float rip=hash(vec2(floor(paper.y*53.),.12))-.5;
    paper.x+=rip*.065+.048*noise(vec2(p.y*11.,2.));
    edge=paper.x+.87-1.74*amount;
    from.x+=(.042+rip*.22)*window;
    hot=vec3(1.,.51,.12);
    filaments=.9*exp(-abs(edge-.09-.1*rip)*320.);
    lead=step(.95,fract(p.y*153.));
  }else if(gate==2.){
    vec2 tile=q*mix(6.,9.,step(aspect,.86));
    vec2 n=floor(tile);
    vec2 v=fract(tile)-.5;
    float phase=.32+.2*p.x-.28*p.y+.09*mod(n.x+n.y,2.);
    float flip=smoothstep(phase-.06,phase+.3,amount);
    edge=.57-1.14*flip-v.x*sign(.5-mod(n.x+n.y,2.));
    from.x+=v.x*window*(.014+.11*flip)/aspect;
    lead=smoothstep(.49,.5,max(abs(v.x),abs(v.y)));
    hot=vec3(1.,.92,.68);
    cool=vec3(.87,.54,.14);
    roughness=.004;
  }else if(gate==3.){
    float a=polar+radius*.27;
    float arc=mod(a,.392699)-.19635;
    float shard=hash(vec2(floor(a/.392699),2.13));
    float cell=radius/reach*(.7+shard*.26+arc*.5);
    edge=cell+.12-amount*1.36;
    from=.5+turn(window*(shard-.5)*.91)*q*(1.-.29*shard*window)/scale;
    lead=.87*step(.1935,abs(arc));
    hot=vec3(1.,.25,.32);
    cool=vec3(.063,1.,.93);
    filaments=exp(-abs(edge-.14)*182.)*.75;
  }else if(gate==4.){
    vec2 a=q+vec2(.26*aspect,.34);
    float d=length(a);
    edge=d/reach+.08-amount*1.84;
    float echo=sin(edge*76.);
    from+=a/scale*(.041*echo*exp(-abs(edge)*4.)*window);
    hot=vec3(.67,1.,.62);
    cool=vec3(.05,.78,.86);
    filaments=exp(-abs(edge-.12)*312.)+.44*exp(-abs(edge-.24)*347.);
    filaments+=.49*step(.84,fract(atan(a.y,a.x)*16.))*exp(-abs(edge-.08)*40.);
  }else if(gate==5.){
    vec2 h=vec2(p.x+.28*p.y,p.y-.17*p.x);
    float stripIndex=floor(h.x*3.2+.44);
    float flip=sign(mod(stripIndex,2.)-.5);
    float panel=smoothstep(.012,.032,fract(h.x*3.2+.44));
    float dotInk=step(.24,length(fract(gl_FragCoord.xy*.173)-.5));
    edge=h.y*flip+.88+.06*stripIndex-1.78*amount;
    from.y+=flip*window*(.19+.04*stripIndex);
    from.x+=.051*flip*window;
    lead=(1.-panel)*1.1+.31*dotInk;
    hot=vec3(1.,.952,.23);
    cool=vec3(.92,.031,.34);
    filaments=.76*exp(-abs(edge-.073)*166.);
  }else if(gate==6.){
    vec2 a=turn(.24)*q;
    float fiber=noise(vec2(a.y*448.,17.));
    float brush=.13*noise(vec2(a.y*14.,a.x*2.3))+.042*fiber;
    brush+=.037*noise(a*62.);
    edge=-p.x+.18*p.y+brush+.72-amount*1.71;
    from.y+=.024*(fiber-.5)*window;
    hot=vec3(1.,.927,.72);
    cool=vec3(.21,.62,.98);
    filaments=.76*exp(-abs(edge-.086-.057*fiber)*72.);
    roughness=.011;
  }else if(gate==7.){
    float arc=sin(22.*polar+2.83*amount)+.37*cos(83.*polar);
    edge=radius/reach+.099+.032*arc-amount*1.27;
    from=.5+q/scale*(1.-window*.29*(.41+.66*exp(-abs(edge)*4.)));
    hot=vec3(1.,.86,.36);
    cool=vec3(1.,.17,.017);
    filaments=.55*exp(-abs(edge-.083+.03*arc)*55.);
    filaments+=.31*pow(sat(1.-abs(cos(polar*51.+1.17*amount))),4.);
  }else{
    float sector=mod(polar+.53*amount,.785398);
    float fold=abs(sector-.392699);
    float angle=polar+1.8*fold;
    float corner=max(abs(p.x),abs(p.y));
    edge=.66-corner-.51*amount-.38*amount*amount+fold*.37;
    from=.5+turn((.16-.58*fold)*window)*q/scale*(1.+.7*window*fold);
    lead=step(.385,fold);
    filaments=.56*exp(-abs(edge-.036)*240.)+.12*sq(sin(angle*4.));
    hot=vec3(1.,.92,.71);
    cool=vec3(.13,.72,.84);
  }
  float strip=exp(-abs(edge)*13.)*window;
  vec2 shift=ray*strip*.022/scale;
  vec3 rgb=texture2D(previous,from).rgb;
  rgb.r=texture2D(previous,from+shift).r;
  rgb.b=texture2D(previous,from-shift).b;
  float line=exp(-abs(edge)*124.);
  float fringe=exp(-abs(edge-.018)*317.)+.67*exp(-abs(edge-.026)*494.);
  vec3 outline=hot*(line*1.7+filaments)+cool*(fringe+.54*strip);
  float ink=smoothstep(-roughness,roughness,edge);
  float alpha=max(ink,sat(window*(line+filaments+.71*strip)));
  vec3 sheet=mix(rgb,vec3(.012,.011,.033),sat(window*lead));
  gl_FragColor=vec4(sheet*(.36+.64*ink)+window*outline,alpha);
}`;
