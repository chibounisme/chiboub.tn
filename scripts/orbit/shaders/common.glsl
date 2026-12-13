uniform float t;
uniform int shot;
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
vec3 linearColor(vec3 c){
    return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(vec3(.04045),c));
}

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
float ggx(float nv, float nl, float nh, float rough) {
    float a2 = sq(sq(rough));
    float nd = nh*nh*(a2-1.)+1.;
    float g = nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2);
    return a2/max(.00000015,2.*PI*nd*nd*g);
}

vec3 horizonLight(float mu){
    return vec3(.142,.214,.271)+warm*(.062*pow(mu,9.)+.168*pow(mu,54.));
}
vec3 skyRadiance(vec3 d,float lod){
    // The sky map concentrates texels near the sun and the horizon, as in bake.cpp.
    vec2 axis=normalize(lightDir.xz);
    float f=dot(axis,d.xz);
    float side=dot(vec2(-axis.y,axis.x),d.xz);
    float r=max(.000001,length(d.xz));
    vec2 uv=vec2(.5+atan(5.4*side,max(.0000001,r+f))/PI,1.-2.*atan(2.86*max(0.,d.y)/r)/PI);
    vec3 c=textureLod(panorama,uv,lod).rgb;
    float mu=sat(dot(lightDir,d));
    return c*c*c*c*12.*(vec3(.31,.41,.49)+pow(mu,14.)*vec3(.79,.41,.148));
}
vec3 skyLight(vec3 d,float lod){
    vec3 sky=skyRadiance(d,lod);
    float y=lum(sky);
    sky=mix(sky*vec3(.161,.24,.386),warm*y*.5,sm(1.17,6.,y))/(1.+.175*y);
    return mix(horizonLight(sat(dot(lightDir,d))),sky,sm(0.,.061,d.y));
}
vec3 air(vec3 c,vec3 pos,vec3 rd,float distanceToEye){
    float height=.5*(max(0.,pos.y)+abs(eye.y));
    float density=.00051+.00166*exp(-.082*height);
    float sun=sat(dot(lightDir,rd));
    vec3 haze=vec3(.034,.076,.132)+warm*(.021*pow(sun,8.)+.067*pow(sun,56.));
    vec3 color=mix(haze,c,exp(-distanceToEye*density));
    if(distanceToEye>174.){
        vec2 p=vec2(.95*pos.x+.32*pos.z-t*.91,2.16*pos.y-.076*pos.z);
        vec2 eddy=textureLod(noiseField,p*vec2(.00034,.00068),.3).ba-.5;
        vec2 fold=textureLod(noiseField,p*.00137+.031*eddy,0.).ba-.5;
        float wisp=textureLod(noiseField,p*.00344+.024*fold,0.).b-.5;
        float uneven=.86*eddy.x+.67*fold.x+.31*wisp;
        float altitude=pos.y-20.*eddy.y-8.2*fold.y-1.8*wisp;
        float mist=sm(179.,389.,distanceToEye)*sm(23.,.45,abs(altitude-11.));
        vec3 light=vec3(.162,.209,.277)+warm*pow(sun,16.)*.197;
        color=mix(color,light,mist*(.02+.32*sm(-.03,.27,uneven)));
    }
    return color;
}
const float ior=1.333;
vec3 waterSun(){return -refract(-lightDir,vec3(0.,1.,0.),1./ior);}
vec2 surfaceLight(vec3 p){
    vec3 beam=waterSun();
    return p.xz-p.y*beam.xz/beam.y;
}
float caustic(vec3 p){
    vec2 plane=surfaceLight(p);
    if(shot==3)plane-=surfaceLight(eye);
    float focus=textureLod(causticMap,plane/wavePeriods.x+.5,.65-.107*min(0.,p.y)).r;
    return focus*exp(.084*min(0.,p.y));
}
vec3 seaTransmission(float d){
    return exp(-vec3(.23,.072,.056)*d);
}
vec3 seaFog(vec3 c,vec3 ray,float d){
    vec3 ambient=mix(vec3(.0009,.005,.015),vec3(.007,.072,.12),sm(-.64,1.,ray.y));
    vec3 scatter=ambient*(1.-exp(-vec3(.105,.065,.057)*d));
    return c*seaTransmission(d)+scatter;
}
