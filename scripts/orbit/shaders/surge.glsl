uniform mat4 joints[17];
uniform sampler2D coast;

float rockDistance(vec3 p) {
    vec3 banks=textureLod(coast,(p.xz+96.)/vec2(192.,384.),0.).rgb;
    return mix(banks.g,p.y<0.?banks.r:banks.b,sat(abs(p.y)));
}

vec3 wave(vec2 at,vec2 dir,float lengthM,float amplitude,float offset,inout vec3 dx,inout vec3 dz) {
    float k=2.*PI/lengthM;
    float phase=dot(dir,at)*k-sqrt(9.81*k)*slow+offset;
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
    float chop=sm(48.,13.,distanceXZ);
    if(swell>0.){
        pos+=wave(rest,vec2(.52,.85),43.,.52*swell,.7,dx,dz);
        pos+=wave(rest,vec2(-.74,.67),31.,.39*swell,3.6,dx,dz);
        pos+=wave(rest,vec2(.82,.57),24.,.33*swell,1.7,dx,dz);
        pos+=wave(rest,vec2(-.29,.96),17.,.21*swell,4.4,dx,dz);
        pos+=wave(rest,vec2(.13,.99),9.7,.14*swell,2.9,dx,dz);
        pos+=wave(rest,vec2(.93,.37),6.3,.095*swell,4.,dx,dz);
    }
    if(chop>0.){
        pos+=wave(rest,vec2(-.42,.91),3.3,.046*chop,.1,dx,dz);
        pos+=wave(rest,vec2(.37,.93),2.13,.026*chop,4.8,dx,dz);
        pos+=wave(rest,vec2(-.87,.49),1.48,.021*chop,2.3,dx,dz);
    }
    return pos;
}

float runup(vec3 p, inout vec3 dx, inout vec3 dz) {
    float wash=sm(.43,.04,rockDistance(p));
    if(wash<=0.)return 0.;
    float eddy=fbm(p.xz*.67+slow*vec2(.17,-1.18))-.5;
    float lift=.15+.32*sm(-.48,.87,p.y)+.65*eddy;
    lift*=sm(65.,41.,length(p.xz-eye.xz))*sm(8.,6.9,t)*sm(62.,69.,p.z)*sm(280.,271.,p.z);
    dx.y+=(sm(.43,.04,rockDistance(p+vec3(.375,0.,0.)))-wash)*lift/.375;
    dz.y+=(sm(.43,.04,rockDistance(p+vec3(0.,0.,.375)))-wash)*lift/.375;
    return lift*wash;
}

float ridgeX(float z){
    float n=z*.195;
    return 13.3+4.*sin(n*.58+1.27)+2.1*cos(n*.83-t*.8);
}

// Horizontal drift, height and the fraction of the crest breaking into foam.
vec4 punch(vec2 p) {
    vec4 q=vec4(0.);
    float a=action();
    float roll=0.;
    if(a>0.)roll=sin(slow*1.8+.39*p.y+p.x*.32)*.72+cos(p.y*1.28-slow*.42)*.25;
    if(t<11.62 && abs(p.x)>2.73 && p.y>-12.){
        float n=p.y*.195;
        float u=abs(p.x+sin(p.y*.22)*1.59)-ridgeX(p.y);
        float flank=textureLod(noiseField,(p*vec2(.29,.55)+vec2(1.,-.64)*slow)/63.,1.).b-.5;
        u+=.49*flank+.27*sin(.33*p.y+slow*2.);
        float ridge=exp(-.086*sq(u))*(.68+.202*sin(n*1.7+slow*.37)+.09*cos(n*.35+p.x*.39))*(1.+.065*roll+.164*flank);
        float area=sm(61.,45.,p.y)*sm(-12.,13.,p.y)*sm(11.62,10.22,t)*sm(2.73,7.38,abs(p.x))*sm(44.,27.,abs(p.x));
        float tip=a*area*ridge;
        float reach=tip*(2.8+3.1*sm(.33,.91,tip)+.48*roll);
        float lip=sm(.18,.74,tip)*exp(-.24*sq(u+.58));
        float curl=lip*sm(3.8,9.,abs(p.x)-reach)*(1.+.21*roll);
        q.x=-sign(p.x)*(reach+3.02*curl);
        q.y=tip*(17.+roll)-.8*a*area-1.48*curl;
        q.z=tip*(roll+.49*sin(u+slow));
        q.w=sm(1.,4.,q.y)*sm(1.77,.16,abs(u+.28+flank*1.8))*(.86+flank+.14*roll);
    }
    if(t>11.05&&a>0.){
        float radius=length(p+vec2(0.,1.))-19.+sin(p.y*.195)*2.;
        q.y+=a*sm(6.,-6.,p.y)*exp(-.04*sq(radius))*(3.2+1.6*roll)*sm(11.05,13.,t);
    }
    if(t>11.4&&t<21.43){
        vec2 diff=(p-vec2(-2.64,.16))*vec2(.84,1.);
        float eddy=fbm(p*.59+vec2(slow*.26,.5))-.5;
        float r=length(diff)+1.29*eddy+.28*sin(.72*p.x+1.31*p.y);
        q.y+=1.08*sm(11.4,12.92,t)*sm(14.5,13.3,t)*exp(-sq(r*.35));
        float tt=slow-12.17;
        float front=r-2.5-max(0.,tt)*2.55;
        float crown=exp(-sq(front*.66))*sm(0.,.46,tt)*sm(3.1,.41,tt);
        q.y+=crown*(1.62+1.34*eddy+.32*roll)+sin(2.4*front)*.41*sm(-5.,-.7,front)*sm(2.3,.0,front)*sm(-.13,.55,tt)*sm(4.,1.,tt);
        q.w+=(.68+1.24*eddy+.21*roll)*crown;
    }
    if(t>18.8){
        vec2 contact=p-vec2(3.47,-.22);
        q.y+=.79*exp(-.16*dot(contact,contact))*sm(18.8,19.68,t)*sm(20.67,19.89,t);
    }
    if(t>20.39){
        vec2 crash=p-vec2(5.,0.);
        float r=length(crash*vec2(.58,1.));
        float bend=fbm(crash*.25+vec2(-.7,1.)*slow*.29)-.5;
        float swell=sin(.66*crash.x+.83*crash.y);
        r+=sm(.6,4.9,r)*(.23*swell+.19*cos(.37*crash.x-.91*crash.y)+1.1*bend);
        float tt=t-20.39;
        float front=r-2.83-tt*3.82;
        float strength=sm(.014,.50,tt)*sm(3.6,1.05,tt);
        float crown=exp(-sq(front*.49))*strength;
        q.y+=(1.54+1.76*bend-.28*swell)*crown+(.37*sin(front*1.82)*exp(-sq(front*.16))-.87*exp(-sq(r*.32)))*strength;
        q.w+=crown*(.79+1.02*bend-.16*swell);
    }
    return q;
}
