uniform mat4 invVP;
in vec2 uv;
out vec4 frag;

void main(){
    vec3 ray=normalize((invVP*vec4(uv*2.-1.,1.,1.)).xyz);
    if(shot==3 && mirrorPass==0){
        frag=vec4(seaFog(vec3(0.),ray,200.),1.);
        return;
    }

    float h=max(0.,ray.y);
    float angle=length(ray-lightDir);
    float edge=max(.00005,.5*fwidth(angle));
    vec2 wind=vec2(ray.x+.28*ray.y,1.94*ray.y-.128*ray.x)-t*vec2(.00035,.00004);
    vec2 vapor=texture(noiseField,wind*.36).ba-.5;
    float veil=texture(noiseField,wind*1.05+.025*vapor).b-.5;
    float haze=sm(.024,.129,h)*sm(.028,.176,angle);
    vec3 sky=skyLight(ray,mirrorPass==0?0.:1.);
    sky*=mix(1.,clamp(.77-.42*vapor.x-.26*veil,.50,1.11),haze);
    sky*=.54+.39*sm(.07,.93,lum(sky));
    float falloff=1./(1.+sq(angle/.038));
    sky+=vec3(1.,.59,.245)*(1.26*falloff+.048*exp(-7.7*angle));
    // Reflections and transmission add their own image of the solar disc.
    if(mirrorPass==0)sky+=warm*(2.41*exp(-sq(angle/.014))+2.23*sm(.004625+edge+.00144,.004625-edge-.00144,angle));
#ifdef PACKED
    sky/=1.+max(vec3(0.),sky-vec3(.3,.36,.57))*vec3(.32,.26,.71);
#endif
    frag=vec4(sky,1.);
}
