uniform float t,slow,flash;
uniform vec3 eye,lightDir;
uniform mat4 vp;
uniform mat4 lightVP;
uniform highp sampler2DShadow shadowDepth;
uniform sampler2D noiseField, panorama;
uniform int mirrorPass;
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
vec3 skyLight(vec3 d,float lod){
    float h=asin(clamp(d.y,0.,1.));
    vec2 uv=vec2(atan(d.x,-d.z)/(2.*PI)+.565,.50-h*.211);
    vec3 c=textureLod(panorama,uv+vec2(.00031,-.00016)*t*sm(.1,.42,h),lod).rgb;
    float back=pow(sat(dot(lightDir,d)),14.);
    return c*c*c*(vec3(.87,1.73,2.71)+back*vec3(5.8,2.4,.6));
}
vec3 horizonLight(float mu){
    float storm=sm(4.,8.,t)*sm(21.,13.,t);
    vec3 dusk=vec3(.236,.285,.334)+vec3(1.,.56,.29)*(.19*pow(mu,8.)+1.12*pow(mu,32.));
    return dusk*(1.-.31*storm)+lightBlue*flash*.17;
}
vec3 air(vec3 c,vec3 pos,vec3 rd,float distanceToEye){
    float insc=1.-exp(-distanceToEye*(.0023+.0034*exp(-.098*max(0.,pos.y))));
    float sun=sat(dot(lightDir,rd));
    vec3 airColor=mix(vec3(.064,.121,.184),vec3(.165,.174,.184),pow(sun,7.));
    airColor+=vec3(.22,.125,.069)*pow(sun,48.);
    return mix(c,airColor+flash*lightBlue*.57,insc);
}
vec3 seaFog(vec3 c,vec3 ray,float d){
    float g=pow(sat(dot(ray,normalize(vec3(.19,1.,-.7)))),8.);
    vec3 fog=mix(vec3(.0007,.005,.017),vec3(.003,.071,.123),sat(.46+.54*ray.y))+g*vec3(.028,.099,.142);
    return mix(fog,c,exp(-vec3(.23,.072,.056)*d));
}
float action(){
    return sm(7.,10.,t)*(1.-sm(18.75,20.54,t));
}
float breach(){return sm(12.05,13.38,t)*sm(15.7,13.65,t);}
