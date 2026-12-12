const shared = `
mat2 envTurn(float a) {
  float c=cos(a),s=sin(a);
  return mat2(c,s,-s,c);
}
float envHash(vec2 p) {
  vec3 a=fract(p.xyx*vec3(.1139,.1099,.1373));
  a+=dot(a,a.zyx+33.33);
  return fract((a.x+a.z)*a.y);
}
float envNoise(vec2 p) {
  vec2 i=floor(p), u=fract(p);
  u=u*u*(3.-2.*u);
  return mix(mix(envHash(i),envHash(i+vec2(1.,0.)),u.x),
             mix(envHash(i+vec2(0.,1.)),envHash(i+1.),u.x),u.y);
}
float envCloud(vec2 p) {
  float n=0.;
  float scale=.55;
  for(int i=0;i<4;i++){
    n+=scale*envNoise(p);
    p=mat2(1.68,1.19,-1.19,1.68)*p+17.;
    scale*=.49;
  }
  return n;
}
vec2 envDrift(vec3 ray, vec3 eye){
  return ray.xy*.054+eye.xy/(9.+length(eye))*.31;
}
float envStars(vec2 p, float t){
  vec2 id=floor(p), f=fract(p)-.5;
  float seed=envHash(id);
  f+=.74*(vec2(envHash(id+5.7),envHash(id-4.5))-.5);
  float glint=.8+.2*sin(t+seed*823.);
  float d=dot(f,f);
  return smoothstep(.67,1.,seed)*glint*(.96*exp(-d*550.)+.13*exp(-d*68.));
}
vec3 envCuts(float t){
  vec3 fades=smoothstep(vec3(3.64,7.64,11.64),vec3(4.36,8.36,12.36),vec3(t));
  return vec3(fades.x-fades.y,fades.y-fades.z,fades.z);
}
vec3 envGrade(vec3 color, vec2 q){
  float r=length(vec2(q.x/aspect*.94,q.y));
  float light=.28+.72*smoothstep(.10,.48,r);
  return (1.-exp(-max(color,vec3(0.))*1.14))*(light-.16*smoothstep(.52,.74,r));
}
`;

const nebula = `
vec3 envPlanet(vec3 c, vec2 p, float t){
  p=envTurn(.34)*p;
  vec2 uv=p*vec2(1.,3.8);
  float ring=length(uv);
  float belt=smoothstep(1.23,1.33,ring)*(1.-smoothstep(1.89,1.92,ring));
  float r=length(p), h=r-1.;
  float z=sqrt(max(0.,1.-r*r));
  vec3 n=vec3(p,z);
  float phase=max(0.,dot(n,normalize(vec3(-.82,.7,-.04))));
  float storm=envNoise(p*vec2(4.,11.)+vec2(t*.51,0.));
  float bands=envNoise(vec2(p.y*32.+3.*storm,z*1.93));
  vec3 gas=mix(vec3(.41,.04,.53),vec3(1.64,.32,.38),bands);
  vec3 limb=vec3(.21,1.42,1.68)*exp(-16.*abs(h))*(.19+phase);
  c=mix(c,gas*(.046+phase)+vec3(.007,.004,.044),1.-smoothstep(-.006,.006,h));
  c+=limb+vec3(.02,.42,.93)*exp(-4.*abs(h))*phase;
  float line=.17+.82*envNoise(vec2(67.*ring,1.));
  return c+vec3(1.42,.76,.38)*line*belt*max(step(h,.0)*step(0.,p.y),step(0.,h));
}
vec3 world(vec2 q, vec3 ray, vec3 eye, float t, float beat){
  vec2 p=q+envDrift(ray,eye);
  vec3 cuts=envCuts(t);
  float w=min(aspect*.67,1.);
  vec2 v=envTurn(.41+.13*sin(t*.23))*p;
  if(cuts.z>0.){
    float r=length(p);
    float turn=acos(cos(6.*atan(p.y,p.x)+1.27*t-4.*r))/6.;
    v=mix(v,vec2(cos(turn),sin(turn))*r*1.68,cuts.z);
  }
  vec2 u=v*vec2(1.15,1.88);
  float g=envCloud(2.3*u+vec2(0.,.055*t));
  float fog=envCloud(4.2*u+vec2(g*1.8-.09*t,1.45*g));
  vec2 d=vec2(fog,g)-.5;
  float grains=envCloud(25.*u+7.*d);
  float y=u.y+.46*sin(u.x*4.1+t*.23)+.31*d.y;
  float edge=abs(y)-.58*w+.41*d.x+.19*(grains-.5);
  float cloud=exp(-abs(edge)*5.)*(.75+grains);
  float filament=exp(-24.*abs(edge+.18*d.x))+.5*exp(-90.*abs(edge-.13));
  vec3 ice=vec3(.01,.61,1.17),rose=vec3(1.31,.041,.31);
  vec3 tint=mix(rose,ice,smoothstep(-.17,.23,y+d.y*.4));
  vec3 c=vec3(.007,.004,.046)+vec3(.12,.017,.46)*fog*(1.+2.*cloud);
  c+=tint*cloud*(.15+1.15*g*g+filament*(.61+.23*beat));
  c+=vec3(.85,.65,.35)*pow(max(0.,grains+.64*filament-.62),3.)*.8;
  vec2 mist=p*1.23+.025*ray.xy+vec2(t*.022,0.);
  c+=tint*.13*envCloud(mist*5.5);
  float contour=abs(fract(edge*7.5+.5*t)-.5);
  vec3 survey=mix(vec3(.11,.84,.97),vec3(1.7,.66,.18),smoothstep(-.08,.08,edge));
  float mapOpacity=cuts.y*(1.-.78*smoothstep(.42,.88,motion));
  c=mix(c,vec3(.018,.006,.061)+survey*(cloud*.19+.86*exp(-9.*contour)+.46*filament),mapOpacity);
  c+=vec3(.64,.91,1.)*(envStars(p*75.,t)+.66*envStars(mist*111.,t*.73));
  if(cuts.x>0.){
    vec2 planet=p-vec2(aspect*(.47-.032*(t-4.)),.19+.069*sin(.91*t));
    c=mix(c,envPlanet(c,planet/min(.247,.33*aspect),t),cuts.x);
  }
  vec2 s=v-vec2(-.34*w,.49*w+.07*sin(.43*t));
  float star=length(s);
  c+=vec3(.45,.9,1.)*(1.+.16*beat)*(.035/(.014+star)*exp(-star*4.)+.44*exp(-abs(s.y)*360.-abs(s.x)*5.));
  return envGrade(c,q);
}
`;

