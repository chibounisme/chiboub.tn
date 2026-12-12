uniform float focal;
in vec3 position;
in vec4 body,drift;
out vec3 param,pos,normal;
out float phase,coverage;

void main(){
    float time=t-28.25;
    float radius=body.w;
    phase=time*(3.56-.86*radius)+6.3*drift.w;
    float pulse=.5+.5*cos(phase+.33*sin(phase));
    vec3 axis=normalize(vec3(.36*drift.x+.172*sin(phase*.31),.85,.51*drift.z+.117*cos(phase*.57)));
    vec3 U=normalize(cross(axis,vec3(0,0,1)));
    vec3 V=cross(axis,U);
    bool bell=position.z<.5;
    bool arms=position.z>24.;
    float a=2.*PI*(bell?position.x:position.z/24.);
    if(arms) a=position.z*PI*.5+.6;
    float yaw=a+.42*sin(.13*phase+drift.w);
    vec3 radial=U*cos(yaw)+V*sin(yaw);
    float s=position.y;
    float fin=.029*sin(a*8.+phase*.5)+.009*cos(a*16.-phase);
    float width=1.-.23*pulse;
    float depth=.56+.32*pulse;
    float bend=1.916+.176*pulse;
    vec3 q=body.xyz+drift.xyz*time+axis*radius*.19*sin(phase-.75);
    coverage=1.;
    normal=axis;
    if(bell){
        float theta=s*bend;
        q+=axis*radius*(cos(theta)*depth+.085*s+fin*s*s);
        q+=radial*radius*width*sin(theta)*(1.+fin*s*s);
        normal=normalize(axis*width*cos(theta)+radial*depth*sin(theta));
    }else{
        float seed=sin(position.z*337.71+drift.w);
        float twist=.125*sin(a*7.+phase+s*10.)+.074*cos(13.*s+phase);
        float len=arms?1.59+.31*seed:1.82+1.14*seed;
        float frequency=7.63+1.47*seed;
        float wave=phase-s*frequency;
        float start=arms?.24:width*(1.+fin)*sin(bend);
        float base=arms?.36:cos(bend)*depth+.085+fin;
        q+=radial*radius*(start*(1.-.33*s)+twist*s);
        q+=axis*radius*mix(base,-len,s);
        vec3 sway=U*.27*sin(wave+a*.61)+V*.36*cos(wave+seed);
        q+=radius*s*sway;
        q-=drift.xyz*(s*len*radius*.39);
        if(arms)q+=radius*.064*sin(23.*s+2.*a+phase)*radial;
        float thick=radius*(1.-s*.7)*(arms?.213*(1.+.24*sin(16.*s+a)):.013);
        float halfPixel=.94*length(eye-q)/focal;
        coverage=sat(thick/halfPixel);
        vec3 slope=U*.27*cos(wave+a*.61)-V*.36*sin(wave+seed);
        vec3 direction=axis*(len+base)+.67*(s*frequency*slope-sway)+.39*len*drift.xyz;
        q+=max(halfPixel,thick)*(2.*position.x-1.)*normalize(cross(eye-q,direction));
    }
    pos=q;
    param=position;
    gl_Position=vp*vec4(q,1.);
}
