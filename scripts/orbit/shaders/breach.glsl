vec3 thrown(vec3 p,float age,inout vec3 v){
    p+=age*v;
    p.y-=4.905*age*age;
    v.y-=9.81*age;
    return p;
}

float impactTime(float time){
    float elapsed=time-20.;
    return elapsed*(.86+.21*max(0.,elapsed));
}

// Follow the contact line along both flanks. Sheets and detached spray share this launch.
vec3 eject(vec2 dir,float parcel,float speed,out float age,out vec3 velocity){
    bool landing=t>18.6;
    float x=asin(clamp(dir.x,-1.,1.))*(2./PI);
    float side=dir.y/max(.19,abs(dir.y));
    vec2 st=vec2(.067*x,.26*dir.y+.013*parcel);
    vec2 eddy=textureLod(noiseField,st,1.42).ba-.5;
    vec2 ripple=textureLod(noiseField,st*2.58+vec2(.014,.021)*parcel,1.).ba-.5;
    float jet=.84+1.55*eddy.y+.91*ripple.x+.128*sin(23.*x+11.*dir.y);
    float birth,up;
    vec2 base,drift;
    if(landing){
        float tail=sm(-.52,-.93,x);
        float entry=.039+.32*sm(.71,-.83,x);
        birth=entry+parcel*(.89+.44*eddy.x)+.18*eddy.y+.095*ripple.x;
        float beam=.48+.76*sm(1.,.58,abs(x));
        base=vec2(4.28+6.04*x,.22-.68*x+1.31*tail);
        base.y+=side*(beam+.79*parcel+.72*eddy.x);
        drift=vec2(1.15+1.43*x+3.6*eddy.x,side*(1.36+2.11*parcel+1.26*jet)+1.77*ripple.y);
        up=(4.2+5.91*jet+1.19*x-.95*side)*(.95-.56*parcel*parcel);
    }else{
        birth=.036+1.53*parcel+.21*eddy.x+.097*ripple.y;
        base=vec2(-3.2+.33*parcel,.11)+dir*vec2(1.61,1.26)*(.56+.62*parcel+.64*eddy.y);
        drift=vec2(1.66,.23)+dir*(.87+1.07*jet+.81*parcel)+eddy*2.34;
        up=(4.61+3.21*jet-1.24*x)*(.91-.51*parcel);
    }
    age=(landing?impactTime(t):sprayTime-12.12)-birth;
    velocity=vec3(drift.x,max(1.,up),drift.y)*speed;
    vec3 dx,dz;
    float level=sea(base,dx,dz).y;
    return thrown(vec3(base.x,level+.07,base.y),max(0.,age),velocity);
}