const canyon = `
vec3 envCity(vec2 p, float t){
  vec3 copper=vec3(1.69,.46,.08),ink=vec3(.025,.016,.09);
  float cloud=envCloud(vec2(p.x*1.41-t*.047,p.y*8.81));
  vec3 c=mix(copper,ink,smoothstep(.08,.54,p.y+.19*cloud));
  c+=vec3(.19,.07,.28)*step(.58,cloud);
  for(int i=0;i<3;i++){
    float layer=float(i);
    float size=.092+.071*layer;
    float x=(p.x/max(.12,.96-p.y)+(t-12.)*.17*size*size*27.)/size;
    float seed=envHash(vec2(floor(x),layer));
    float u=fract(x);
    float top=.59*seed-.12-layer*.24+.22*abs(p.x);
    float edge=top-p.y;
    float pane=envHash(vec2(floor(x*7.),floor(edge*49.)));
    float row=step(.55,fract(edge*49.))*step(.33,fract(x*7.));
    vec3 glass=mix(vec3(.053,.034,.25),vec3(.019,.26,.64),step(.31,u))*(1.1-.41*layer);
    glass+=step(.88,pane)*row*copper;
    glass+=vec3(.43,.82,1.17)*(step(.976,u)+.31*step(.91,pane)+step(edge,.004));
    if(edge>0.&&u>.045)c=glass;
  }
  return c;
}
vec3 world(vec2 q, vec3 ray, vec3 eye, float t, float beat){
  vec3 cuts=envCuts(t);
  vec2 p=envTurn(.13*sin(t*.59)+eye.x*.019)*q+envDrift(ray,eye)*1.4;
  vec3 city=vec3(0.);
  if(cuts.z>0.)city=envCity(p,t);
  if(cuts.z>=1.)return envGrade(city,q);
  vec2 tunnel=envTurn(.18*(t-8.))*p;
  float facet=acos(cos(3.*atan(tunnel.y,tunnel.x)))/3.;
  vec2 arch=vec2(cos(facet),sin(facet))*length(tunnel)*1.72;
  p=mix(p,vec2(arch.x,.53*arch.y),cuts.y);
  float w=clamp(aspect*.42,.37,.76);
  vec2 slopes=abs(p)/vec2(w,.43);
  float depth=1./max(.031,max(slopes.x,slopes.y));
  float wall=step(slopes.y,slopes.x);
  float axis=mix(p.x,p.y,wall);
  float run=depth+t*.81-eye.z*.12;
  float lane=axis*depth;
  vec2 st=vec2(run*1.97,lane*9.3);
  vec2 id=floor(st), grid=fract(st);
  float seed=envHash(id+4.*sign(p.x));
  float bars=envHash(floor(st*vec2(5.,1.)));
  float panel=step(.07,grid.x)*step(.09,grid.y);
  float rack=.13+.32*bars+.42*seed;
  float wire=exp(-35.*abs(grid.y-.03));
  float diode=smoothstep(.76,.94,seed)*step(.34,grid.y)*step(grid.y,.51)*step(.65,bars);
  float speed=.34+.36*envHash(vec2(id.y,21.));
  float packet=fract(st.x*.27+t*speed+envHash(vec2(id.y,-.75)));
  float streak=exp(-packet*7.)*exp(-20.*abs(grid.y-.23));
  float rail=abs(fract(lane*2.+.33)-.5);
  float strip=exp(-rail*115.)+.31*exp(-rail*14.);
  float bands=smoothstep(.05,.1,grid.x)*smoothstep(.72,.93,grid.y)*step(.8,bars);
  float lum=panel*rack*.17+.38*wire+diode*2.+1.9*streak+bands;
  lum*=mix(.44,1.,wall);
  float pass=pow(.5+.5*sin(t*2.1+run*5.),6.);
  lum+=strip*(1.2+pass*1.63+.2*beat);
  vec3 tint=mix(vec3(.013,.29,1.4),vec3(1.7,.21,.017),smoothstep(-.06,.06,p.x));
  vec3 c=vec3(.004,.012,.042)+tint*(.04+.14*abs(lane)*depth);
  c+=tint*lum+vec3(.47,.57,.65)*pow(lum*.67,2.);
  float mist=exp(-max(.0,depth-1.)*.45);
  c=mix(vec3(.018,.024,.075)+tint*.08,c,mist);
  c+=tint*.41*exp(-abs(slopes.x-slopes.y)*15.)*mist;
  if(cuts.x>0.){
    vec2 f=envTurn(-.43)*p;
    vec2 board=vec2(f.x*3.6+t*.45,f.y*8.6);
    vec2 cell=fract(board);
    float flag=envHash(floor(board));
    float bend=smoothstep(.27,.48,cell.x)*(1.-smoothstep(.62,.83,cell.x))*step(.5,flag);
    float trace=abs(cell.y-.29-.39*bend);
    float contact=length((cell-vec2(.56,.29+.39*bend))*vec2(2.4,1.));
    vec3 chip=mix(vec3(.07,.78,.98),vec3(1.38,.47,.068),step(.5,flag));
    vec3 circuit=chip*(exp(-trace*28.)+.71*exp(-47.*abs(contact-.16)));
    circuit+=chip*(.14+.78*step(.79,flag))*step(contact,.097);
    c=mix(c,circuit+c*.22+vec3(.007,.012,.07),cuts.x);
  }
  vec3 prism=mix(vec3(.54,.034,1.53),vec3(1.29,.81,.12),step(.87,bars));
  prism*=.14+.74*lum;
  prism+=vec3(.19,.44,1.33)*exp(-abs(fract(2.*run)-.43)*18.);
  c=mix(c,prism*mist+vec3(.048,.004,.19),cuts.y);
  c=mix(c,city,cuts.z);
  return envGrade(c,q);
}
`;

