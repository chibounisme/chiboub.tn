uniform mat4 joints[17];
uniform sampler2D coast,displacement;

float shelter(vec2 p){
    return sm(71.,43.,length((p-vec2(-10.,25.))*vec2(1.,.45)));
}

vec3 wave(vec2 at,vec2 dir,float lengthM,float amplitude,float phase0,float clock,inout vec3 dx,inout vec3 dz){
    float k=2.*PI/lengthM;
    float phase=dot(dir,at)*k-sqrt(9.81*k)*clock+phase0;
    float height=amplitude*sin(phase);
    float roll=amplitude*cos(phase);
    vec3 slope=k*vec3(-dir.x*height,roll,-dir.y*height);
    dx+=dir.x*slope;
    dz+=dir.y*slope;
    return vec3(dir.x*roll,height,dir.y*roll);
}

vec3 swells(vec2 rest,float clock,float scale,out vec3 dx,out vec3 dz){
    dx=vec3(1,0,0);
    dz=vec3(0,0,1);
    vec3 pos=vec3(rest.x,0.,rest.y);
    pos+=wave(rest,vec2(.44,.9),47.,.455*scale,.7,clock,dx,dz);
    pos+=wave(rest,vec2(-.41,.91),34.,.29*scale,3.6,clock,dx,dz);
    pos+=wave(rest,vec2(.81,.59),25.,.21*scale,1.7,clock,dx,dz);
    pos+=wave(rest,vec2(-.08,1.),18.,.17*scale,4.4,clock,dx,dz);
    return pos;
}

vec3 sea(vec2 rest,out vec3 dx,out vec3 dz){
    float distanceXZ=length(rest-eye.xz);
    float range=sm(280.,95.,distanceXZ);
    float lee=shelter(rest);
    vec3 pos=swells(rest,t,range*mix(1.,.6,lee),dx,dz);
    float lod=log2(max(1.,distanceXZ*.047));
    pos+=(textureLod(displacement,rest/wavePeriods.x,lod).xyz-.5)*range*mix(1.,.5,lee);
    return pos;
}

float surfaceHeight(vec2 at){
    vec3 dx,dz;
    vec2 rest=at;
    for(int i=0;i<3;i++)rest+=at-sea(rest,dx,dz).xz;
    return sea(rest,dx,dz).y;
}

float rockDistance(vec3 p){
    vec3 banks=textureLod(coast,(p.xz+96.)/vec2(192.,384.),0.).rgb;
    return mix(banks.g,p.y<0.?banks.r:banks.b,sat(abs(p.y)));
}

float runup(vec3 p,inout vec3 dx,inout vec3 dz){
    float wash=sm(.43,.04,rockDistance(p));
    if(wash<=0.)return 0.;
    float eddy=fbm(p.xz*.67+t*vec2(.17,-1.18))-.5;
    float lift=(.13+.29*sm(-.48,.87,p.y)+.65*eddy)*(1.-.56*shelter(p.xz));
    dx.y+=(sm(.43,.04,rockDistance(p+vec3(.375,0.,0.)))-wash)*lift/.375;
    dz.y+=(sm(.43,.04,rockDistance(p+vec3(0.,0.,.375)))-wash)*lift/.375;
    return lift*wash;
}

const vec2 divePoint=vec2(-30.,25.);
const vec2 jaw=vec2(-2.,0.);
const vec2 finStart=vec2(3.09,-3.02);
const vec2 finSpan=vec2(1.54,2.51);
const float emergence=25.439;
const float finContact=27.0;
const float landing=27.459;

vec2 pectoral(float u){
    return finStart+finSpan*vec2(u,u*(2.-u));
}

vec2 bladeTrack(float u){
    return vec2(-5.+3.*u,-.69+1.26*u+2.43*(1.-exp(-2.47*u)));
}

float bladeTime(float u){
    return 27.+u-.12*sm(.20,.58,u);
}

vec2 flank(float x){
    return vec2(x,-.55-.10*(x-5.39)+.24*sm(4.3,.5,x));
}

float entryTime(float x){
    return landing+.068*sm(5.39,9.65,x)+.24*sm(5.39,.5,x);
}

vec2 advance(float elapsed){
    return vec2(1.46,.15)*(1.-exp(-elapsed))+.12*elapsed;
}

float reach(float x,float age,float side){
    float beam=.36+.91*sm(.5,4.,x)*sm(10.15,7.7,x);
    float lead=side*(.84+.21*side)*sm(0.,.34,age);
    return beam*sm(-.046,.18,age)+age*(2.29+1.37*exp(-1.6*age))+lead;
}

float crestRadius(float travel,float away){
    return mix(.71+travel*(4.06-1.04*travel),1.45+5.1*travel,away);
}

vec2 reboundCenter(float elapsed){
    return vec2(6.73-1.81*sm(1.23,1.93,elapsed),-.46+.43*sm(1.15,1.63,elapsed));
}

