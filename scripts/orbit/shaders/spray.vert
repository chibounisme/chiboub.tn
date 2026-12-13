in vec3 position,seed;

void main(){
    gl_Position=vec4(2.,2.,2.,1.);
    gl_PointSize=1.;
    int source=position.z<.17?(t<onset[FLUKE]?JAW:FLUKE):position.z<.27?FIN:position.z<.69?FLANK:position.z<.956?LIP:REBOUND;
    if(shot!=2||t<onset[source])return;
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
    if(source==FLUKE)fade*=sm(29.33,28.62,t)*sm(.57,.19,age);
    if(source==JAW)fade*=sm(onset[FLUKE],26.51,t);
    if(source==FLANK)fade*=sm(29.8,28.88,t);
    if(source==REBOUND)fade*=sm(1.14,.46,age);
    float diameter=(.005+.034*sq(r))*(1.23-.43*min(age,1.));
    float mist=0.;
    float drift=(1.-exp(-.37*lag))/.37;
    if(group<.39){
        const float weight[6]=float[6](.084,.43,.73,.44,.21,.12);
        mist=1.+r*81.;
        float breakup=sm(.88,1.52,age)*sm(-.53,2.99,-velocity.y);
        float apex=p.y+sq(min(0.,velocity.y))/19.62;
        breakup=max(breakup,(source==FLANK?.9:.69)*sm(2.67,5.23,apex+drift*spread.y));
        if(source==FLANK)breakup=max(breakup,sm(1.37,1.92,t-landing)*sm(.32,.92,age));
        diameter=(.108+(.19+.37*r)*min(.83,lag))*mix(1.,.143+.215*seed.z,breakup);
        spread*=.82+.18*breakup;
        fade*=weight[source]*sm(2.27,1.16,age);
    }
    vec3 wind=vec3(1.06,0.,.32);
    p+=drift*spread+wind*(lag-drift);
    velocity+=mix(spread,wind,.37*drift);
    if(fade<.002||p.y< -1.)return;
    // Entrained mist fills the gaps between airborne threads of water.
    bool fine=group<.11&&(source==FLANK||source==LIP);
    if(fine){
        diameter=(.13+.689*min(1.,lag))*(.59+.61*r);
        float edge=p.y+2.3*(r-.5)+.14*velocity.y;
        fade*=(.13+.61*sm(1.28,2.84,p.y))*sm(6.4,2.45,edge)*sm(2.05,.81,age);
    }else{
        diameter*=mist>0.?.51*(1.37-.51*sm(.31,3.48,p.y)):.576;
    }
    spray(p,velocity*sprayShutter,diameter,fade,mist);
    if(mist>0.){
        float clump=textureLod(noiseField,position.xy*vec2(.39,.114),.72).b-.5;
        float cloud=textureLod(noiseField,vec2(.012*p.x,.014*p.y)+.0025*p.z-.013*t,1.1).b-.5;
        float lit=sm(.93,4.23,p.y+3.*clump+6.31*cloud+1.38*(r-.5)-.22*p.z);
        light.rgb=mix(light.rgb*vec3(.14,.21,.27)+vec3(.136,.166,.203),light.rgb,lit);
        light.a*=max(.18,1.+3.58*clump);
        if(!fine){
            vec4 v=vp*vec4(velocity,0.);
            stretch=v.xy*viewSize*vec2(.5,-.5)*(.06+1.14*seed.x)/focal;
            light.a*=4.02*sm(2.18,1.26,age);
        }
    }
}