const chess = `
float envMould(float h, float y, float width){
  float d=(h-y)/width;
  return max(0.,1.-d*d);
}
float envPiece(float y, float king) {
  float base=.155-.021*smoothstep(.028,.124,y);
  base+=.008*envMould(y,.035,.018)+.015*envMould(y,.098,.04);
  float neck=.049+.089*pow(max(0.,1.-(y-.135)*2.35),2.);
  neck+=.013*smoothstep(.42,.55,y)+.012*envMould(y,.158,.016);
  float r=mix(base,neck,smoothstep(.116,.142,y));
  r+=.054*envMould(y,.584,.029)+.029*envMould(y,.628,.016);
  float head=.064+.052*smoothstep(.66,.805,y);
  head+=.018*envMould(y,.80,.018);
  float cap=mix(.873,.844,king);
  head*=sqrt(clamp(1.-pow(max(0.,(y-.807)/(cap-.807)),2.),0.,1.));
  float orb=sqrt(max(0.,.035*.035-(y-.902)*(y-.902)));
  float crest=step(y,1.)*mix(.018,.06,step(abs(y-.939),.016));
  return mix(r,max(head,mix(orb,crest,king)),smoothstep(.64,.66,y));
}
vec3 envChessman(vec3 c, vec2 pos, float king, float t, vec2 cuts){
  float y=pos.y+.015*sqrt(max(0.,1.-pos.x*pos.x*41.))*(1.-pos.y*2.);
  if(y<0.||y>1.||abs(pos.x)>.18) return c;
  float r=envPiece(y,king);
  float edge=r-abs(pos.x);
  if(edge<0.)return c;
  float x=pos.x/max(.001,r);
  float slope=(envPiece(y-.002,king)-envPiece(y+.002,king))*250.;
  vec3 n=normalize(vec3(x,slope,sqrt(max(0.,1.-x*x))));
  vec3 refl=reflect(vec3(0.,0.,-1.),n);
  float light=max(0.,dot(n,normalize(vec3(1.-2.*king,.64,.39))));
  float shine=.87*exp(-20.*abs(refl.x-.66+.13*sin(t)))+.41*exp(-18.*abs(refl.x+.81));
  float bevel=.72*exp(-12.*abs(refl.y-.4))+.23*exp(-9.*abs(refl.y+.69));
  float line=step(abs(y-.067),.006)+step(abs(y-.214),.003)+step(abs(y-.626),.009);
  vec3 base=mix(vec3(.81,.68,.49),vec3(.012,.016,.027),king);
  vec3 alloy=vec3(1.9,1.21,.44);
  vec3 s=mix(base,alloy,line)*(.27+1.45*light);
  s+=vec3(.37,.43,.52)*(shine+bevel)+alloy*pow(1.-n.z,3.)*(.18+.53*light);
  float meridian=abs(fract(asin(clamp(x,-1.,1.))*3.51)-.5);
  float mesh=step(.443,meridian)+step(.933,fract(y*38.));
  vec3 outline=mix(vec3(.31,1.04,1.29),vec3(1.48,.68,.17),king);
  s=mix(s,outline*(.09+.31*mesh+1.87*exp(-236.*edge)+.63*line+.38*bevel),cuts.x);
  s+=cuts.y*vec3(.22,.32,.77)*(.6*shine+pow(1.-n.z,2.));
  return mix(c,s,smoothstep(0.,.0026,edge));
}
vec3 world(vec2 q, vec3 ray, vec3 eye, float t, float beat){
  vec2 cuts=envCuts(min(t,11.)).xy;
  vec2 p=envTurn(.034*sin(t*.54))*q+envDrift(ray,eye)*.67;
  float a=p.x/aspect;
  float light=.5+.48*sin(.59*t);
  float shafts=envNoise(vec2(11.*a-4.*p.y+t*.42,.05*t))+.39*envNoise(vec2(a*32.-12.*p.y,.2*t));
  vec3 c=vec3(.014,.017,.025)+vec3(.54,.39,.20)*(.15+light*.47)*shafts*shafts*(.7+p.y);
  c+=mix(vec3(.61,.40,.18),vec3(.15,.19,.23),step(0.,a))*exp(-8.*abs(p.y-.03));
  float rise=max(-p.y,cuts.y*p.y);
  vec2 floorUV=vec2(p.x,.86)/max(.01,rise+.014);
  floorUV=envTurn(.14*sin(.42*t))*floorUV+vec2(.28*t,-.55*t);
  vec2 tile=fract(floorUV);
  float side=mod(floor(floorUV.x)+floor(floorUV.y),2.);
  float seam=min(min(tile.x,tile.y),min(1.-tile.x,1.-tile.y));
  vec3 board=mix(vec3(.012,.015,.022),vec3(.71,.63,.49),side);
  board*=.51+.27*envCloud(floorUV*1.7);
  board+=vec3(.84,.49,.095)*exp(-46.*seam)+.17*shafts;
  vec3 chalk=mix(vec3(.12,.83,1.15),vec3(1.21,.54,.18),smoothstep(-.05,.05,p.x));
  vec3 blueprint=chalk*(.06+.81*exp(-64.*seam)+.08*side);
  blueprint+=chalk*.16*step(.913,fract(8.*(tile.x+tile.y)))*side;
  board=mix(board,blueprint,cuts.x);
  board=mix(board,board.bgr*vec3(.76,.72,1.25),cuts.y*smoothstep(.0,.32,p.y));
  c=mix(c,chalk*(.04+.16*shafts*shafts+.64*exp(-14.*abs(p.y))),cuts.x);
  c=mix(c,board,smoothstep(.02,.17,rise));
  c+=vec3(.91,.57,.19)*(.55+.18*beat)*exp(-abs(a+.36-.06*sin(t*.7))*9.-abs(p.y)*2.);
  float k=min(.78,.45*aspect);
  for(int i=0;i<2;i++){
    float side=float(i)*2.-1.;
    float size=k*(.94+.095*sin(.43*t+side*1.53));
    float column=side*aspect*(.431+.005*sin(t*.49));
    vec2 pos=vec2(q.x-column,p.y+size*.55);
    c*=1.-.65*exp(-90.*abs(pos.y)-23.*abs(pos.x));
    c=envChessman(c,pos/size,float(i),t,cuts);
  }
  return envGrade(c,q);
}
`;

