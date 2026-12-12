in vec3 position;
in vec4 body,drift;
out vec3 param,pos;
out float phase;
void main(){
    float time=t-28.25;
    float radius=body.w;
    phase=time*(3.56-.86*radius)+6.3*drift.w;
    float pulse=.5+.5*cos(phase+.33*sin(phase));
    vec3 axis=normalize(vec3(.36*drift.x+.172*sin(phase*.31),.85,.51*drift.z+.117*cos(phase*.57)));
    vec3 U=normalize(cross(axis,vec3(0,0,1)));
    vec3 V=cross(axis,U);
    float a=2.*PI*(position.z<.5?position.x:position.z/24.);
    float s=position.y;
    float fin=.043*sin(a*8.+phase*.5)+.026*cos(a*16.-phase);
    float width=1.-.23*pulse;
    vec3 q=body.xyz+drift.xyz*time+axis*radius*.19*sin(phase-.75);
    float r=width*(1.+fin);
    if(position.z<.5){
        float polar=s*(1.85+ .22*pulse);
        r=sin(polar)*width*(1.+fin*s*s);
        q+=axis*radius*(cos(polar)*(.63+.32*pulse)+.14*s+fin*s*s);
        q+=radius*r*(U*cos(a)+V*sin(a));
    }else{
        bool arms=position.z>24.;
        if(arms)a=position.z*PI*.5+.6;
        float extra=sin(position.z*387.+drift.w);
        float twist=.11*sin(phase+s*8.+a*7.)+.069*cos(11.1*s+phase);
        float len=arms?1.86:(2.2+1.15*extra);
        float wake=phase-s*6.9;
        float edge=arms?.179*(1.+.49*sin(61.*s+a)):.014;
        float offset=(position.x-.5)*2.*edge*(1.-s*.81);
        float start=arms?.28:r*(.963-.069*pulse);
        vec3 transverse=U*cos(a)+V*sin(a);
        q+=transverse*radius*(start*(1.-.23*s)+twist*s);
        q+=axis*radius*((-.04-.21*pulse+fin)*(1.-s)-s*len);
        q+=radius*s*(U*.31*sin(wake+a*.61)+V*.42*cos(wake+extra));
        q-=drift.xyz*(s*len*radius*.39);
        if(arms)q+=radius*.1*sin(44.*s+2.*a+phase)*transverse;
        q+=radius*offset*normalize(cross(eye-q,axis));
    }
    pos=q;
    param=position;
    gl_Position=vp*vec4(q,1.);
}
