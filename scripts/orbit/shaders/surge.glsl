uniform mat4 joints[17];
uniform sampler2D coast;

float rockDistance(vec3 p) {
    vec3 banks=textureLod(coast,(p.xz+96.)/vec2(192.,384.),0.).rgb;
    return mix(banks.g,p.y<0.?banks.r:banks.b,sat(abs(p.y)));
}

vec3 wave(vec2 at,vec2 dir,float lengthM,float amplitude,float offset,inout vec3 dx,inout vec3 dz) {
    float k=2.*PI/lengthM;
    float phase=dot(dir,at)*k-sqrt(9.81*k)*swellTime+offset;
    float height=amplitude*sin(phase);
    float roll=amplitude*cos(phase);
    vec3 slope=k*vec3(-dir.x*height,roll,-dir.y*height);
    dx+=dir.x*slope;
    dz+=dir.y*slope;
    return vec3(dir.x*roll,height,dir.y*roll);
}

vec3 sea(vec2 rest,out vec3 dx,out vec3 dz){
    vec3 pos=vec3(rest.x,0.,rest.y);
    dx=vec3(1,0,0);
    dz=vec3(0,0,1);
    float distanceXZ=length(rest-eye.xz);
    float swell=sm(280.,58.,distanceXZ);
    float chop=sm(42.,11.,distanceXZ);
    if(swell>0.){
        pos+=wave(rest,vec2(.44,.9),47.,.455*swell,.7,dx,dz);
        pos+=wave(rest,vec2(-.41,.91),34.,.29*swell,3.6,dx,dz);
        pos+=wave(rest,vec2(.81,.59),25.,.21*swell,1.7,dx,dz);
        pos+=wave(rest,vec2(-.08,1.),18.,.17*swell,4.4,dx,dz);
        pos+=wave(rest,vec2(.18,.98),10.5,.101*sm(84.,29.,distanceXZ),2.9,dx,dz);
        pos+=wave(rest,vec2(-.83,.56),7.3,.066*sm(64.,24.,distanceXZ),4.,dx,dz);
    }
    if(chop>0.){
        pos+=wave(rest,vec2(-.14,.99),4.6,.038*chop,.1,dx,dz);
        pos+=wave(rest,vec2(.57,.82),3.2,.028*chop,4.8,dx,dz);
        pos+=wave(rest,vec2(.89,.45),2.2,.016*chop,2.3,dx,dz);
    }
    return pos;
}

float surfaceHeight(vec2 at){
    vec3 dx,dz;
    vec2 rest=at;
    for(int i=0;i<3;i++)rest+=at-sea(rest,dx,dz).xz;
    return sea(rest,dx,dz).y;
}

float runup(vec3 p, inout vec3 dx, inout vec3 dz) {
    float wash=sm(.43,.04,rockDistance(p));
    if(wash<=0.)return 0.;
    float eddy=fbm(p.xz*.67+swellTime*vec2(.17,-1.18))-.5;
    float lift=.15+.32*sm(-.48,.87,p.y)+.65*eddy;
    lift*=sm(65.,41.,length(p.xz-eye.xz))*sm(8.,6.9,t)*sm(62.,69.,p.z)*sm(280.,271.,p.z);
    dx.y+=(sm(.43,.04,rockDistance(p+vec3(.375,0.,0.)))-wash)*lift/.375;
    dz.y+=(sm(.43,.04,rockDistance(p+vec3(0.,0.,.375)))-wash)*lift/.375;
    return lift*wash;
}

float ridgeX(float z){
    return 10.46-.017*(z-37.)-6.88*(swellTime-15.31875)+.49*sin(z*.276+.42);
}

vec2 curve(float u,vec2 a,vec2 b,vec2 c,vec2 d){
    float v=1.-u;
    return v*v*(v*a+3.*u*b)+u*u*(3.*v*c+u*d);
}