const glass = `
vec3 world(vec2 q, vec3 ray, vec3 eye, float t, float beat){
  vec3 cuts=envCuts(t);
  vec2 p=envTurn(-.32+.14*sin(t*.35))*q+envDrift(ray,eye);
  vec2 lattice=vec2(1.17*p.x-.58*p.y+.073*t,p.y)*11.;
  vec2 cell=fract(lattice);
  float diagonal=step(1.,cell.x+cell.y);
  float facet=envHash(floor(lattice)+diagonal*3.8);
  float seam=min(min(cell.x,cell.y),min(1.-cell.x,1.-cell.y));
  seam=min(seam,abs(1.-cell.x-cell.y));
  p+=.21*cuts.x*vec2(facet-.51,.53-facet);
  p=envTurn(cuts.y*(6.2*length(p)-t*.42)+cuts.z*.62)*p;
  vec3 hot=vec3(1.,.057,.09), violet=vec3(.42,.031,.9), cool=vec3(.012,.83,.98);
  float s=.5+.5*sin(t*.36+p.x*2.1);
  vec3 c=vec3(.022,.004,.053)+mix(hot,violet,s)*exp(-3.8*abs(p.y-.38))*.43;
  c+=mix(cool,violet,s)*exp(-4.*abs(p.y+.36))*.52;
  for(int i=0;i<4;i++){
    float k=float(i);
    float side=mod(k,2.)*2.-1.;
    float a=p.x*(2.83+.45*k)-t*.56+.5*k;
    float fold=sin(a+.34*sin(t*.38)+k*1.54);
    float u=side*p.y-.39-.17*sin(a*1.37-side*1.1)-.11*fold-.022*eye.y;
    float span=.072+.17*(.5+.5*cos(a*1.3+k*1.92));
    float phase=p.x*8.4+1.09*t+3.14*step(1.5,k);
    u=mix(u,side*p.y-.31-.124*cos(phase),cuts.z);
    span=mix(span,.024+.009*sin(phase),cuts.z);
    float h=u/span;
    if(cuts.z>0.){
      vec2 st=vec2(fract((phase-.73*t)*.53)-.5,u*5.3);
      float node=length(st);
      vec3 lamp=mix(vec3(.18,1.44,1.35),vec3(1.57,.68,.049),step(1.5,k));
      c+=cuts.z*lamp*(.74*exp(-node*4.62)+2.4*exp(-abs(node-.21)*64.));
    }
    float gleam=exp(-abs(abs(u)-span)*92.);
    c+=mix(cool,hot,.5+side*.5)*gleam*.42;
    if(abs(h)<1.){
      float n=sqrt(1.-h*h);
      float r=asin(h)+1.35*sin(a+.91*k)+1.3*fold;
      float fringe=.5+.5*cos(r*4.1+a*.4);
      float stripe=.5+.5*cos(r*17.+a);
      float reflection=.5+.5*cos(r*2.4+1.34*k);
      float iridescent=.5+.5*cos(.98*r+1.2*k+t*.32);
      vec3 light=mix(cool,hot,iridescent);
      vec3 body=mix(violet,light,.65+.35*fringe);
      body*=.19+.5*reflection+.22*stripe+.15*beat;
      body+=vec3(.81,.55,.47)*pow(fringe,12.)*.74+light*pow(stripe,5.)*.47;
      body+=vec3(1.,.84,.81)*(.28+.62*fringe)*pow(1.-n,2.)*1.85;
      body+=vec3(.76,.28,.17)*pow(max(0.,sin(41.*r)),6.)*.28;
      vec3 enamel=mix(vec3(.19,.09,.46),vec3(.98,.045,.14),step(.45,iridescent));
      enamel=mix(enamel,vec3(.05,1.21,.86),step(.57,reflection));
      enamel+=vec3(1.32,.79,.4)*step(.76,fringe);
      body=mix(body,enamel,cuts.y);
      c=mix(c,body,.71+.25*gleam);
    }
  }
  c=mix(c,c*(.41+facet)+vec3(.84,.51,1.27)*.35*exp(-43.*seam),cuts.x);
  return envGrade(c,q);
}
`;

