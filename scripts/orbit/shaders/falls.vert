in vec3 origin,pool,position;
#ifdef DROPS
in vec3 seed;
uniform float focal;
out vec4 light;
out float vapor;
out vec2 stretch;
#else
out vec3 q,coord;
#endif

vec3 cascade(float h,float parcel,float across){
    vec2 path=pool.xz-origin.xz-vec2(1.06,.32);
    vec2 side=normalize(vec2(-path.y,path.x));
    vec2 eddy=textureLod(noiseField,vec2(across*.008+origin.x,parcel*.039),1.).ba-.5;
    vec2 gust=textureLod(noiseField,vec2(origin.z,parcel*.013),1.).ba-.5;
    float spread=pool.y*(.61+.94*exp(-h*5.)+2.96*h*h);
    vec2 drift=h*h*(vec2(1.06,.32)+4.61*gust+1.94*eddy);
    vec2 offset=side*spread*(across+1.26*eddy.y)+eddy*pool.y*(.22+h);
    offset+=normalize(path)*spread*(.43*sin(4.3*across+gust.x*2.4)+.64*eddy.x);
    vec2 at=origin.xz+path*h+drift+offset;
    return vec3(at.x,origin.y*(1.-h*h),at.y);
}

void main(){
    float flight=sqrt(origin.y/4.905);
#ifdef DROPS
    float angle=position.x*(2.*PI);
    vec2 dir=vec2(cos(angle),sin(angle));
    float r=seed.x;
    float fade;
    float size;
    vec3 p;
    vapor=0.;
    stretch=vec2(0.);
    if(position.z<.48){
        float h=fract(position.y+swellTime/flight);
        float across=dir.x*sqrt(seed.y);
        p=cascade(h,h*flight-swellTime,across);
        p.xz+=dir*h*h*seed.z*pool.y*3.4;
        size=.015+.051*r;
        fade=sm(.24,.67,h)*sm(1.,.91,h);
        stretch=vec2(.29*dir.x,1.6*h);
    }else{
        float age=fract(position.y+swellTime*(.44+.88*seed.z));
        float speed=1.81+4.8*r;
        float radius=pool.y*2.1*sqrt(seed.y)+age*(1.+2.*seed.x);
        vec2 rest=pool.xz+dir*radius;
        vec3 dx,dz;
        p=sea(rest,dx,dz);
        p.y+=.21+age*(speed-4.905*age);
        fade=sm(0.,.11,age)*sm(1.,.48,age);
        size=.027+.059*r;
        if(position.z>.74){
            vapor=1.+r*83.;
            p.x+=age*1.61;
            size=.49+1.74*age+.61*r;
            fade*=.018;
        }
    }
    float d=length(p-eye);
    vec4 clip=vp*vec4(p,1.);
    float width=focal*size/max(1.,clip.w);
    gl_Position=clip;
    gl_PointSize=max(1.,width);
    vec3 tint=irradiance(p,vec3(0,1,0)).rgb+vec3(.064,.079,.11)+warm*(.11+.27*sunlight(p));
    light=vec4(air(tint,p,(p-eye)/d,d),fade*sat(width*width)*sm(23.8,23.51,t)*sm(1.,6.,d));
#else
    float h=position.y*1.032;
    float parcel=h*flight-swellTime;
    q=cascade(h,parcel,position.x);
    coord=vec3(position.x,parcel+origin.z,h);
    gl_Position=vp*vec4(q,1.);
#endif
}
