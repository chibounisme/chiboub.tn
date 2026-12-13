uniform float t,swellTime,sprayTime,flash;
uniform vec3 eye,lightDir;
uniform mat4 vp;
uniform mat4 lightVP,animalVP;
uniform highp sampler2DShadow shadowDepth,animalDepth;
uniform sampler2D noiseField,panorama,causticMap;
uniform int mirrorPass;
uniform highp sampler3D probes;
uniform vec2 probeGrid,clipRange,wavePeriods;
const float PI=3.141592653589793;
const vec3 warm=vec3(1.0,.615,.28);
const vec3 lightBlue=vec3(.27,.51,.64);
float sat(float v){return clamp(v,0.,1.);}
float sq(float x){return x*x;}
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
float sm(float a,float b,float x){float k=sat((x-a)/(b-a));return k*k*(3.-2.*k);}

float noise(vec2 x){return textureLod(noiseField,x/256.,0.).r;}
float noize(vec2 x){return textureLod(noiseField,x/256.,0.).g;}
float fbm(vec2 s){return textureLod(noiseField,s/63.,0.).b;}
float fBm(vec2 p){return .6*fbm(p)+.4*fbm(p*2.03+41.);}
float sunlight(vec3 p){
    vec3 q=(lightVP*vec4(p,1.)).xyz*.5+.5;
    float edge=sm(.50,.46,max(abs(q.x-.5),abs(q.y-.5)));
    q.z-=.00037;
    return mix(1.,texture(shadowDepth,q),edge);
}
float whaleLight(vec3 p){
    vec3 q=(animalVP*vec4(p,1.)).xyz*.5+.5;
    if(any(lessThan(q,vec3(0.)))||any(greaterThan(q,vec3(1.))))return 1.;
    return texture(animalDepth,q-vec3(0.,0.,.00079));
}
float softSun(vec3 p){
    vec3 q=(lightVP*vec4(p,1.)).xyz*.5+.5;
    float edge=sm(.50,.46,max(abs(q.x-.5),abs(q.y-.5)));
    q.z-=.00037;
    vec2 r=vec2(.92,.39)/vec2(textureSize(shadowDepth,0));
    vec2 s=vec2(-r.y,r.x);
    float filterSum=texture(shadowDepth,q+vec3(r,0.))+texture(shadowDepth,q-vec3(r,0.))+
                    texture(shadowDepth,q+vec3(s,0.))+texture(shadowDepth,q-vec3(s,0.));
    return mix(1.,filterSum*.25,edge);
}
vec4 irradiance(vec3 p,vec3 n){
    vec3 size=vec3(textureSize(probes,0))/vec3(1.,6.,1.);
    vec3 cell=(p-vec3(0.,0.,probeGrid.y))/probeGrid.x+size*vec3(.5,0.,.5);
    vec3 uvw=clamp(cell,vec3(.5),size-.5)/size;
    vec3 row=(uvw.y+vec3(0.,2.,4.)+step(n,vec3(0.)))/6.;
    vec4 x=textureLod(probes,vec3(uvw.x,row.x,uvw.z),0.);
    vec4 y=textureLod(probes,vec3(uvw.x,row.y,uvw.z),0.);
    vec4 z=textureLod(probes,vec3(uvw.x,row.z,uvw.z),0.);
    return x*x*sq(n.x)+y*y*sq(n.y)+z*z*sq(n.z);
}
float viewDepth(float z){return clipRange.x/(1.-z+z*clipRange.y);}
float depthKey(float z){return log2(1.+viewDepth(z))/13.;}
float guideLight(){return sq(sm(1.02,1.63,t))*sm(5.52,5.17,t);}
float ggx(float nv, float nl, float nh, float rough) {
    float a2 = sq(sq(rough));
    float nd = nh*nh*(a2-1.)+1.;
    float g = nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2);
    return a2/max(.00000015,2.*PI*nd*nd*g);
}

vec3 skyLight(vec3 d,float lod){
    float h=asin(clamp(d.y,0.,1.));
    vec2 uv=vec2(atan(d.x,-d.z)/(2.*PI)+.565,.50-h*.211);
    vec3 c=textureLod(panorama,uv+vec2(.00031,-.00016)*t*sm(.1,.42,h),lod).rgb;
    float back=pow(sat(dot(lightDir,d)),14.);
    return c*c*c*c*12.*(vec3(.31,.41,.49)+back*vec3(.79,.41,.148));
}
vec3 horizonLight(float mu){
    float storm=sm(4.,8.,t)*sm(21.,13.,t);
    vec3 dusk=vec3(.157,.205,.252)+vec3(1.,.45,.145)*(.135*pow(mu,8.)+.81*pow(mu,32.));
    return dusk*(1.-.31*storm)+lightBlue*flash*.17;
}
vec3 air(vec3 c,vec3 pos,vec3 rd,float distanceToEye){
    float dawn=sm(2.79,.36,t);
    float insc=1.-exp(-distanceToEye*(.0018+(.0031+.007*dawn)*exp(-.098*max(0.,pos.y))));
    float sun=sat(dot(lightDir,rd));
    vec3 airColor=mix(vec3(.042,.09,.144),vec3(.106,.135,.158),pow(sun,7.));
    airColor+=vec3(.187,.081,.025)*pow(sun,48.);
    return mix(c,airColor+flash*lightBlue*.32,insc);
}
vec3 bellCenter(vec4 body,vec4 drift,out float phase,out float pulse,out vec3 axis){
    float time=t-28.25;
    float radius=body.w;
    phase=time*(3.56-.86*radius)+6.3*drift.w;
    pulse=.5+.5*cos(phase+.33*sin(phase));
    axis=normalize(vec3(.36*drift.x+.172*sin(phase*.31),.85,.51*drift.z+.117*cos(phase*.57)));
    return body.xyz+drift.xyz*time+axis*radius*.19*sin(phase-.75);
}
const float ior=1.333;
vec3 waterSun(){return -refract(-lightDir,vec3(0.,1.,0.),1./ior);}
vec2 surfaceLight(vec3 p){
    vec3 beam=waterSun();
    return p.xz-p.y*beam.xz/beam.y;
}
float caustic(vec3 p){
    vec2 plane=surfaceLight(p);
    float focus=textureLod(causticMap,plane/wavePeriods.x+.5,.65-.107*min(0.,p.y)).r;
    return focus*exp(.084*min(0.,p.y));
}
vec3 seaFog(vec3 c,vec3 ray,float d){
    float g=pow(sat(dot(ray,waterSun())),8.);
    vec3 fog=mix(vec3(.0007,.004,.013),vec3(.003,.047,.089),sat(.46+.54*ray.y))+g*vec3(.029,.094,.119);
    return mix(fog,c,exp(-vec3(.23,.072,.056)*d));
}
float action(){
    return sm(7.,10.,t)*(1.-sm(18.75,20.54,t));
}
float breach(){return sm(12.05,13.38,t)*sm(15.7,13.65,t);}
