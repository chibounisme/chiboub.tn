vec3 thrown(vec3 p,float age,inout vec3 v){
    p+=age*v;
    p.y-=4.905*age*age;
    v.y-=9.81*age;
    return p;
}

float impactTime(){
    float elapsed=t-20.;
    return elapsed*(.86+.21*max(0.,elapsed));
}

// Sample a parcel on the breaking sheet. The silhouette and loose spray share launch velocities.
vec3 eject(vec2 dir,float parcel,float speed,out float age,out vec3 velocity){
    bool fall=t>18.6;
    float x=dir.x;
    float z=dir.y;
    vec2 uv=vec2(x,z)*.18+.037*parcel;
    vec2 eddy=textureLod(noiseField,uv,1.35).ba-.5;
    float ridge=sin(11.*x+5.86*z+1.43*parcel)+.52*sin(21.*z-9.*x+7.*eddy.x);
    vec2 jets=textureLod(noiseField,uv*1.97+vec2(0.,parcel*.118),1.29).ba-.5;
    float birth=parcel*(fall?1.14:1.38)+eddy.x*.28+.04*ridge+.19*jets.x;
    if(fall) birth+=.065+.28*sm(.2,-.91,x);
    age=(fall?impactTime():sprayTime-12.12)-birth;
    float power=(fall?1.04:.98)+1.06*eddy.x+.32*eddy.y+.123*ridge+.86*jets.y;
    power*=fall?.81+.26*abs(z):.46+.62*abs(x);
    power*=.72+.33*sin(3.08*parcel+.28);
    vec2 origin=fall?vec2(4.64+5.43*x,.26-.72*x+.76*sm(-.46,-.96,x)):vec2(-3.16+.75*parcel,.05);
    vec2 base=origin+dir*vec2(fall?.83:1.49,1.22)*(.78+.71*parcel+.21*ridge);
    vec2 drift=dir*(2.43+1.64*speed+.74*ridge)+vec2(.63+.43*parcel,1.62*eddy.x);
    drift.y*=fall?1.33:1.;
    velocity=vec3(drift.x,6.17*power*speed,drift.y);
    return thrown(vec3(base.x,fall?.17:.21,base.y),max(0.,age),velocity);
}
