const int JAW=0,FIN=1,FLANK=2,LIP=3,REBOUND=4,FLUKE=5;
const float onset[6]=float[6](emergence,finContact,landing,landing,landing+1.13,27.24);

vec3 eject(int source,float column,float parcel,out float age,out vec3 velocity){
    vec2 dir;
    if(source==LIP){
        float x=2.*column-1.;
        dir=vec2(x+.36*(1.-x*x),1.);
    }else if(source==FLANK){
        float u=abs(4.*column-2.)-1.;
        float x=u+.22*(1.-u*u);
        dir=vec2(x,(column<.5?-1.:1.)*sqrt(max(0.,1.-x*x)));
    }else{
        float a=column*(2.*PI);
        dir=vec2(cos(a),-sin(a));
    }
    vec2 st=vec2(.151,.077)*dir;
    vec2 eddy=textureLod(noiseField,st+vec2(.13,.21),1.49).ba-.5;
    vec2 ripple=textureLod(noiseField,st*2.48+vec2(.084,.131)*parcel,.93).ba-.5;
    float jet=clamp(1.+2.23*eddy.y+1.91*ripple.x,.47,1.49);
    float birth,up,drag=.21;
    vec2 base,drift;
    if(source==JAW){
        float delay=.013+parcel*(1.19+.37*eddy.x);
        birth=emergence+delay;
        vec2 center=jaw-vec2(.28,-.28)*sm(0.,.26,delay);
        base=center+dir*vec2(1.52,1.23)*(.19+.81*sm(0.,.39,delay)+.53*eddy.x);
        drift=vec2(1.28,-.22)+dir*(1.09+jet+.69*parcel)+eddy*1.71;
        up=(2.92+3.57*jet-.76*dir.y)*(1.-.69*parcel*parcel);
    }else if(source==FIN){
        float along=.5+.5*dir.x;
        float delay=.002+(.076+.15*along)*parcel;
        birth=finContact+.45*along+delay;
        float side=dir.y/max(.39,abs(dir.y));
        vec2 across=vec2(side,-.31*side);
        base=pectoral(along)+across*(.036+.81*abs(dir.y)+2.38*delay);
        base+=vec2(1.15,4.4-.96*along)*delay;
        drift=vec2(1.16,13.84-7.66*along)+across*(3.39+3.07*jet)+eddy*3.71;
        up=(4.76+4.97*jet)*(1.-.71*parcel);
        drag=2.21;
    }else if(source==FLUKE){
        float u=1.83*parcel+.28;
        birth=bladeTime(u);
        base=bladeTrack(u)+vec2(.23,.45)+dir*.22;
        drift=vec2(3.68,1.56)+dir*1.25+eddy*2.13;
        up=1.14+1.97*jet;
        drag=1.19;
    }else if(source==REBOUND){
        float delay=1.18+.46*parcel+.094*eddy.x;
        birth=landing+delay;
        base=reboundCenter(delay)+.59*dir+.43*eddy;
        drift=vec2(-1.42,.53)+dir*(1.13+.63*jet)+eddy*2.39;
        up=(2.22+3.53*jet)*(1.-.54*parcel);
        drag=.74;
    }else{
        float x=5.075+4.575*dir.x;
        bool lip=source==LIP;
        float delay=.006+parcel*((lip?.68+.52*parcel:.98)+.38*eddy.x);
        birth=entryTime(x)+delay;
        vec2 outward=lip?vec2(0.,1.):normalize(dir*vec2(.38,1.));
        float width=reach(x,delay,outward.y)*(lip?1.:.69)+1.23*eddy.x;
        if(lip)width+=crestShift(birth-landing-.071);
        base=flank(x)+advance(birth-landing)+outward*width;
        if(lip){
            drift=vec2(.74+1.07*dir.x,3.81+1.83*jet+5.91*exp(-5.33*delay))+eddy*3.8;
            float impulse=exp(-sq((delay-.041)*10.81));
            up=(1.97+3.74*jet)*(1.-.47*parcel)+3.42*impulse;
            drag=1.48+1.57*impulse;
        }else{
            float shoulder=exp(-sq((x-6.37+.78*dir.y)*.47));
            float bow=exp(-sq((x-8.95)*.97));
            drift=vec2(.22+.38*dir.x,.72)+outward*(1.36+jet);
            drift+=eddy*4.36+ripple*2.48;
            up=2.59+3.44*jet+4.09*shoulder+1.29*bow-1.2*dir.y;
            up*=1.-.68*parcel*parcel;
        }
        up*=.61+.39*sm(.5,3.1,x);
    }
    age=t-birth;
    float flight=max(0.,age);
    vec3 dx,dz;
    // Sample at release so later waves cannot pull a flying parcel back onto the surface.
    float level=swells(base,birth,.6,dx,dz).y+disturbance(base,birth).y-.096;
    float travel=(1.-exp(-drag*flight))/drag;
    vec3 initial=vec3(drift.x,up,drift.y);
    velocity=initial*(1.-drag*travel);
    velocity.y-=9.81*travel;
    vec3 pos=vec3(base.x,level,base.y)+initial*travel;
    pos.y-=9.81*(flight-travel)/drag;
    return pos;
}