// A material coordinate runs from the trough, under the lip and over the falling crest.
vec2 barrel(float u,float fall){
    vec2 toe=vec2(-.45,.048);
    vec2 face=vec2(-.173,.738);
    vec2 lip=vec2(-1.04-.179*fall,.83-1.08*fall*fall);
    vec2 cap=vec2(-.53,1.115-.132*fall);
    vec2 back=vec2(1.48,.47);
    if(u< -1.53)return curve((u+3.5)/1.97,vec2(-3.5,0.),vec2(-2.84,0.),vec2(-1.18,-.18),toe);
    if(u< -.65)return curve((u+1.53)/.88,toe,vec2(-.124,.15),vec2(-.019,.455),face);
    if(u<0.)return curve(1.+u/.65,face,vec2(-.31,.99),lip+vec2(.175,.36+.34*fall),lip);
    if(u<.145)return curve(u/.145,lip,lip-vec2(.036,.087),lip-vec2(.073,.081),lip+vec2(-.081,.006));
    if(u<.78)return curve((u-.145)/.635,lip+vec2(-.081,.006),lip+vec2(-.129,.47+.41*fall),cap-vec2(.351,0.),cap);
    if(u<2.14)return curve((u-.78)/1.36,cap,cap+vec2(.721,0.),vec2(.81,.722),back);
    return curve((u-2.14)/2.86,back,vec2(2.55,.063),vec2(4.05,0.),vec2(5.,0.));
}

vec4 breaker(vec2 p){
    float z=p.y;
    float phase=swellTime-15.291-.033*(z-36.);
    float area=sm(7.,8.94,t)*sm(11.39,10.01,t)*sm(-9.,22.,z)*sm(61.,47.,z);
    float u=(p.x-ridgeX(z))/5.85;
    float crossSea=sm(-41.,-19.,p.x)*exp(-sq((p.x+11.4-6.7*phase+.21*(z-34.))*.153));
    vec4 q=vec4(.0,1.96*crossSea,0.,.0);
    if(u> -3.5 && u<5.){
        vec2 st=vec2(p.x+phase*6.7,z-phase);
        float swell=textureLod(noiseField,st*.0041,1.).b-.5;
        float chop=textureLod(noiseField,st*.016,1.).a-.5;
        float overturn=sm(-.49,-.04,phase);
        float fall=sm(-.17,.38,phase);
        float broken=sm(.283,.685,phase);
        float peak=exp(-sq(u*.827));
        vec2 stand=vec2(u-.36*peak,peak*.84);
        vec2 profile=mix(stand,barrel(u,fall),overturn);
        float lip=exp(-sq((u-.095)*4.92));
        float crest=exp(-sq((u-.35)*1.21));
        float scale=1.+.099*sin(.328*z+.71)+.156*swell;
        vec2 move=profile-vec2(u,0.);
        move.y*=scale;
        move+=vec2(-.127,.16)*crest*(swell+.52*chop);
        float spray=textureLod(noiseField,vec2(z,phase*3.)*.024,1.).b-.5;
        float ripple=textureLod(noiseField,vec2(z*1.79,p.x+phase*4.7)*.013,1.3).a-.5;
        move+=lip*vec2(-.18,.42)*(swell+chop+spray)*overturn;
        move+=crest*vec2(-.083,.095)*(spray+ripple);
        vec2 white=vec2(-.71,.35+.51*swell+.362*chop)*exp(-sq((u+.27)*.88));
        q.xy+=5.85*mix(move,white,broken);
        q.z+=crest*(.26*sin(1.24*z)+.41*swell+.12*chop);
        float impact=exp(-sq((u+2.44+.47*chop)*1.86))*sm(.21,.38,phase)*sm(.99,.48,phase);
        q.y+=impact*(1.32+2.56*chop+1.61*spray);
        q.x-=impact*.87;
        q.w=(lip+.087*crest)*overturn*(.54+1.9*swell+1.9*chop+1.26*spray);
        q.w+=impact+broken*exp(-sq((u+.23+chop)*1.12))*(.74+1.2*chop);
    }
    return q*area;
}

