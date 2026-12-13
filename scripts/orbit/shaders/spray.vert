in vec3 position,seed;

void main(){
    gl_Position=vec4(2.,2.,2.,1.);
    gl_PointSize=1.;
    float a=position.x*2.*PI;
    vec2 dir=vec2(sin(a),cos(a));
    float h=position.y;
    float u=position.z;
    float r=seed.x;
    float group=fract(seed.z*7.17+u*4.31);
    float size=.0027+.013*sq(sq(r));
    float exposure=t<12.?sprayShutter.x:t>18.6?sprayShutter.z:sprayShutter.y;
    float fade;
    float mist=0.;
    vec3 p,velocity;
    if(t>=23.5){
        if(u>.19)return;
        float age=t-20.23;
        vec2 wake=vec2(4.28,.22)+vec2(6.04,-.68)*(2.*seed.z-1.);
        vec2 offset=dir*sqrt(seed.y);
        if(u<.14){
            vec2 at=wake+offset*vec2(2.7,3.7);
            p=vec3(at.x,-.73-6.3*h*h,at.y);
            fade=.78;
        }else{
            p=vec3(7.+13.*offset.x,-17.*h,-6.+13.*offset.y);
            fade=.26;
            size*=.61;
        }
        velocity=vec3(.12,.18+.09*r,-.17);
        p+=age*velocity+vec3(.14*sin(2.*t+a),0.,-.09*cos(t+3.*a));
        fade*=sm(23.5,24.08,t)*sm(.03,.84,-p.y)*sm(16.,3.,length(p-eye));
        mist=-1.;
    }else if(t>7. && t<11.55){
        float z=11.+42.*h;
        bool splash=seed.y<.33;
        bool wind=seed.y>.72;
        float life=(wind?.25:.14)+.39*seed.z;
        float age=fract(u+swellTime/life)*life;
        float launch=swellTime-age;
        float phase=breakerPhase(z,launch);
        fade=splash?sm(.105,.27,phase)*sm(.81,.41,phase):sm(-.67,-.34,phase)*sm(.41,.12,phase);
        if(fade<=0.)return;
        float x=ridgeX(z,launch);
        vec2 gust=textureLod(noiseField,vec2(z*.013,launch*.084),.61).ba-.5;
        vec3 dx,dz;
        if(splash){
            vec2 base=vec2(x-12.37+.63*dir.x+1.31*gust.x,z);
            velocity=vec3(-5.62+3.88*dir.x,3.51+6.44*r+6.21*gust.x,dir.y*3.26);
            p=thrown(sea(base,dx,dz)+breaker(base,launch).xyz,age,velocity);
        }else{
            vec2 base=vec2(x+(wind?.48+3.74*sm(-.57,-.09,phase)+.81*dir.y:.396+.29*dir.y)+.54*gust.x,z);
            vec4 crest=breaker(base,launch);
            vec3 source=sea(base,dx,dz)+crest.xyz;
            if(wind){
                velocity=vec3(-5.78+2.13*dir.x,2.95+3.06*r+3.82*gust.y+2.73*sm(.0,-.35,phase),dir.y*1.76);
                velocity.x+=age*6.2;
                fade*=sm(10.28,9.63,t);
            }else{
                vec2 next=base-vec2(.1376,0.);
                vec3 movement=(breaker(next,launch+.02).xyz-crest.xyz)*50.;
                velocity=vec3(clamp(movement.x,-12.,1.)-8.11+1.25*dir.x,clamp(movement.y,-6.,.4)-1.38-4.22*r,1.03*dir.y);
                fade*=.4+.6*sm(-.25,.34,crest.w+gust.x);
            }
            p=thrown(source,age,velocity);
        }
        fade*=sm(0.,.024,age)*sm(life,.47*life,age)*sm(11.4,10.23,t)*sm(53.,46.,z);
        fade*=sat(.84+1.85*gust.x+1.38*gust.y);
        size=.006+.021*sq(fract(seed.y+seed.z));
        if(group<(wind?.55:splash?.46:.23)){
            mist=1.+seed.x*81.;
            size=.09+(.23+(splash||wind?1.81:1.01)*age)*r;
            fade*=wind?.13:splash?.177:.17;
        }
    }else if(t<7.){
        float travel=mod(eye.z-41.*h,41.);
        vec2 base=vec2((seed.y-.5)*44.,eye.z-travel);
        if(base.y<62. || base.y>278. || rockDistance(vec3(base.x,0.,base.y))>.54)return;
        vec3 dx,dz;
        p=sea(base,dx,dz);
        p.y+=runup(p,dx,dz);
        float wet=sm(.19,.045,rockDistance(p));
        if(wet<=0.)return;
        float age=fract(u+swellTime);
        velocity=vec3(dir.x*1.13,1.6+2.57*r,dir.y*1.02);
        fade=wet*sm(-.51,.79,p.y)*sm(7.,6.31,t)*sm(278.,271.,base.y);
        fade*=sm(1.,8.,travel)*sm(41.,31.,travel)*sm(0.,.086,age)*sm(.84,.27,age);
        p=thrown(p,age,velocity);
    }else if(t<12.2){
        return;
    } else if(group>.79) {
        bool landing=t>18.6;
        float age=landing?impactTime(t):sprayTime-12.16;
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
        size*=1.29;
    } else {
        bool landing=t>18.6;
        float age;
        if(landing && r<.126) {
            bool fin=r<.052;
            bool tail=r>.091;
            age=t-(fin?18.84+.97*h:(tail?20.39:20.066)+.39*h);
            vec2 base=fin?mix(vec2(4.1,-1.9),vec2(5.7,-.2),h):tail?vec2(-1.57+h,2.35):vec2(9.47+h,-.32);
            velocity=vec3(2.61*dir.x+.63,(fin?2.32:4.26)*(u+.47),2.73*dir.y);
            vec3 dx,dz;
            p=thrown(vec3(base.x,sea(base,dx,dz).y+.12,base.y),age,velocity);
        } else {
            p=eject(dir,h,.82+.46*u,age,velocity);
            if(landing)exposure=impactTime(t)-impactTime(t-sprayShutter.z);
            p.xz+=dir*(seed.z-.5)*(.16+age*1.48);
            p.x+=age*age*(.29+.34*seed.y);
        }
        if(age<0. || age>3.2 || p.y< -1.3) return;
        size=(.004+.018*sq(seed.y))*(1.22-.34*min(age,1.));
        fade=sm(3.2,.76,age)*sm(0.,.087,age)*(landing?sm(23.5,22.6,t):sm(18.6,16.5,t));
    }
    if(fade<.003)return;
    if(t<23.5 && (t<7.||t>11.55) && fract(group*4.13)<.143){
        mist=1.+r*81.;
        size=t>20.?.12+.63*seed.x:.078+.36*seed.x;
        fade*=t>20.?.079:.031;
    }
    spray(p,velocity*exposure,size,fade,mist);
}