// Natural Earth land and populated places. The mask spans 90°W to 110°E and 80°N to 20°S.
const signals = `
uniform sampler2D earth;
uniform bool mapped;

vec2 station(vec2 city,float yaw,float tilt,float radius,float centreX) {
  vec2 ll=radians(city)-vec2(yaw,0.);
  vec3 n=vec3(sin(ll.x)*cos(ll.y),sin(ll.y),cos(ll.x)*cos(ll.y));
  n.yz=envTurn(-tilt)*n.yz;
  return n.xy*radius+vec2(centreX,.035-radius);
}
vec2 destination(int i) {
  if(i==0)return vec2(-17.475,14.718);
  if(i==1)return vec2(55.287,25.215);
  if(i==2)return vec2(-9.147,38.725);
  if(i==3)return vec2(28.974,41.018);
  if(i==4)return vec2(-.119,51.502);
  return vec2(51.422,35.674);
}
vec3 world(vec2 q, vec3 ray, vec3 eye, float t, float beat){
  float w=min(.84,aspect*.48);
  vec2 cuts=envCuts(min(t,11.)).xy;
  vec2 p=envTurn(.12*sin(.34*t)-.09+.65*cuts.y)*q+envDrift(ray,eye)*.93;
  vec3 jade=vec3(.012,1.19,.71),sky=vec3(.014,.36,1.04);
  vec3 c=vec3(.002,.009,.046)+sky*envCloud(p*3.2)*.1;
  c+=vec3(.55,.94,1.)*(envStars(p*64.,t)+.27*envStars(p*129.+eye.xy,t*.44));
  float sun=length(p-vec2(.77*w,.19));
  vec3 daylight=mix(vec3(1.5,.34,.083),vec3(.011,.051,.43),smoothstep(.01,.56,p.y));
  daylight+=vec3(1.53,.81,.23)*(exp(-sun*6.)+1.37*step(sun,.06));
  c=mix(c,daylight,cuts.y);
  float radius=.84+.71*w-.19*cos(.36*t)-.26*cuts.y;
  float centreX=-.18*w*cos(t*.31);
  vec2 polar=p-vec2(centreX,-radius+.035);
  float h=length(polar)-radius;
  float tilt=.283+.015*cos(.75*t);
  float yaw=radians(10.18)+(.019+.025*smoothstep(.55,1.36,aspect))*(t-5.);
  vec2 tunis=station(vec2(10.18,36.803),yaw,tilt,radius,centreX);
  float horizon=exp(-abs(h)*130.);
  c+=mix(sky,jade,.67)*(.35*exp(-abs(h)*7.6)+1.62*horizon);
  if(h<0.){
    vec3 n=vec3(polar/radius,sqrt(max(0.,1.-dot(polar,polar)/(radius*radius))));
    n.yz=envTurn(tilt)*n.yz;
    vec2 ll=degrees(vec2(atan(n.x,n.z)+yaw,asin(clamp(n.y,-1.,1.))));
    vec2 uv=(ll-vec2(-90.,80.))/vec2(200.,-100.);
    vec2 pitch=vec2(1./1536.,1./768.);
    float terrain=envCloud(ll*.47+envNoise(ll*.76));
    float field=texture2D(earth,uv).r;
    float land=mapped?smoothstep(.04,.21,field):smoothstep(.41,.53,terrain);
    float coast=abs(land-smoothstep(.035,.18,texture2D(earth,uv+pitch).r));
    coast+=abs(land-smoothstep(.035,.18,texture2D(earth,uv-vec2(pitch.x,-pitch.y)).r));
    coast=sat(.54*coast+3.*land*(1.-land));
    float ports=envHash(floor(ll*29.));
    float town=sat((field-.251)*1.43);
    float gridLight=envNoise(ll*4.)+.24*envNoise(ll*1.94);
    float belt=smoothstep(25.,39.,ll.y)+1.-smoothstep(8.,19.,ll.y);
    float delta=exp(-abs(ll.x-31.38+.63*sin(ll.y*.67))*.92)*smoothstep(21.,30.,ll.y);
    float lanes=smoothstep(.76,.93,gridLight)*land*max(belt,delta);
    float lamp=town+lanes*(.21+.39*coast);
    float glare=lamp*(.35+4.1*pow(ports,3.));
    vec3 sea=vec3(.004,.018,.063)+sky*(.06*terrain+.19*coast);
    vec3 ground=mix(sea,vec3(.012,.082,.096)*(.29+.91*terrain),land);
    ground+=mix(vec3(1.,.41,.075),vec3(1.,.91,.45),ports)*glare;
    vec2 cloudUV=ll*vec2(.146,.218)+vec2(.067*t,0.);
    float cloud=envCloud(cloudUV+envCloud(cloudUV*.4)*2.7);
    cloud=smoothstep(.497,.81,cloud+.14*envCloud(cloudUV*6.));
    ground+=jade*coast*.29+vec3(.073,.143,.29)*cloud*exp(h*2.);
    vec2 grid=abs(fract(ll/5.+.5)-.5);
    float meridian=exp(-min(grid.x,grid.y)*68.);
    vec3 atlas=jade*(.66*coast+.78*meridian+.14*land);
    atlas+=vec3(2.13,.73,.13)*glare;
    ground=mix(ground,atlas,cuts.x);
    float desert=1.-smoothstep(29.,38.,ll.y+(terrain-.5)*8.);
    vec3 stone=mix(vec3(.11,.23,.103),vec3(1.32,.63,.31),desert);
    vec3 day=mix(vec3(.014,.069,.31),stone*(.45+terrain*.97),land);
    day+=vec3(.14,.68,.85)*coast;
    float mist=1.-smoothstep(.0,.31,-h);
    day=mix(day,vec3(1.63,1.41,1.2),cloud*.91);
    day+=vec3(.24,.51,.97)*mist*mist;
    ground=mix(ground,day,cuts.y);
    c=mix(c,ground,smoothstep(.002,.075,-h));
    c+=jade*(.43*exp(h*9.)+1.5*horizon);
  }
  for(int i=0;i<6;i++){
    float k=float(i);
    vec2 target=station(destination(i),yaw,tilt,radius,centreX);
    float root=tunis.x;
    float dest=target.x;
    float s=(p.x-root)/(dest-root);
    float rise=.18+.71*abs(dest-root);
    float arc=rise*4.*s*(1.-s);
    float start=tunis.y;
    float end=target.y;
    float tilt=end-start;
    float y=arc+start+tilt*s;
    float landing=smoothstep(-.007,.015,s)*(1.-smoothstep(.985,1.007,s));
    float d=abs(p.y-y)*inversesqrt(1.+pow(abs((rise*(4.-8.*s)+tilt)/(dest-root)),2.));
    float sweep=fract(.24*k+t*(.19+.027*k));
    float dist=(s-sweep)*length(vec2(dest-root,rise*(4.-8.*s)+tilt));
    float head=length(vec2(d,dist));
    float wake=exp(-abs(dist)*6.)*step(dist,0.);
    float line=exp(-d*510.)+.14*exp(-d*109.);
    vec3 tint=mix(jade,vec3(.68,1.,.14),k*.18);
    tint=mix(tint,vec3(1.72,.46,.052),cuts.x);
    tint=mix(tint,vec3(1.31,.51,.77),cuts.y);
    c+=tint*landing*(line*(1.4+3.*wake)+4.*exp(-head*149.)+.94*exp(-head*29.));
    vec2 terminal=p-vec2(root,start);
    vec2 receiver=p-vec2(dest,start+tilt);
    float r=i==0?min(length(terminal),length(receiver)):length(receiver);
    float wave=fract(.35*t+.41*k);
    float halo=(1.-wave)*exp(-abs(r-wave*.11)*650.);
    c+=tint*(.8*halo+1.3*exp(-r*48.)+2.8*exp(-r*240.));
  }
  vec2 burst=p-tunis;
  float pin=length(burst);
  float dial=fract(t*.79);
  c+=vec3(1.,.37,.088)*(3.*exp(-pin*125.)+1.12*exp(-abs(pin-.069*dial)*544.)*(1.-dial));
  float aurora=envNoise(vec2(p.x*11.+t*.37,p.y*1.5));
  c+=jade*.24*exp(-10.*abs(h-.09-.13*aurora))*aurora;
  float sweep=fract(.48*t)*1.51;
  vec2 sonar=p-vec2(-w*.43,-.12);
  float radar=abs(length(sonar)-sweep);
  c+=cuts.x*jade*(.6*exp(-radar*219.)+.19*exp(-radar*24.));
  c+=vec3(.34,.98,.85)*exp(-length(burst)*9.)*(.32+.08*beat);
  vec3 graded=envGrade(c,q);
  return graded+vec3(1.,.53,.12)*(1.6*exp(-pin*178.)+.27*exp(-pin*45.)+.85*exp(-abs(pin-.047*dial)*470.)*(1.-dial));
}
`;

