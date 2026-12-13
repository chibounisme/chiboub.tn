uniform sampler2D sceneMap,priorExposure;
uniform float frameTime;
out vec4 frag;

void main(){
    vec2 sum=vec2(0.);
    for(int y=0;y<16;y++){
        for(int x=0;x<24;x++){
            vec2 p=(vec2(x,y)+.5)/vec2(24.,16.);
            float light=lum(textureLod(sceneMap,p,4.).rgb);
            float weight=1.5-dot(p-.5,p-.5)*2.1;
            sum+=vec2(log2(clamp(light,.015,1.)),1.)*weight;
        }
    }
    float target=clamp((-3.48-sum.x/sum.y)*.29,-.55,.46);
    float stops=target;
    if(frameTime>=0.){
        float last=textureLod(priorExposure,vec2(.5),0.).r*2.-1.;
        float rate=target<last?1.75:.88;
        stops=mix(target,last,exp(-rate*frameTime));
    }
    frag=vec4(.5+.5*stops,0.,0.,1.);
}
