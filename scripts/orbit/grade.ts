export const grade = `
uniform float seconds;
uniform float cut;
uniform float scene;

float grey(vec3 c) {
  return dot(c,vec3(.218,.704,.078));
}
float halftone(vec2 p,float density){
  vec2 dots=fract(mat2(.82,.57,-.57,.82)*p)-.5;
  float size=sqrt(max(0.,density))*.67;
  return 1.-smoothstep(size-.08,size+.08,length(dots));
}
vec3 processFilm(vec3 c,vec2 q) {
  if(seconds<=15.2||seconds>=132.8)return c;
  float t=mod(seconds,4.);
  float jump=min(t,4.-t);
  float hold=smoothstep(.12,.83,jump);
  float shot=floor(seconds*.25);
  float change=floor(seconds*.25+.5);
  float l=grey(c);
  float contrast=smoothstep(.09,.81,l);
  vec2 px=vec2(1./aspect,1.)*max(pixel.y,.00095);
  float dots=halftone(q*129.,1.-l);
  float tissue=hash(floor(q*427.)+floor(seconds*9.))-.5;
  float screen=sin(q.y*1577.)*.5+.5;
  vec3 left=texture2D(source,uv-vec2(px.x*1.76,0.)).rgb;
  vec3 high=texture2D(source,uv+vec2(0.,px.y*1.76)).rgb;
  float edge=sat(1.14*length(c-left)+1.01*length(c-high));
  vec3 rgb=vec3(left.r,c.g,high.b);
  vec3 ink=vec3(.019,.011,.069);
  vec3 white=vec3(1.,.954,.826);
  vec3 result=c;
  if(shot==5.){
    float flare=pow(sat(1.-abs(q.y-.209)*1.74),11.);
    result+=vec3(.33,.34,.85)*flare*.12;
  }else if(shot==6.||shot==16.){
    vec3 swatch=floor(c*6.+.61)/6.;
    result=mix(rgb,swatch,.66);
    result*=1.-.17*dots-.29*edge*(1.-contrast);
    result+=.035*tissue;
  }else if(shot==7.){
    result=mix(c,c.brg,.12);
    result+=.09*edge*vec3(.42,1.,.72);
    result=mix(result,result*result*(3.-2.*min(result,vec3(1.))),.41);
  }else if(shot==9.){
    vec2 rulers=abs(fract(q*vec2(18.,18.)+.02*seconds)-.5);
    float grid=step(.481,max(rulers.x,rulers.y));
    vec3 cyan=vec3(.05,.74,.99);
    result=vec3(.014,.072,.19)+.073*grid*cyan+cyan*(.95*l+.16*edge);
    result+=vec3(.67,.36,.23)*edge;
    result=mix(result,white,smoothstep(.51,.91,l));
    result+=.046*tissue;
  }else if(shot==10.||shot==18.){
    result=mix(c,rgb,.22);
    result+=.094*edge*vec3(.16,.96,1.);
    result*=1.-screen*.085;
  }else if(shot==11.){
    float tone=l+tissue*.038;
    vec3 pigment=mix(vec3(.056,.023,.121),vec3(.08,.247,.47),smoothstep(.06,.12,tone));
    pigment=mix(pigment,vec3(.96,.255,.102),smoothstep(.172,.31,tone));
    pigment=mix(pigment,white,smoothstep(.45,.74,tone));
    result=mix(pigment,c,.26)-.026*dots+.03*tissue;
  }else if(shot==14.){
    float silver=smoothstep(.02,.76,l);
    result=vec3(.021,.028,.035)+vec3(.97,.995,1.)*silver;
    result=mix(result,c,.09)+tissue*.064;
  }else if(shot==17.){
    vec2 grid=vec2(1./aspect,1.)/156.;
    vec3 low=texture2D(source,(floor(uv/grid)+.5)*grid).rgb;
    result=mix(floor(low*6.+.4)/6.,c,.15+.85*smoothstep(.43,.73,l));
    result*=1.-.12*step(.83,fract(q.y*156.));
  }else if(shot==20.){
    result=mix(vec3(.035,.926,.718)*l,c,.44);
    result*=.86+.2*screen;
    result+=vec3(.05,.67,.47)*edge*.28;
    result+=.052*tissue;
  }else if(scene==5.){
    vec3 acid=floor(6.*c+.4)/6.;
    result=mix(rgb,acid,.52);
    result=mix(result,ink,sat((.2*dots+.61*edge)*(1.-contrast)));
    result+=.034*tissue;
  }else if(shot==26.||shot==27.||shot==28.){
    vec2 paper=vec2(1./aspect,1.)*vec2(.001,.003)*tissue;
    result=mix(c,texture2D(source,uv+paper).rgb,.27);
    result*=.98+.092*tissue;
    if(shot==28.)result+=.052*edge*vec3(.4,.74,1.);
  }else if(scene==7.){
    result+=vec3(.092,.048,.007)*pow(l,2.);
    result=mix(result,vec3(l),-.13);
  }
  c=mix(c,result,hold);
  float transfer=1.-smoothstep(.06,.55,jump);
  if(transfer>0.){
    float kind=mod(change,6.);
    float shake=sin(atan(q.y,q.x+.00001)*79.+floor(seconds*12.));
    float streak=pow(abs(shake),12.)*smoothstep(.13,.92,length(q));
    float hatch=step(.67,fract(120.*q.x+74.*q.y+2.*tissue));
    vec3 key=mix(vec3(.058,.77,1.),vec3(1.,.24,.41),.5+.5*sin(change*1.61));
    vec3 stamp;
    if(kind==0.){
      stamp=vec3(.04,.048,.108)+key*(l*.31+edge*.68)+white*contrast;
      stamp+=.13*streak;
    }else if(kind==1.){
      stamp=mix(ink,key,step(.14,l));
      stamp=mix(stamp,white,step(.56,l));
      stamp*=1.-.44*hatch*(1.-contrast);
    }else if(kind==2.){
      stamp=mix(c,vec3(l),.83);
      stamp+=vec3(1.,.47,.063)*edge*.45;
      stamp+=.23*streak+.075*tissue;
    }else if(kind==3.){
      vec2 split=vec2(8.,3.)*px;
      vec3 echo=vec3(texture2D(source,uv+split).r,c.g,texture2D(source,uv-split).b);
      stamp=mix(echo,ink,.53*dots);
      stamp+=.18*edge+.17*streak;
    }else if(kind==4.){
      stamp=.09*key+mix(ink,white,floor(5.*l+.41)*.2);
      stamp+=key*edge*.73+.11*streak;
    }else{
      stamp=mix(c,white,edge*.45);
      stamp*=1.-.22*dots;
      stamp+=.15*streak+.087*tissue;
    }
    float weight=abs(cut)<1.?.32:.53;
    c=mix(c,stamp,transfer*weight);
  }
  return c;
}
`;
