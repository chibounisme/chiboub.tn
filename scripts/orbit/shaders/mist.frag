uniform highp sampler2D sceneDepth;
uniform sampler2D chopMap;
uniform highp sampler3D grain;
uniform mat4 invVP;
uniform float focal;
uniform vec2 viewSize;
in vec2 uv;
in float submersion;
out vec4 frag;
const int STEPS=48;

vec3 separation(ivec2 center,ivec2 offset,vec2 ray,float depth){
    ivec2 pixel=clamp(center+offset,ivec2(0),ivec2(viewSize)-1);
    float other=viewDepth(texelFetch(sceneDepth,pixel,0).r);
    return vec3(vec2(pixel-center)*(other/focal)+ray*(other-depth),depth-other);
}

float obscurance(ivec2 center,float depth,float jitter){
    if(depth>104.)return 0.;
    if(any(equal(center,ivec2(0))) || any(equal(center,ivec2(viewSize)-1)))return 0.;
    vec2 ray=(vec2(center)+.5-.5*viewSize)/focal;
    vec3 right=separation(center,ivec2(1,0),ray,depth);
    vec3 left=-separation(center,ivec2(-1,0),ray,depth);
    vec3 up=separation(center,ivec2(0,1),ray,depth);
    vec3 down=-separation(center,ivec2(0,-1),ray,depth);
    vec3 normal=cross(abs(left.z)<abs(right.z)?left:right,abs(up.z)<abs(down.z)?up:down);
    normal*=inversesqrt(max(1.e-20,dot(normal,normal)));
    float radius=min(1.55,.083*depth);
    float span=radius*focal/depth;
    float angle=jitter*2.*PI;
    vec2 direction=vec2(cos(angle),sin(angle));
    float sum=0.;
    for(int i=0;i<16;i++){
        float f=(float(i)+jitter)/16.;
        vec3 delta=separation(center,ivec2(round(direction*(1.5+span*f*f))),ray,depth);
        float r2=dot(delta,delta);
        float cosine=dot(delta,normal)*inversesqrt(max(1.e-12,r2));
        sum+=max(0.,cosine-.069)*sq(sat(1.-r2/sq(radius)));
        direction=mat2(-.73737,.67549,-.67549,-.73737)*direction;
    }
    return min(.59,.16*sum)*sm(104.,46.,depth);
}

void main(){
    ivec2 center=min(ivec2(uv*viewSize),ivec2(viewSize)-1);
    float z=texelFetch(sceneDepth,center,0).r;
    vec4 v=invVP*vec4(uv*2.-1.,2.*z-1.,1.);
    vec3 dir=normalize(v.xyz);
    float range=length(v.xyz)/max(.0001,v.w);
    // Keep four stratified offsets stable across frames, including during disocclusion.
    vec2 quad=gl_FragCoord.xy*.5;
    float jitter=fract(noise(floor(quad)+.5)+dot(fract(quad),vec2(.5,1.)));
    bool below=submersion>.5;
    float extinction=below?.085:.009;
    float span=min(range,below?48.:164.);
    float mass=1.-exp(-extinction*span);
    float energy=0.;
    for(int i=0;i<STEPS;i++){
        float u=(float(i)+jitter)/float(STEPS);
        // Equal optical weights put more samples near the lens.
        float d=-log(1.-mass*u)/extinction;
        vec3 p=eye+d*dir;
        float visible=whaleLight(p);
        if(below){
            vec2 source=surfaceLight(p);
            vec2 slope=(textureLod(chopMap,source/wavePeriods.x,1.6).rg-.5)*.5;
            vec3 n=normalize(vec3(slope.x,1.,slope.y));
            vec3 ray=-refract(-lightDir,n,1./ior);
            vec3 sun=waterSun();
            // Project back to the caustic plane and widen the footprint away from focus.
            float offset=.5*eye.y-p.y;
            vec2 at=source-surfaceLight(eye)+offset*(ray.xz/ray.y-sun.xz/sun.y);
            float focus=textureLod(causticMap,at/wavePeriods.x+.5,log2(1.5+abs(offset))).r;
            focus*=exp(.084*min(0.,p.y));
            vec3 drift=p-vec3(.053,.003,.026)*t;
            float density=textureLod(grain,drift*vec3(.01,.008,.005),0.).a;
            float phase=1.+sq(.72)-1.44*dot(dir,ray);
            energy+=visible*focus*(.18+1.68*sm(.3,.7,density))*(.004+.0023/(phase*sqrt(phase)));
        }else{
            float moisture=fbm((p.xz-vec2(.38,.925)*t)*.079);
            float fog=(.16+exp(-.117*max(0.,p.y)))*(.31+1.16*moisture);
            energy+=visible*sunlight(p)*fog*sm(-.47,1.13,p.y);
        }
    }
    energy*=mass/(extinction*float(STEPS));
    float air=below?0.:energy*(.00017+.0023*pow(sat(dot(dir,lightDir)),14.));
    float sea=below?energy:0.;
    frag=vec4(air,sea,obscurance(center,viewDepth(z),jitter),depthKey(z));
}