const fields = `
vec3 world(vec2 q, vec3 ray, vec3 eye, float t, float beat){
  vec2 p=q+envDrift(ray,eye);
  vec3 cuts=envCuts(t);
  p.x/=clamp(aspect,.5,2.);
  p=envTurn(.13*sin(.6*t)-.08)*p;
  vec2 phase=p;
  if(cuts.z>0.){
    float spoke=acos(cos(5.*atan(p.y,p.x)-.51*t))/5.;
    p=mix(p,vec2(sin(spoke),cos(spoke))*length(p),cuts.z);
  }
  float r=length(p);
  float angle=atan(p.y,p.x);
  float a=angle*11.46;
  float spoke=envHash(vec2(floor(a),18.));
  float speed=.45+spoke*.42;
  float run=r*(.9+spoke*.7)-t*speed;
  float field=envNoise(vec2(a,run*2.3));
  float burst=fract(run+.81*spoke);
  vec3 cobalt=vec3(.01,.12,1.45),violet=vec3(.45,.016,1.4);
  vec3 neon=vec3(1.55,1.35,.14);
  float facet=step(.52,field)+.54*step(.69,field);
  vec3 c=vec3(.016,.004,.082)+mix(violet,cobalt,spoke)*(.15+.18*facet);
  float speedInk=step(.32+spoke*.29,r)*step(.42,spoke);
  float border=abs(fract(a)-.5);
  float bar=step(.91,burst)*step(.34,border);
  c+=mix(violet,cobalt,field)*speedInk*(.76+.91*bar);
  c+=vec3(.54,.78,1.)*step(.475,border)*step(.23,burst)*step(.44,r);
  float hatch=step(.65,fract(dot(q,vec2(130.,87.))));
  c*=1.-.33*hatch*smoothstep(.27,.7,field);
  float dotRadius=.16+.14*field;
  vec2 halftone=fract(envTurn(.24)*q*92.)-.5;
  c*=1.-.48*(1.-smoothstep(dotRadius,dotRadius+.055,length(halftone)))*facet;
  vec3 paper=vec3(1.23,.83,.62);
  float printInk=.18+.92*speedInk+.43*step(.61,field)+.36*hatch;
  vec3 press=mix(vec3(.018,.003,.085),paper,1.-smoothstep(.41,1.21,printInk));
  press+=vec3(.94,.026,.027)*step(.68,spoke)*step(.69,burst);
  c=mix(c,press,cuts.x);
  if(cuts.y>0.){
    vec2 cells=phase*vec2(22.,17.);
    float speed=.13+.72*envHash(vec2(floor(cells.x),.1));
    cells.y+=t*4.*speed;
    float k=envHash(floor(cells));
    vec2 pane=abs(fract(cells)-.5);
    float key=step(max(pane.x,pane.y),.44);
    float neonCell=smoothstep(.56,1.,k)*key;
    vec3 duo=mix(violet,vec3(.05,.61,1.69),step(.0,phase.x));
    c=mix(c,duo*(.06+neonCell)+vec3(.057,.007,.13),cuts.y);
  }
  c=mix(c,c.grb*vec3(.14,1.18,.91)+vec3(.063,.12,.016),cuts.z);
  for(int i=0;i<3;i++){
    float b=float(i);
    float side=mod(b,2.)*2.-1.;
    vec2 u=envTurn(.9+b*1.8+.23*sin(.59*t+b))*p;
    float along=u.x+t*(.29+.02*b);
    float z=along*9.;
    float rough=mix(envHash(vec2(floor(z),b)),envHash(vec2(floor(z)+1.,b)),fract(z));
    float line=.36+.18*sin(along*6.+b)+.17*(rough-.5);
    float seed=envNoise(vec2(along*67.,b+t*.9));
    float d=u.y-line-.021*(seed-.5);
    float core=abs(d);
    float intensity=smoothstep(-.61,-.12,u.x)*(1.-smoothstep(.49,.76,u.x));
    float ink=step(core,.014+.008*seed);
    vec3 charge=mix(vec3(.19,.91,1.49),neon,step(1.5,b));
    float fringe=step(.5+side*d*121.,.43)*ink;
    float stroke=step(core,.003+.005*seed);
    float head=exp(-9.*abs(u.x-.62*cos(t*1.8+b)));
    vec3 strip=mix(vec3(.015,.004,.073),charge*.66,fringe);
    strip=mix(strip,charge*(1.8+.7*head)+.39,stroke);
    c=mix(c,strip,intensity*ink);
    c+=charge*intensity*(.58+.16*beat+1.84*head)*exp(-core*40.);
    c=mix(c,vec3(.017,.006,.055),cuts.x*intensity*ink*(1.-stroke));
  }
  float rays=abs(fract(12.*length(phase)-.59*t)-.5);
  c+=cuts.z*neon*exp(-54.*rays)*step(.3,r);
  return envGrade(c,q);
}
`;

