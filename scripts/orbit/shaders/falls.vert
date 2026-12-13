in vec3 origin,pool,position;
#ifdef DROPS
in vec3 seed;
#else
in vec2 uv;
out vec3 q;
out float sunlightFraction,level;
flat out vec3 source,impact;
#endif

void main(){
#ifdef DROPS
    float visible=sm(156.,106.,length(origin.xz-eye.xz));
    if(visible<=0.){
        gl_Position=vec4(2.,2.,2.,1.);
        gl_PointSize=1.;
        return;
    }
    float flight=sqrt(origin.y/4.905);
    float a=2.*PI*position.x+origin.x;
    vec2 dir=vec2(cos(a),sin(a));
    float r=seed.x;
    float start=position.y+.14*origin.z;
    float fade,size;
    vec3 p,velocity;
    float mist=0.;
    if(position.z<.42){
        float h=fract(start+swellTime/flight);
        float spread=jetRadius(pool.y,h)*(.49+seed.y);
        vec2 at=centerline(origin,pool,h)+dir*spread;
        float gust=.91*seed.z-.28;
        at+=wind*h*h*gust;
        p=vec3(at.x,origin.y*(1.-h*h),at.y);
        size=.005+.019*sq(r);
        fade=sm(.18,.61,h)*sm(1.,.93,h);
        vec2 drift=(pool.xz-origin.xz+wind*(2.*h*(1.+gust)-1.))/flight;
        velocity=vec3(drift.x,-9.81*h*flight,drift.y);
    }else{
        float life=.41+.57*seed.z;
        float phase=fract(start+swellTime/life);
        float age=phase*life;
        vec2 current=(pool.xz-origin.xz+wind)/flight;
        vec2 base=pool.xz+dir*(jetRadius(pool.y,1.)*.63*sqrt(seed.y));
        vec2 eddy=textureLod(noiseField,base*.031+.049*(swellTime-age),.8).ba-.5;
        vec2 drift=dir*(.74+2.47*r+eddy.x*3.11)+current*.42;
        vec3 dx,dz;
        p=sea(base,dx,dz);
        p.xz+=drift*age;
        float height=.17+age*(4.905*(life-age)+2.63*eddy.y);
        fade=sm(0.,.063,phase)*sm(1.,.54,phase);
        size=.007+.021*sq(r);
        velocity=vec3(drift.x,4.905*life-9.81*age+2.63*eddy.y,drift.y);
        if(position.z>.79){
            mist=1.+r*83.;
            p.xz+=wind*age*age*(1.16+seed.y);
            height=mix(height,.19+.52*age,seed.y)+.39*age*seed.z;
            size=.31+1.28*age+.49*r;
            fade*=.012*sm(3.61,.69,length(p.xz-pool.xz));
        }
        p.y+=height;
    }
    spray(p,velocity*sprayShutter.x,size,fade*visible,mist);
    if(mist>0.)light.rgb*=vec3(.47,.65,.82);
#else
    source=origin;
    impact=pool;
    float h=uv.y*1.049;
    float a=uv.x*2.*PI;
    vec2 center=centerline(origin,pool,h);
    vec2 at=center+jetRadius(pool.y,h)*vec2(cos(a),sin(a));
    q=vec3(at.x,origin.y*(1.-h*h),at.y);
    vec3 dx,dz;
    level=h>.78?sea(at,dx,dz).y:0.;
    vec3 samplePoint=vec3(mix(center,at,.34),q.y).xzy;
    vec3 radius=vec3(.31,.41+1.12*h,.15);
    sunlightFraction=.4*sunlight(samplePoint);
    sunlightFraction+=.21*(sunlight(samplePoint+.5*radius)+sunlight(samplePoint-.5*radius));
    sunlightFraction+=.09*(sunlight(samplePoint+radius)+sunlight(samplePoint-radius));
    gl_Position=vp*vec4(q,1.);
#endif
}