vec4 surfacing(vec2 p,float time){
    vec3 head=(joints[1]*vec4(3.9,1.018,0.,1.)).xyz;
    vec3 back=(joints[3]*vec4(-2.,1.07,0.,1.)).xyz;
    vec3 tail=(joints[8]*vec4(-6.43,.1,0.,1.)).xyz;
    vec2 axis=head.xz-back.xz;
    float u=sat(dot(p-back.xz,axis)/max(.01,dot(axis,axis)));
    vec3 spine=mix(back,head,u);
    vec2 delta=p-spine.xz;
    float r=length(delta);
    vec2 eddy=textureLod(noiseField,p*.012-.004*time,1.).ba-.5;
    float bow=sm(-.64,.26,spine.y)*exp(-sq((r-.78+.92*eddy.x)*1.8));
    float age=time-2.;
    float crest=length(p-vec2(-31.69,28.21))-1.04-1.33*age+.59*eddy.y;
    float ripple=sm(-.29,.29,age)*exp(-.43*max(0.,age)-sq(crest*.84));
    vec2 edge=(joints[8]*vec4(0.,0.,1.,0.)).xz;
    vec2 fluke=p-tail.xz-edge*clamp(dot(p-tail.xz,edge),-1.88,1.88);
    float liftOff=sm(5.84,6.58,time)*sm(7.33,6.86,time);
    float sink=sm(8.39,8.74,time);
    vec2 stem=p-tail.xz+vec2(-edge.y,edge.x)*.87*sm(8.44,7.55,time);
    float wake=(.56*liftOff+sink)*exp(-sq(length(fluke+.49*eddy)*1.63));
    wake+=sm(6.27,6.94,time)*sm(8.84,8.44,time)*exp(-sq(length(stem)*1.93));
    float lift=.14*bow+.097*ripple*cos(crest*3.7)+wake*(.086+.31*eddy.x);
    float air=bow*(.41+.92*eddy.y)+.19*ripple+wake*(.91+1.24*eddy.x);
    return vec4(.37*bow*delta.x,lift,.37*bow*delta.y,max(0.,air));
}