const dawn = `
vec3 envVillage(vec3 c, vec2 p, float layer, float side, float night){
  float w=.118+.052*layer;
  float x=(p.x+.037*layer)/w;
  float cell=floor(x),u=fract(x);
  float seed=envHash(vec2(cell,layer));
  float roof=.055-.57*(w*cell+.58)-.20*layer+.071*seed;
  float edge=roof-p.y;
  if(edge<0.||cell>-4.+1.5*layer)return c;
  float shade=step(u,.37+.24*seed);
  vec3 stone=mix(vec3(1.69,1.05,.64),vec3(.29,.38,.88),shade);
  vec3 trim=mix(vec3(.01,.24,.73),vec3(.014,.038,.21),shade);
  float sill=fract(edge/.094);
  float win=abs(fract(u*3.)-.5);
  float arch=length(vec2(win,(sill-.41)*1.6));
  float opening=max(step(arch,.21),step(.41,sill)*step(sill,.83)*step(win,.21));
  float windows=opening*step(.026,edge);
  float rail=step(.008,edge)*step(edge,.014)+.79*step(.84,sill)*step(sill,.9)*step(win,.316);
  vec3 wall=stone*(.81+.33*seed)*(1.-.55*rail);
  wall*=1.-.33*step(0.,sill)*step(sill,.65)*(1.-smoothstep(0.,.12,u));
  wall=mix(wall,trim,windows);
  wall+=trim*.62*step(win,.048)*windows;
  wall+=vec3(1.,.66,.44)*step(edge,.006);
  wall*=.88+.12*side;
  wall=mix(wall,vec3(.81,.33,.41),.21*(1.-layer*.49));
  float lit=step(.54,envHash(vec2(floor(x*3.),floor(edge/.094)+layer)));
  return mix(wall,wall*vec3(.043,.097,.39)+vec3(1.79,.71,.11)*windows*lit,night);
}
vec3 envDome(vec3 c, vec2 p, float h, float r){
  float d=length(p-vec2(0.,h));
  if(d>r&&p.y>h){
    if(abs(p.x)<.0027&&p.y<h+r+.032)return vec3(.49,.21,.14);
    return c;
  }
  float u=p.x/r;
  if(abs(u)>1.)return c;
  float y=(p.y-h)/r;
  if(y<0.){
    float arch=abs(fract(u*1.46+.5)-.5);
    vec3 wall=mix(vec3(.27,.36,.82),vec3(2.,1.36,.79),step(-.05,u));
    wall=mix(wall,vec3(.018,.097,.46),step(arch,.21)*step(y,-.38));
    return wall*(1.-.62*step(y,-.12)*step(-.19,y));
  }
  float light=.12+.84*max(0.,.87*u+.48*y);
  return mix(vec3(.014,.047,.35),vec3(.15,.92,1.35),light)+vec3(1.81,1.29,.51)*exp(-36.*(1.-d/r))*max(0.,u);
}
vec3 world(vec2 q, vec3 ray, vec3 eye, float t, float beat){
  vec2 p=q+envDrift(ray,eye)*.74;
  float w=clamp(aspect*.59,.31,1.12);
  vec3 cuts=envCuts(t);
  float dawn=smoothstep(.0,8.,t);
  float grain=envNoise(p*930.);
  float stroke=envNoise(p*vec2(98.,1140.));
  p.y+=.0037*(stroke-.5)+.006*(envNoise(p*62.)-.5);
  float frame=smoothstep(.47,1.47,aspect);
  vec2 sun=vec2(w*(.37+.17*frame),.108+.18*dawn);
  float distanceToSun=length(p-sun);
  vec3 sky=mix(vec3(.99,.14,.205),vec3(1.53,.49,.18),dawn);
  vec3 blue=mix(vec3(.23,.02,.39),vec3(.076,.37,1.1),dawn);
  sky=mix(sky,vec3(.26,.99,1.23),cuts.x);
  blue=mix(blue,vec3(.016,.25,.84),cuts.x);
  sky=mix(sky,vec3(.21,.045,.42),cuts.z);
  blue=mix(blue,vec3(.016,.009,.071),cuts.z);
  vec3 c=mix(sky,blue,smoothstep(-.07,.5,p.y));
  vec2 uv=vec2(p.x*.92-.028*t,p.y*5.9+.84*sin(p.x*2.4));
  float clouds=envCloud(uv*2.2+envNoise(uv));
  float brush=envNoise(uv*vec2(14.,37.));
  float wash=clouds+.13*(brush-.5);
  vec3 paint=mix(vec3(1.37,.29,.22),vec3(.98,.61,.38),step(.64,wash));
  paint=mix(paint,vec3(1.78,1.45,1.08),cuts.x);
  paint=mix(paint,vec3(.094,.084,.34),cuts.z);
  c=mix(c,paint,.74*smoothstep(.49,.62,wash));
  c+=vec3(.61,.83,1.37)*cuts.z*(envStars(p*43.,t)+.34*envStars(p*171.,t));
  vec3 flare=mix(vec3(1.,.6,.21),vec3(.041,.17,.58),cuts.z);
  float disk=1.-smoothstep(.054,.056,distanceToSun-.027*frame);
  float crescent=smoothstep(.054,.056,length(p-sun-vec2(.035,.02))-.027*frame);
  c+=flare*exp(-6.*distanceToSun)*1.78+vec3(1.,1.,.84)*2.26*disk*mix(1.,crescent,cuts.z);
  for(int i=0;i<3;i++){
    float l=float(i);
    float x=(p.x+eye.x*l*.014)/w;
    float h=envNoise(vec2(x*3.73,l))*.095+envNoise(vec2(x*19.,l))*.018;
    h+=.124*sin(x*4.1+l*.44)-.19-.047*l;
    vec3 slope=mix(vec3(.52,.19,.41),vec3(.08,.085,.29),l*.46);
    if(p.y<h)c=(slope+vec3(.51,.15,.035)*(.58-.22*l)*abs(x))*(1.-.69*cuts.z);
  }
  float sea=-.105-p.y;
  if(sea>0.){
    float waves=envNoise(vec2(p.x*16.,p.y*190.+t*1.9))+.36*stroke;
    float reflection=exp(-abs(sun.x-p.x+.097*(waves-.53))*6.);
    c=mix(vec3(.031,.39,.85),vec3(.014,.077,.39),smoothstep(0.,.39,sea));
    c+=vec3(.026,.32,.31)*step(.68,waves);
    c+=vec3(.85,.28,.15)*reflection*(.81+2.95*step(.81,waves));
    c+=vec3(.86,.41,.27)*exp(-sea*14.)*.81;
    c+=cuts.x*vec3(.01,.63,.21)*(.54+.39*waves);
    c=mix(c,c*vec3(.041,.13,.39)+vec3(.26,.45,1.)*reflection*step(.836,waves),cuts.z);
    for(int i=0;i<2;i++){
      float k=float(i);
      vec2 boat=(p-vec2(w*(.39+.51*k-.069*(t-4.)),-.29+.123*k))/(.91-.42*k);
      float sail=step(.0,boat.y)*step(boat.y,.139-2.14*abs(boat.x));
      vec3 shade=mix(vec3(.27,.19,.59),vec3(1.96,1.43,.91),step(.0,boat.x));
      if(sail>.5)c=mix(c,shade,cuts.x);
      if(abs(boat.y+.012)<.007&&abs(boat.x)<.073)c=mix(c,vec3(.43,.079,.081),cuts.x);
    }
  }
  float scale=.49+.51*frame;
  vec2 town=(p+vec2(.49*w,.23*(1.-frame)))/scale-vec2(.54,0.);
  vec2 tower=town-vec2(-.641,.12);
  if(abs(tower.x)<.039&&tower.y<.16){
    float arch=length(vec2(abs(tower.x)-.018,tower.y-.109));
    c=mix(vec3(.49,.291,.64),vec3(2.3,1.64,.84),step(.0,tower.x));
    if(arch<.009||abs(tower.y-.131)<.006||abs(tower.y-.081)<.004)c=vec3(.07,.09,.29);
  }
  c=envDome(c,tower,.162,.024);
  c=envDome(c,town+vec2(.462,.013),.074,.076);
  for(int i=0;i<3;i++){
    float l=float(i);
    vec2 u=town+vec2(eye.x*.024*l,eye.y*.019*l);
    c=envVillage(c,u,l,grain,cuts.z);
  }
  vec2 terrace=town+vec2(.52+.042*eye.x,.53+.042*eye.y);
  float flowers=envCloud(terrace*9.2)+.23*envNoise(terrace*79.);
  float spread=length(terrace*vec2(.93,1.33))-.028*sin(terrace.x*29.);
  if(spread<.092+.247*flowers){
    c=mix(vec3(.067,.024,.15),vec3(.028,.27,.20),step(.47,flowers));
    float buds=envNoise(terrace*78.)+.14*grain;
    c=mix(c,mix(vec3(1.21,.045,.38),vec3(2.18,.41,.31),step(.86,buds)),step(.693,buds));
    c*=1.-.68*cuts.z;
  }
  c*=.914+.12*grain+.083*stroke;
  c+=vec3(.61,.21,.09)*exp(-5.*distanceToSun)*(.27+.052*beat)*(1.-cuts.z);
  float value=dot(c,vec3(.38,.42,.2))+.062*stroke;
  vec3 printColor=mix(vec3(.017,.026,.125),vec3(.039,.27,.84),step(.24,value));
  printColor=mix(printColor,vec3(1.53,.62,.11),step(.48,value));
  printColor=mix(printColor,vec3(2.14,1.73,1.13),step(.97,value));
  if(cuts.y>0.){
    vec2 rosette=(p-sun)/(.57+.43*frame);
    float a=atan(rosette.y,rosette.x)-t*.073;
    float l=length(rosette);
    float border=l-.128/(.766+.234*abs(sin(a*4.)));
    float star=max(step(abs(border),.005),step(abs(l-.104),.004));
    star=max(star,step(.054,l)*step(l,.091)*step(.64,abs(sin(a*12.))));
    printColor=mix(printColor,vec3(2.4,1.83,1.12),1.-smoothstep(.12,.19,l));
    printColor=mix(printColor,vec3(.012,.087,.47),star);
    c=mix(c,printColor,cuts.y);
  }
  return envGrade(c,q);
}
`;

