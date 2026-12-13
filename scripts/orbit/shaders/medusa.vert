uniform float focal;
in vec3 position;
in vec4 body,drift;
out vec3 param,pos,normal;
out float phase,coverage;

void main(){
    float radius=body.w;
    float pulse;
    vec3 axis;
    vec3 q=bellCenter(body,drift,phase,pulse,axis);
    vec3 U=normalize(cross(axis,vec3(0,0,1)));
    vec3 V=cross(axis,U);
    bool bell=position.z<.5;
    bool arms=position.z>24.;
    float a=2.*PI*(bell?position.x:position.z/24.);
    if(arms) a=position.z*PI*.5+.6;
    float yaw=a+.42*sin(.13*phase+drift.w);
    vec3 radial=U*cos(yaw)+V*sin(yaw);
    float s=position.y;
    float fin=.026*sin(a*8.+phase*.5)+.011*cos(a*16.-phase)+.006*sin(a*32.+phase*.23);
    float width=1.-.23*pulse;
    float depth=.56+.32*pulse;
    float bend=1.916+.176*pulse;
    coverage=1.;
    normal=axis;
    if(bell){
        float theta=s*bend;
        float cuff=sm(.71,1.,s);
        float fold=.026*cos(16.*a+phase)*cuff;
        q+=axis*radius*(cos(theta)*depth+.085*s+fin*s*s+fold);
        q+=radial*radius*width*sin(theta)*(1.+fin*s*s-.69*fold);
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
        float thick=radius*(1.-s*.7)*(arms?.19*(1.+.24*sin(16.*s+a)):.011);
        float halfPixel=.94*length(eye-q)/focal;
        coverage=sat(thick/halfPixel);
        vec3 slope=U*.27*cos(wave+a*.61)-V*.36*sin(wave+seed);
        vec3 direction=axis*(len+base)+.67*(s*frequency*slope-sway)+.39*len*drift.xyz;
        float u=2.*position.x-1.;
        if(arms){
            float pleat=29.*s+phase+4.*a+2.7*u;
            float twist=7.4*s+.52*sin(pleat*.52)+.31*phase;
            vec3 wing=normalize(cross(axis,radial));
            vec3 ribbon=cos(twist)*radial+sin(twist)*wing;
            vec3 fold=cos(twist)*wing-sin(twist)*radial;
            q+=thick*(ribbon*u+fold*(.62*sin(pleat)+.57*u*u*cos(2.13*pleat)));
            normal=normalize(cross(ribbon,direction));
        }else{
            float wiggle=.013*sin(14.2*s+3.91*seed+phase)+.006*cos(29.*s-phase);
            q+=s*radius*radial*wiggle;
            q+=max(halfPixel,thick)*u*normalize(cross(eye-q,direction));
        }
    }
    pos=q;
    param=position;
    gl_Position=vp*vec4(q,1.);
}
