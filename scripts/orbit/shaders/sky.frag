uniform sampler2D clouds;
uniform mat4 invVP;
in vec2 uv;
out vec4 frag;

float marineCloud(vec2 p,float bias){
    return texture(clouds,p,bias).r*sm(.46,.34,abs(fract(p.y)-.5));
}

void main(){
    vec3 ray=normalize((invVP*vec4(uv*2.-1.,1.,1.)).xyz);
    if(shot==3 && mirrorPass==0){
        frag=vec4(seaFog(vec3(0.),ray,200.),1.);
        return;
    }

    float h=max(0.,ray.y);
    float angle=length(ray-lightDir);
    float edge=max(.00005,.5*fwidth(angle));
    vec3 sky=skyLight(ray,mirrorPass==0?0.:1.);
    vec2 layer=(ray.xz/(.215+h)-vec2(.38,.925)*(.005*t))*vec2(.146,.208)+vec2(.519,1.386);
    vec2 curl=texture(noiseField,layer*.64).ba-.5;
    layer+=.011*curl;
    float cloud=marineCloud(layer,0.);
    float shade=marineCloud(layer+lightDir.xz*vec2(.002,.005),1.4);
    float scud=marineCloud(layer*2.47+vec2(.12,.46),0.);
    float vapor=.54*cloud+.27*shade+.31*scud+.21*curl.y;
    float cover=sm(.1,.81,vapor)*sm(.0,.055,h)*sm(.008,.087,angle);
    vec3 bank=mix(vec3(.145,.202,.257),vec3(.038,.072,.121),shade);
    bank+=warm*(.211+.77*max(0.,cloud-shade))*exp(-6.1*angle);
    sky=mix(sky,bank,.62*cover);

#ifdef PACKED
    sky/=1.+.27*sq(lum(sky));
#endif
    // The water's specular lobe already includes the 0.53 degree solar disc.
    if(mirrorPass==0)sky+=warm*16.*sm(.004625+edge,.004625-edge,angle);
    frag=vec4(sky,1.);
}