// XZ carries the foam back to its material coordinates. Y is the water height at the skin.
vec4 disturbance(vec2 p,float time){
    if(time<10.)return surfacing(p,time);
    vec4 q=vec4(0.);
    float rise=time-emergence;
    if(rise<-.77||time>landing+13.)return q;
    vec2 st=p-vec2(.31,.12)*rise;
    vec2 eddy=textureLod(noiseField,st*.007,1.).ba-.5;
    vec2 chop=textureLod(noiseField,st*.023+.031*eddy,.95).ba-.5;
    if(rise<6.){
        vec2 delta=p-jaw-vec2(4.24,-.88)*min(rise,0.);
        delta+=vec2(.28,-.28)*sm(0.,.26,rise);
        delta*=vec2(.81,1.);
        float r=length(delta);
        vec2 dir=delta/max(.31,r);
        float age=max(0.,rise);
        float front=r-.78-2.18*age+1.39*eddy.x+.61*chop.y+.21*dir.y;
        float bow=sm(-.77,.03,rise)*sm(.48,.04,rise)*exp(-sq(.59*r));
        float crest=exp(-sq(front*1.27))*sm(0.,.22,rise)*exp(-1.09*age);
        float skirt=sm(0.,.23,rise)*sm(1.85,1.06,rise)*exp(-sq((r-1.28+eddy.y)*1.29));
        float wash=sm(.04,.49,rise)*sm(6.,.39,rise)*sm(.9,-1.9,front)*exp(-.047*r*r);
        q.y=.10*bow+crest*(.48+.85*eddy.y)+skirt*(.41+1.17*chop.x)-.19*wash;
        q.w=.78*crest+1.12*skirt+wash*(.73+1.47*eddy.x+1.32*chop.y);
        q.xz=dir*.51*crest+.31*wash*delta+.74*wash*eddy;
    }
    if(time>26.55&&time<33.34){
        float u=clamp((p.x+5.)/3.,-.25,2.43);
        vec2 delta=p-bladeTrack(u);
        float age=time-bladeTime(u);
        float trail=sm(-.19,.13,age)*sm(3.9,.13,age)*exp(-sq(length(delta+eddy)*(1.43-.21*age)));
        float blade=sm(-.24,.11,u)*sm(2.3,1.5,u)*exp(-sq(6.*age)-sq(2.4*(delta.y-.24+.48*chop.x)));
        q.y+=trail*(.12+.73*chop.y)*sm(.95,.05,age)+blade*(.275+.51*eddy.x+.48*chop.y);
        q.w+=blade*(1.28+.84*chop.y);
        q.w+=trail*(.93+1.43*eddy.y+1.32*chop.x);
        q.xz+=trail*(.28*delta+.48*chop);
    }
    if(time>finContact&&time<finContact+3.45){
        float u=sat(dot(p-finStart,finSpan)/dot(finSpan,finSpan));
        vec2 axis=finSpan*vec2(1.,2.-2.*u);
        u=sat(u+dot(p-pectoral(u),axis)/dot(axis,axis));
        float age=time-finContact-.45*u;
        vec2 delta=p-pectoral(u);
        float r=length(delta);
        float front=r-.21-2.31*age+.74*eddy.x;
        float wave=sm(0.,.091,age)*sm(1.16,.13,age)*exp(-sq(1.87*front));
        q.y+=wave*(.092+.27*chop.y);
        q.w+=1.14*wave+.71*sm(0.,.2,age)*sm(3.,.32,age)*sm(.47,-.8,front)*exp(-r*r);
        q.xz+=.34*wave*delta;
    }
    if(time<=landing)return q;
    float elapsed=time-landing;
    vec2 drift=advance(elapsed);
    float x=clamp(p.x-drift.x,.5,9.65);
    float age=time-entryTime(x);
    if(age<=0.)return q;
    vec2 delta=p-drift-flank(x);
    float r=length(delta);
    vec2 dir=delta/max(.18,r);
    float load=(.42+.58*sm(.5,3.7,x))*(.83+.32*dir.y)*exp(-sq(.87*delta.x));
    vec2 bore=textureLod(noiseField,.018*(delta-dir*min(2.,age)*1.71+vec2(x,0.)),1.26).ba-.5;
    float rough=1.48*eddy.x+1.67*bore.y+1.12*chop.y+.28*sin(1.74*x+2.2*dir.y);
    float front=r-reach(x,age,dir.y)+rough*sm(0.,.51,age);
    float push=.57*sm(0.,.31,age)*exp(-.96*age);
    float ridge=exp(-sq(front*mix(.94,1.55,sm(-.71,.41,front))))*push*load;
    float face=sm(.83,-.21,front)*sm(-3.5,-.68,front)*push*load;
    float fold=sin(3.72*front+1.93*eddy.x)*exp(-sq(front*.46))*push*load;
    float trough=sm(.04,.28,age)*sm(1.07,.34,age)*exp(-sq(r*.61));
    vec2 roll=textureLod(noiseField,vec2(x,front-1.21*age)*.047+.018*bore,1.).ba-.5;
    // The far side clears the rolling flank and carries the taller jet.
    float travel=max(0.,elapsed-.071);
    float collapse=sm(.63,1.09,travel);
    float away=sm(-.1,-.8,dir.y);
    float center=mix(9.,7.4,away)-.14*collapse;
    float lip=r-crestRadius(travel,away)+.45*rough+.61*bore.y+.56*roll.y;
    float span=x-center;
    float peak=exp(-sq(span*.46)-sq(sq(span*.53))-sq(lip*1.56));
    float curl=exp(-sq((span+1.76)*1.09)-sq((lip-.83+.71*roll.x)*1.54));
    float flight=max(0.,elapsed-.071+.048*away);
    float lift=max(0.,flight*(mix(5.66,7.35,away)-4.905*flight))*abs(dir.y)*exp(-sq(delta.x))*sm(0.,.16,flight);
    float crest=lift*mix(peak,.63,curl);
    float apron=lift*exp(-sq(span*.46)-sq((lip-.56)*.89));
    vec2 churn=textureLod(noiseField,vec2(.022*x,.019*front+.014*age),1.).rg-.5;
    float rebound=sm(1.15,1.63,elapsed)*sm(2.33,1.69,elapsed);
    vec2 hollow=p-reboundCenter(elapsed);
    rebound*=exp(-sq(length((hollow+chop+.83*churn)*vec2(1.06,1.38))));
    q.y+=ridge*(.83+1.53*eddy.y+1.52*bore.x+1.72*roll.y)+face*(.58+2.41*chop.x)+.17*fold-.34*trough;
    q.y+=crest*clamp(.823+1.11*roll.x+.45*chop.x+.97*churn.x,.52,.987)+rebound*(1.24+1.47*chop.y+.87*churn.y);
    float wash=sm(.02,.43,age)*exp(-age*(.27+.62*eddy.y))*sm(13.,8.,age);
    float trail=sm(.71,-1.39,front)*sm(4.24+1.87*age,1.29,r+rough*1.86);
    float wake=wash*trail*max(0.,1.24+3.31*eddy.y+3.13*chop.x);
    float washEdge=sm(.43,1.56,age)*sm(5.31,2.08,age)*max(0.,dir.y)*exp(-sq(.43*delta.x));
    washEdge*=sm(1.21,-.27,front)*sm(-4.13,-.76,front)*max(0.,.82+3.11*bore.x+2.62*roll.y+1.48*eddy.x);
    q.y+=washEdge*(.126+.52*roll.x-.41*chop.y);
    q.w+=crest*(.67+2.13*chop.x)+apron*(.46+1.31*churn.y)+1.36*rebound+1.16*washEdge;
    q.w+=ridge*(2.67+2.47*roll.x)*sm(1.39,.45,front)*sm(2.54,.76,age)+face*1.34+wake;
    q.xz+=dir*(.46*ridge+crest*(.41-.69*collapse))+.68*hollow*rebound+trail*wash*(drift+delta*.33+eddy*2.67);
    return q;
}

vec4 punch(vec2 p){
    return disturbance(p,t);
}
