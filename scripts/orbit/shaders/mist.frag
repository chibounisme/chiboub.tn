uniform highp sampler2D sceneDepth;
uniform mat4 invVP,reproject;
uniform sampler2D history;
uniform float historyWeight,focal;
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
    vec3 normal=normalize(cross(abs(left.z)<abs(right.z)?left:right,abs(up.z)<abs(down.z)?up:down));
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
    ivec2 center=ivec2(uv*viewSize);
    float z=texelFetch(sceneDepth,center,0).r;
    vec4 v=invVP*vec4(uv*2.-1.,2.*z-1.,1.);
    vec3 dir=normalize(v.xyz);
    float range=length(v.xyz)/max(.0001,v.w);
    float below=submersion;
    float span=min(range,mix(164.,21.,below));
    float stride=span/float(STEPS);
    // Rotate four evenly spaced offsets per 2x2 block to break up diagonal bands.
    vec2 quad=gl_FragCoord.xy*.5;
    float phase=noise(floor(quad)+.5)+dot(fract(quad),vec2(.5,1.));
    float jitter=fract(64.37*swellTime+phase);
    vec2 energy=vec2(0.);
    for(int i=0;i<STEPS;i++){
        float u=(float(i)+jitter)/float(STEPS);
        float d=span*smoothstep(0.,1.,u);
        // The smoothstep derivative accounts for shorter steps at both ends of the ray.
        float weight=6.*u*(1.-u);
        vec3 p=eye+d*dir;
        if(below<1.){
            float moisture=fbm(p.xz*.079+vec2(.091,-.023)*t);
            float fog=(.16+exp(-.117*max(0.,p.y)))*(.31+1.16*moisture);
            float visibility=sunlight(p);
            if(t>12. && t<21.5)visibility*=whaleLight(p);
            energy.x+=weight*visibility*fog*sm(-.47,1.13,p.y)*exp(-.009*d);
        }
        if(below>0.){
            vec2 source=surfaceLight(p);
            float focused=textureLod(causticMap,source/wavePeriods.x+.5,1.8).r;
            float cloud=fbm(source*.23+vec2(.07,-.16)*swellTime);
            float light=(.06+3.63*focused)*sm(.38,.71,cloud)*whaleLight(p);
            energy.y+=weight*light*exp(-.098*d+.074*min(0.,p.y));
        }
    }
    float sun=pow(sat(dot(dir,lightDir)),14.);
    float air=energy.x*stride*(.00044+.0053*sun);
    float sea=.113*energy.y*stride*(.071+.762*pow(sat(dot(dir,waterSun())),5.));
    // Reuse the depth-aware history for both scattering terms and contact shade.
    vec3 light=vec3(air*(1.-below),sea*below,obscurance(center,viewDepth(z),jitter));
    if(historyWeight>0.){
        vec4 prev=reproject*vec4(uv*2.-1.,2.*z-1.,1.);
        vec3 q=prev.xyz/prev.w*.5+.5;
        if(prev.w>0. && min(min(q.x,q.y),q.z)>0. && max(max(q.x,q.y),q.z)<=1.){
            vec4 past=textureLod(history,q.xy,0.);
            float match=sm(.016,.003,abs(depthKey(q.z)-past.a));
            match*=sm(.002,.23,abs(below-.5))*historyWeight;
            light.xy=mix(light.xy,past.xy,match*sm(.13,.023,length(light.xy-past.xy)));
            light.z=mix(light.z,clamp(past.z,light.z-.12,light.z+.12),match);
        }
    }
    frag=vec4(light,depthKey(z));
}
