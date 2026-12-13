in vec3 position,seed;

void main(){
    gl_Position=vec4(2.,2.,2.,1.);
    gl_PointSize=1.;
    int source=position.z<.17?JAW:position.z<.27?FIN:position.z<.69?FLANK:position.z<.956?LIP:REBOUND;
    if(shot!=2||sprayTime<onset[source])return;
    float age;
    vec3 velocity;
    vec3 p=eject(source,position.x,position.y,age,velocity);
    if(age<0.||age>2.68)return;

    bool fin=source==FIN;
    float lag=max(0.,age-(fin||source==LIP?.003+.026*seed.z:.019+.09*seed.z));
    vec3 spread=(seed-.5)*vec3(3.56,3.28,3.42);
    spread.y+=.41;
    float r=fract(seed.x*13.7+seed.y*31.6);
    float group=fract(seed.z*7.17+position.z*4.31);
    float fade=sm(0.,fin?.033:.063,lag)*sm(2.68,.86,age);
    if(source==JAW)fade*=sm(27.24,26.51,sprayTime);
    if(source==FLANK)fade*=sm(29.8,28.88,sprayTime);
    if(source==REBOUND)fade*=sm(1.14,.46,age);
    float diameter=(.005+.034*sq(r))*(1.23-.43*min(age,1.));
    float mist=0.;
    if(group<.39){
        const float weight[5]=float[5](.084,.43,.73,.44,.21);
        mist=1.+r*81.;
        float breakup=sm(.88,1.52,age)*sm(-.53,2.99,-velocity.y);
        float apex=p.y+sq(min(0.,velocity.y))/19.62;
        breakup=max(breakup,.69*sm(2.67,5.23,apex));
        if(source==FLANK)breakup=max(breakup,sm(1.37,1.92,sprayTime-landing)*sm(.32,.92,age));
        diameter=(.108+(.19+.37*r)*min(.83,lag))*mix(1.,.143+.215*seed.z,breakup);
        spread*=.82+.18*breakup;
        fade*=weight[source]*sm(2.27,1.16,age);
    }
    vec3 wind=vec3(1.06,0.,.32);
    float drift=(1.-exp(-.37*lag))/.37;
    p+=drift*spread+wind*(lag-drift);
    velocity+=mix(spread,wind,.37*drift);
    if(fade<.002||p.y< -1.)return;
    spray(p,velocity*sprayShutter.z,diameter,fade,mist);
    if(mist>0.){
        float clump=textureLod(noiseField,position.xy*vec2(.39,.114),.72).b-.5;
        float lit=sm(.79,4.46,p.y+4.9*clump+1.91*(r-.5)-.16*p.z);
        light.rgb=mix(light.rgb*vec3(.14,.21,.27)+vec3(.136,.166,.203),light.rgb,lit);
        light.a*=max(.18,1.+3.58*clump);
        if(group<.21){
            vec4 v=vp*vec4(velocity,0.);
            stretch=v.xy*viewSize*vec2(.5,-.5)*(.39+1.31*seed.x)/focal;
            light.a*=3.32*sm(2.18,1.26,age);
        }
    }
}
