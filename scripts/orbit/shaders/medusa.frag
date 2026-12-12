in vec3 param,pos;
in float phase;
out vec4 frag;
void main(){
    float d=length(pos-eye);
    vec3 ray=normalize(pos-eye);
    float a=param.x*2.*PI;
    float v=param.y;
    float bloom=.41+.59*sm(-1.,1.,sin(phase-3.*v));
    vec3 pearl=vec3(2.21,.53,.085);
    vec3 moon=vec3(.125,.49,1.67);
    float alpha;
    vec3 hue;
    if(param.z<.5){
        vec3 n=normalize(cross(dFdx(pos),dFdy(pos)));
        float f=1.-abs(dot(n,ray));
        float fres=pow(sat(f),2.12);
        float ripples=fbm(vec2(a*5.,v*2.1+phase*.05));
        float vein=exp(-sq(6.*sin(a*8.+.471*v+.22*ripples)));
        float net=exp(-sq(4.*sin(a*22.+v*2.+.46*sin(a*8.))));
        float lip=exp(-sq((v-.976)*47.));
        float pupil=v;
        float petals=exp(-sq((pupil-.14-.17*abs(sin(2.*a+.21)))*26.));
        float filigree=.28*net+.71*vein+.92*lip;
        float organ=sm(.41,.1,v);
        vec3 ivory=vec3(1.,.86,.72);
        hue=mix(moon,pearl,.87*bloom*sm(.66,.18,v));
        hue*=.18+.78*ripples;
        hue+=pearl*(2.81*petals+1.19*organ+1.02*filigree);
        hue+=ivory*(2.26*fres+1.28*lip)*(.41+.59*bloom);
        alpha=sat(.09+.11*ripples+.5*fres+.29*filigree+.39*organ+.23*petals);
    }else{
        bool arms=param.z>24.;
        float center=abs(2.*param.x-1.);
        float iridescence=sm(.4,.93,sin(22.*v+phase+param.z*2.36));
        float node=sm(.89,.995,cos(71.*v+phase+param.z));
        hue=mix(moon,pearl,.26+.74*iridescence)*(.54+.72*bloom+1.27*node);
        alpha=(1.-.41*center)*sm(1.,.38,v)*(arms?.38:.78);
    }
    alpha*=sm(23.86,24.92,t)*sm(.46,2.,d)*sm(-.16,-.76,pos.y)*exp(-.032*d);
    frag=vec4(hue*exp(-.051*d),alpha);
}