const eclipse = `
vec3 envOrbits(vec3 c, vec2 p, float t, float radius){
  vec3 brass=vec3(1.39,.66,.17), ice=vec3(.17,.74,1.43);
  for(int i=0;i<3;i++){
    float k=float(i);
    vec2 u=envTurn(.4-.29*k+.041*t)*p;
    float orbit=radius+.19+.095*k;
    vec2 scale=vec2(1.,.45+.11*k);
    float d=length(u/scale)-orbit;
    float front=smoothstep(-.02,.02,length(p)-radius)+step(u.y,0.);
    vec3 metal=mix(brass,ice,.5*k);
    c+=metal*min(front,1.)*(.94*exp(-476.*abs(d))+.14*exp(-134.*abs(d-.02)));
    float phase=t*(.83-.19*k)+2.341*k;
    vec2 planet=orbit*scale*vec2(cos(phase),sin(phase));
    vec2 normal=(u-planet)/(.047-.008*k);
    float r=length(normal);
    if(r<1.05&&(planet.y<0.||length(p)>radius)){
      float lit=max(0.,dot(normal,-normalize(planet)));
      vec3 shade=vec3(.008,.01,.054)+metal*(lit+.36*pow(max(0.,r),9.));
      c=mix(c,shade,1.-smoothstep(.96,1.05,r));
    }
  }
  return c;
}
vec3 world(vec2 q, vec3 ray, vec3 eye, float t, float beat){
  vec2 p=q+envDrift(ray,eye)*.42;
  float w=min(1.+.18*(aspect-1.),1.);
  float r=length(p);
  float angle=atan(p.y,p.x);
  vec2 cuts=envCuts(min(t,11.)).xy;
  float finish=smoothstep(8.,12.,t);
  float radius=(.296+.066*sin(.53*t+.29)+.152*finish)*w;
  float d=r-radius;
  vec2 dir=p/max(r,.001);
  float spin=t*.063;
  vec2 flame=envTurn(spin)*dir;
  float plume=envCloud(flame*4.98+vec2(2.8*d-.23*t,1.6*d+.31*t));
  float swirl=envNoise(flame*29.+plume+1.85*d);
  float dust=envNoise(flame*103.+.18*t+3.*plume);
  float spikes=plume*.5+swirl*.43+dust*.21;
  float emission=.27+pow(spikes,3.)*4.9;
  vec3 gold=vec3(1.69,.59,.044),scarlet=vec3(1.28,.033,.014);
  vec3 hot=vec3(2.62,1.97,.88);
  vec3 c=vec3(.033,.004,.021)+scarlet*.13*envCloud(p*3.+vec2(0.,t*.04));
  c+=vec3(.96,.63,.38)*(envStars(p*64.,t)+envStars((p+.046*ray.xy)*127.,t*.43)*.44);
  float tongues=abs(d-.086*spikes*spikes);
  float corona=exp(-abs(d)*9.)*(.63+.88*emission);
  vec3 fire=mix(scarlet,gold,smoothstep(.04,.97,spikes));
  c+=scarlet*corona*.56;
  c+=fire*(.79*exp(-tongues*76.)+1.91*exp(-abs(d)*27.)+.11*corona*emission);
  float ring=abs(d-.061);
  c+=gold*(.28*exp(-ring*287.)+.16*exp(-abs(ring-.013)*570.));
  float core=1.-smoothstep(-.0018,.0018,d);
  vec3 shadow=vec3(.017,.005,.025)+vec3(.19,.013,.03)*exp(-abs(d)*17.)*emission*.47;
  c=mix(c,shadow,core);
  if(cuts.x>0.){
    vec3 sky=c.bgr*vec3(.65,.41,.79)+vec3(.008,.017,.067);
    c=mix(c,envOrbits(sky,p,t,radius),cuts.x);
  }
  if(cuts.y>0.){
    float lobe=.5+.5*cos(24.*angle-1.61*t+5.84*d);
    float needle=pow(lobe,4.);
    float petal=.094+.16*lobe;
    float line=exp(-319.*abs(d-petal))+.58*exp(-326.*abs(d-petal+.042));
    float dots=pow(.5+.5*cos(96.*angle+.59*t),13.)*exp(-236.*abs(d-.047));
    c+=gold*(line+1.62*dots+needle*.64*exp(-8.*abs(d)))*cuts.y;
    c+=vec3(1.14,.026,.19)*cuts.y*exp(-7.*abs(d-petal));
  }
  float a=2.78-.586*t+.42*sin(.72*t);
  vec2 star=p-radius*vec2(cos(a),sin(a));
  float align=exp(-length(star)*8.);
  float stroke=exp(-abs(d)*372.)+.28*exp(-abs(d)*89.);
  float sparkle=pow(.5+.5*cos(angle*58.+t),22.)*exp(-abs(d-.067)*390.);
  c+=hot*((1.34+2.*align+.14*beat)*stroke+.42*sparkle);
  float flash=.83+.14*sin(t*2.)+.31*finish;
  c+=hot*flash*(.32*align+2.2*exp(-length(star)*42.));
  c+=vec3(1.68,.73,.31)*flash*(.64*exp(-abs(star.y)*525.-5.4*abs(star.x))+.28*exp(-abs(star.x)*434.-19.*abs(star.y)));
  return envGrade(c,q);
}
`;

export const environments: string[] = [nebula, canyon, chess, glass, signals, fields, dawn, eclipse].map((scene) => shared + scene);
