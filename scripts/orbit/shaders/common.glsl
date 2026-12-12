uniform float t,slow,flash;
uniform vec3 eye,lightDir;
uniform mat4 vp;
uniform sampler2D noiseField;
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
vec3 air(vec3 c,vec3 pos,vec3 rd,float distanceToEye){
    float insc=1.-exp(-distanceToEye*.00255-max(0.,.00375*distanceToEye)*exp(-.13*max(0.,pos.y)));
    float sun=sat(dot(lightDir,rd));
    vec3 airColor=mix(vec3(.034,.088,.191),vec3(.148,.096,.172),pow(sun,7.));
    airColor+=vec3(.31,.124,.048)*pow(sun,48.);
    return mix(c,airColor+flash*lightBlue*.57,insc);
}
vec3 seaFog(vec3 c,vec3 ray,float d){
    float g=pow(sat(dot(ray,normalize(vec3(.24,.72,-.55)))),4.);
    vec3 fog=mix(vec3(.0018,.014,.031),vec3(.008,.135,.173),sat(.52+.5*ray.y))+g*vec3(.036,.17,.2);
    return mix(fog,c,exp(-vec3(.23,.072,.056)*d));
}
float action(){
    return sm(7.,10.,t)*(1.-sm(18.75,20.54,t));
}
float breach(){return sm(12.05,13.38,t)*sm(15.7,13.65,t);}