vec4 impulse(vec2 delta,float age,vec2 eddy){
    if(age<=0. || age>3.6)return vec4(0.);
    float r=length(delta);
    vec2 dir=delta/max(.42,r);
    float strength=sm(0.,.32,age)*sm(3.6,.39,age);
    float front=r-.68-3.71*age+.61*sin(dot(delta,vec2(.53,1.21)))+2.03*eddy.x;
    float lip=exp(-sq(front*.77))*strength;
    float swell=(.68+1.46*eddy.x+1.92*eddy.y)*lip;
    float chop=sin(front*2.96)*exp(-sq(front*.32))*strength;
    vec2 shift=dir*(.19*swell+.067*chop);
    float height=swell+.14*chop-.41*exp(-sq(r*.48))*strength;
    float air=exp(-sq((front+.48)*.56))*strength*(.81+.96*eddy.x+1.45*eddy.y);
    return vec4(shift.x,height,shift.y,air);
}

// Horizontal drift, height and the fraction of the crest breaking into foam.
vec4 punch(vec2 p) {
    vec4 q=vec4(0.);
    float a=action();
    float roll=0.;
    if(a>0.)roll=sin(swellTime*1.8+.39*p.y+p.x*.32)*.72+cos(p.y*1.28-swellTime*.42)*.25;
    if(t<11.62 && p.y> -9.)q=breaker(p);
    if(t>11.05&&a>0.){
        float radius=length(p+vec2(0.,1.))-19.+sin(p.y*.195)*2.;
        q.y+=a*sm(6.,-6.,p.y)*exp(-.04*sq(radius))*(2.54+1.37*roll+.89*(fbm(p*.97)-.5))*sm(11.05,13.,t);
    }
    if(t>12. && t<19.2){
        float age=sprayTime-12.16;
        vec2 diff=(p-vec2(-2.93,.17))*vec2(.76,1.);
        float dist=length(diff);
        vec2 dir=diff/max(.1,dist);
        float eddy=fBm(p*.64+vec2(age*.16,.5))-.5;
        float arc=sin(4.*dir.y+dir.x*3.7)+.63*cos(dir.y*9.-dir.x*4.2);
        float base=sm(12.,12.86,t)*sm(14.1,13.2,t)*exp(-sq(dist*.48));
        float front=dist-1.31-max(0.,age)*2.35+2.03*eddy+.36*arc;
        float swell=sm(0.,.54,age)*sm(19.2,13.49,t);
        float curl=exp(-sq(front*.94))*swell*(.84+.26*arc+.7*eddy);
        float ripple=sin(3.2*front)*exp(-sq(front*.38))*swell;
        q.xz+=dir*(.3*curl+.08*ripple);
        q.y+=.6*base+curl*(.49+.32*dir.x+2.69*eddy)+.19*ripple;
        q.w+=.31*base+curl*(.57+1.54*eddy+.21*roll)+.42*swell*exp(-sq((front+.55)*.51));
    }
    if(t>18.85 && t<21.54){
        vec2 fin=p-mix(vec2(4.1,-1.9),vec2(5.7,-.2),sm(18.85,20.16,t));
        float splash=sm(18.85,19.39,t)*sm(21.54,20.,t)*exp(-.74*dot(fin,fin));
        q.y+=.36*splash;
        q.w+=.85*splash;
    }
    if(t>19.97 && t<24.){
        float age=t-20.;
        vec2 eddy=textureLod(noiseField,p*.006+age*vec2(-.003,.001),.91).ba-.5;
        eddy+=.57*(textureLod(noiseField,p*.014-.003*age,.95).ba-.5);
        q+=impulse(p-vec2(6.2,-.1),age,eddy);
        q+=.84*impulse(p-vec2(9.49,-.21),age-.067,eddy.yx);
        q+=.86*impulse(p-vec2(2.19,.22),age-.205,-eddy.yx);
        q+=.67*impulse(p-vec2(-1.57,2.35),age-.39,-eddy);
    }
    return q;
}
