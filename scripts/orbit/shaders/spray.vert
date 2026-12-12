in vec3 position,seed;
uniform float focal;
out vec4 light;
out float vapor;
out vec2 stretch;

vec3 thrown(vec3 p,float age,inout vec3 v){
    p+=age*v;
    p.y-=4.905*age*age;
    v.y-=9.81*age;
    return p;
}

void main() {
    gl_PointSize=1.;
    gl_Position=vec4(2.,2.,2.,1.);
    light=vec4(0.);
    vapor=0.;
    stretch=vec2(0.);
    float a=position.x*2.*PI;
    vec2 dir=vec2(sin(a),cos(a));
    float h=position.y;
    float u=position.z;
    float r=seed.x;
    float group=fract(seed.z*7.17+u*4.31);
    bool runoff=t>=12.2&&t<19.6&&group<.135;
    vec3 p;
    vec3 velocity=vec3(0.);
    float fade=1.;
    float size=.012+.033*r*r;
    vec3 tint=vec3(.62,.86,1.);
    if (t>=23.5) {
        if(u>.42) return;
        float drift=sm(23.5,24.08,t);
        float bubbles=sm(25.9,24.2,t);
        vec2 eddy=dir*sqrt(seed.y);
        p=vec3(13.*eddy.x+7.,-17.*h,13.*eddy.y-6.);
        p+=vec3(.71*cos(a+t),.32*(t-25.),.31*sin(3.*a+t));
        p=mix(p,vec3(4.+5.*eddy.x,-8.*h,1.+8.*eddy.y)+vec3(.36*cos(t+a), (t-24.)*(.8+1.8*r), .41*sin(t-a)),bubbles);
        fade=drift*(.18+.58*bubbles)*sm(.12,1.5,-p.y)*sm(16.,3.,length(p-eye));
        size*=.51+1.12*bubbles;
        vapor=-1.;
        stretch=vec2(.22*cos(t*3.+a),1.14+.38*r+.13*sin(t*4.+2.*a));
    } else if (t>7. && t<11.55) {
        float z=9.+47.*h;
        float side=seed.y<.5?-1.:1.;
        vec2 base=vec2(side*(ridgeX(z)+1.2*(r-.5))-sin(z*.22)*1.59,z);
        vec3 crest=punch(base).xyz;
        if(crest.y<1.5) return;
        float age=fract(u+slow*(.84+.4*seed.z));
        velocity=vec3(-side*(1.2+2.4*seed.z)+dir.x,2.1+3.6*r,dir.y*1.68);
        vec3 dx,dz;
        p=thrown(sea(base,dx,dz)+crest,age,velocity);
        fade=sm(1.5,6.,crest.y)*sm(0.,.17,age)*sm(1.,.38,age)*sm(11.55,11.16,t);
        tint=mix(vec3(.18,.35,.43),vec3(1.22,1.44,1.48),r)+flash*.38;
        size*=1.23;
    } else if (t<7. && u>.58) {
        float travel=mod(eye.z-41.*h,41.);
        vec2 base=vec2((seed.y-.5)*44.,eye.z-travel);
        if(base.y<62. || base.y>278. || rockDistance(vec3(base.x,0.,base.y))>.54)return;
        vec3 dx,dz;
        p=sea(base,dx,dz);
        p.y+=runup(p,dx,dz);
        float wet=sm(.19,.045,rockDistance(p));
        if(wet<=0.)return;
        float age=fract(u+slow*(.81+.59*seed.z));
        velocity=vec3(dir.x*1.13,1.6+2.57*r,dir.y*1.02);
        fade=wet*sm(-.51,.79,p.y)*sm(7.,6.31,t)*sm(278.,271.,base.y);
        fade*=sm(1.,8.,travel)*sm(41.,31.,travel)*sm(0.,.086,age)*sm(.84,.27,age);
        p=thrown(p,age,velocity);
        size*=1.42;
        if(group<.27){
            vapor=1.+r*63.;
            size=.26+.52*r;
            fade*=.134;
        }
    } else if (t<12.2) {
        if(u>.18) return;
        float life=fract(r+.089*t);
        p=vec3(50.*dir.x+1.,h*36.-1.+5.*life,146.+125.*dir.y);
        tint=mix(vec3(1.,.41,.061),vec3(.06,.73,1.),seed.z);
        fade=sm(7.,5.8,t)*sin(life*PI);
        size*=2.;
    } else if(runoff) {
        float x=mix(-3.12,5.51,seed.y);
        float side=dir.x<0.?-1.:1.;
        float angle=side*(.05+1.59*u);
        float girth=1.2-.038*sq(x-1.48);
        vec3 local=vec3(x,-girth*cos(angle),girth*sin(angle));
        int joint=x>1.74?1:(x<-.98?3:0);
        if(r<.29) {
            local=vec3(1.16+.54*seed.y,-1.83-.09*u,side*(3.26+.91*seed.y));
            joint=side<0.?16:13;
        }
        p=(joints[joint]*vec4(local,1.)).xyz;
        float age=fract(h+.92*slow);
        velocity=vec3(-.31+.47*dir.y,-1.43-.88*r,dir.x*.82);
        p=thrown(p,age,velocity);
        fade=sm(12.83,14.3,t)*sm(19.6,18.68,t)*sm(.15,1.21,p.y)*sm(0.,.08,age)*sm(.98,.22,age);
        fade*=sm(1.,3.,length(p-eye));
        size=.006+.014*sq(r);
        tint=vec3(1.11,1.33,1.49)*(.46+.93*seed.z);
    } else if(group>.73) {
        bool landing=t>19.;
        float elapsed=landing?t-20.39:slow-12.17;
        if(elapsed<=0. || elapsed>3.6) return;
        float radius=landing?2.83+3.82*elapsed:2.5+2.55*elapsed;
        vec2 origin=landing?vec2(5.,0.):vec2(-2.64,.16);
        vec2 base=origin+dir*vec2(landing?1.724:1.19,1.)*(radius+1.61*(u-.5));
        vec4 crest=punch(base);
        if(crest.w<.05) return;
        float age=fract(seed.z+elapsed*(.93+h*.32));
        velocity=vec3(dir.x*1.46,1.86+2.83*r,dir.y*1.32);
        vec3 dx,dz;
        p=thrown(sea(base,dx,dz)+crest.xyz,age,velocity);
        fade=sm(.05,.52,crest.w)*sm(.0,.15,age)*sm(.89,.35,age)*(landing?sm(23.5,23.,t):sm(19.,18.51,t));
        size*=1.24;
        tint=vec3(.62,.81,.84)*(.63+seed.y);
    } else {
        bool landing=t>19.;
        bool fin=landing&&r<.09;
        bool nose=landing&&r>=.09&&r<.24;
        bool contact=fin||nose;
        float birth=landing?20.36+1.1*h:12.068+1.42*h;
        if(contact) birth=(fin?19.66:20.19)+.39*h;
        float age=landing?t-birth:slow-birth;
        if(age<0.||age>3.4) return;
        float energy=contact?(fin?.53:.72):(landing?1.27:1.);
        float shape=.84+.16*sin(8.*a+2.7*h)+.09*cos(21.*a+u);
        float speed=(4.9+7.1*u)*shape*energy;
        vec2 impact=contact?(fin?vec2(3.54,-.3):vec2(9.58,-.29)):vec2(landing?4.82:-2.57,0.);
        vec2 spread=dir*(contact?vec2(.96):vec2(1.51,.87))*energy;
        vec2 horizontal=spread*(.57+3.91*seed.z)+vec2(.54,0.);
        vec2 base=impact+spread*(1.04+h);
        velocity=vec3(horizontal.x,speed,horizontal.y);
        p=thrown(vec3(base.x,landing?.46:.16,base.y),age,velocity);
        if(p.y<-.2)return;
        size*=.75+1.29*sq(seed.y);
        tint=mix(vec3(.18,.31,.39),vec3(1.48,1.59,1.68),seed.y)+flash*.31;
        fade=sm(-.16,.86,p.y)*sm(3.27,1.06,age)*sm(0.,.043,age)*(landing?sm(23.5,22.86,t):sm(19.,17.5,t));
    }
    if(fade<.003)return;
    bool spindrift=t<11.55;
    if(t>7.&&t<23.5&&!runoff&&fract(group*4.13)<.118) {
        vapor=1.+r*81.;
        size=.21+seed.x*.827;
        fade*=.124;
        tint=mix(tint,vec3(.32,.54,.63),.71);
        if(spindrift) {
            size*=1.36;
            fade*=1.21-.74*sm(10.21,10.86,t);
            tint+=vec3(.45,.31,.2)*sunlight(p);
        }
    }
    vec4 clip=vp*vec4(p,1.);
    if(clip.w<.27) return;
    gl_Position=clip;
    float width=focal*size/clip.w;
    float opacity=sat(width*width);
    if(vapor==0. && (t>7. || u>.18)) {
        vec4 v=vp*vec4(velocity,0.);
        vec2 smear=v.xy-clip.xy*(v.w/clip.w);
        mat3 view=mat3(transpose(vp));
        stretch=smear/vec2(length(view[0]),-length(view[1]))*.009/size;
        width*=1.+min(2.,length(stretch));
        fade*=.5+.56*seed.z;
    }
    gl_PointSize=clamp(width,1.,80.);
    light=vec4(tint,fade*sm(.27,1.29,clip.w)*opacity);
}
