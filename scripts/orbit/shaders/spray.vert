in vec3 position,seed;
uniform float focal;
out vec4 light;
out float vapor;
out vec2 stretch;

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
    float size=.009+.022*r*r;
    vec3 tint=vec3(.62,.86,1.);
    if (t>=23.5) {
        if(u>.23) return;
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
        float z=12.+42.*h;
        float phase=swellTime-15.291-.033*(z-36.);
        float impact=sm(.16,.36,phase)*sm(.89,.42,phase);
        bool splash=seed.y<.29;
        vec2 base=vec2(ridgeX(z)+.52+(r-.5)*1.81,z);
        vec4 crest=breaker(base);
        if(splash)base.x-=7.38;
        if(splash?impact<.001:crest.w<.008)return;
        float age=fract(u+swellTime*(.81+.61*seed.z));
        vec3 dx,dz;
        if(splash){
            velocity=vec3(-3.1+3.8*dir.x,2.77+5.1*r,dir.y*3.31);
            p=thrown(sea(base,dx,dz),age,velocity);
            fade=impact;
        }else{
            velocity=vec3(-1.7-3.58*seed.z+dir.x,-.71+5.91*r,dir.y*1.76);
            p=thrown(sea(base,dx,dz)+crest.xyz,age,velocity);
            fade=sm(.01,.39,crest.w);
        }
        fade*=sm(0.,.13,age)*sm(1.,.46,age)*sm(11.55,11.16,t);
        float scatter=pow(sat(dot(normalize(p-eye),lightDir)),6.);
        tint=mix(vec3(.19,.36,.44),vec3(1.18,1.39,1.51),seed.y)+flash*.38;
        tint+=warm*scatter*sunlight(p);
        size=.007+.022*sq(fract(seed.y+seed.z));
    } else if (t<7. && u>.58) {
        float travel=mod(eye.z-41.*h,41.);
        vec2 base=vec2((seed.y-.5)*44.,eye.z-travel);
        if(base.y<62. || base.y>278. || rockDistance(vec3(base.x,0.,base.y))>.54)return;
        vec3 dx,dz;
        p=sea(base,dx,dz);
        p.y+=runup(p,dx,dz);
        float wet=sm(.19,.045,rockDistance(p));
        if(wet<=0.)return;
        float age=fract(u+t*(.81+.59*seed.z));
        velocity=vec3(dir.x*1.13,1.6+2.57*r,dir.y*1.02);
        fade=wet*sm(-.51,.79,p.y)*sm(7.,6.31,t)*sm(278.,271.,base.y);
        fade*=sm(1.,8.,travel)*sm(41.,31.,travel)*sm(0.,.086,age)*sm(.84,.27,age);
        p=thrown(p,age,velocity);
        size*=1.42;
        if(group<.27){
            vapor=1.+r*63.;
            size=.26+.52*r;
            fade*=.067;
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
        float age=fract(h+.92*sprayTime);
        velocity=vec3(-.31+.47*dir.y,-1.43-.88*r,dir.x*.82);
        p=thrown(p,age,velocity);
        fade=sm(12.83,14.3,t)*sm(19.6,18.68,t)*sm(.15,1.21,p.y)*sm(0.,.08,age)*sm(.98,.22,age);
        fade*=sm(1.,3.,length(p-eye));
        size=.004+.012*sq(r);
        tint=vec3(1.11,1.33,1.49)*(.46+.93*seed.z);
    } else if(group>.71) {
        bool landing=t>18.6;
        float age=landing?impactTime():sprayTime-12.16;
        if(age<0. || age>4.) return;
        float radius=landing?.74+3.65*max(0.,t-20.23):1.31+2.35*age;
        vec2 origin=landing?vec2(4.41+6.*(2.*h-1.),.83-h):vec2(-2.93,.17);
        vec2 base=origin+dir*vec2(landing?1.:1.32,1.)*(radius+2.3*(u-.5));
        vec4 crest=punch(base);
        if(crest.w<.04) return;
        float life=fract(seed.z+age*(.98+h*.32));
        velocity=vec3(dir.x*2.12,1.56+2.84*r,dir.y*2.01);
        vec3 dx,dz;
        p=thrown(sea(base,dx,dz)+crest.xyz,life,velocity);
        fade=sm(.04,.47,crest.w)*sm(.0,.15,life)*sm(.87,.37,life)*(landing?sm(4.,2.9,age):sm(18.6,17.,t));
        size*=1.68;
        tint=vec3(.62,.81,.91)*(.59+seed.y);
    } else {
        bool landing=t>18.6;
        float age;
        if(landing && r<.211) {
            bool fin=r<.085;
            bool tail=r>.143;
            age=t-(fin?18.84+.97*h:(tail?20.39:20.066)+.39*h);
            vec2 base=fin?mix(vec2(4.1,-1.9),vec2(5.7,-.2),h):tail?vec2(-1.57+h,2.35):vec2(9.47+h,-.32);
            velocity=vec3(2.61*dir.x+.63,(fin?2.32:4.26)*(u+.47),2.73*dir.y);
            p=thrown(vec3(base.x,.31,base.y),age,velocity);
        } else {
            p=eject(dir,h,.69+1.04*u,age,velocity);
            p.xz+=dir*(seed.z-.34)*(.91+age*2.43);
        }
        if(age<0. || age>3.2 || p.y<-.21) return;
        size*=.89+1.17*sq(seed.y);
        float ray=sunlight(p)*whaleLight(p)*pow(sat(dot(normalize(p-eye),lightDir)),7.);
        tint=(vec3(.26,.43,.56)+ray*vec3(.68,.64,.53))*(.3+1.06*seed.y)+flash*.25;
        fade=sm(-.21,.47,p.y)*sm(3.2,.76,age)*sm(0.,.087,age)*(landing?sm(23.5,22.6,t):sm(18.6,16.5,t));
    }
    if(fade<.003)return;
    bool spindrift=t<11.55;
    if(t>7.&&t<23.5&&!runoff&&fract(group*4.13)<.156) {
        vapor=1.+r*81.;
        size=.107+seed.x*.47;
        fade*=.095;
        tint=mix(tint,vec3(.32,.54,.63),.71);
        if(spindrift) {
            size*=1.38;
            fade*=.76-.23*sm(10.21,10.86,t);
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
    gl_PointSize=max(1.,width);
    light=vec4(tint,fade*sm(.27,1.29,clip.w)*opacity);
}
