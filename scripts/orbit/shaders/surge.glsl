float ridgeX(float z){
    float n=z*.195;
    return 13.3+4.*sin(n*.58+1.27)+2.1*cos(n*.83-t*.8);
}

vec3 punch(vec2 p) {
    vec3 q=vec3(0.);
    float a=action();
    if(a>0.){
        float n=p.y*.195;
        float u=abs(p.x+sin(p.y*.22)*1.59)-ridgeX(p.y);
        float roll=sin(slow*1.8+n*2.+p.x*.32)*.72+cos(p.y*1.28-slow*.42)*.25;
        float flank=fBm(p*vec2(.29,.55)+vec2(1.,-.64)*slow)-.5;
        u+=.49*flank+.27*sin(.33*p.y+slow*2.);
        float ridge=exp(-.086*sq(u))*(.68+.202*sin(n*1.7+slow*.37)+.09*cos(n*.35+p.x*.39))*(1.+.065*roll+.23*flank);
        float area=sm(61.,45.,p.y)*sm(-12.,13.,p.y)*sm(11.62,10.22,t)*sm(2.73,7.38,abs(p.x));
        float tw=sm(6.,-6.,p.y)*exp(-.04*sq(length((p-vec2(0.,-1.))*vec2(1.,1.25))-19.+sin(n)*2.));
        q.y=a*(ridge*area*(17.+roll)-.8*area+tw*(3.2+1.6*roll)*sm(11.05,13.,t));
        float tip=a*area*ridge;
        q.x=sign(p.x)*-tip*(2.7+3.6*sm(.33,.91,tip)+.48*roll);
        q.z=tip*(roll+1.12*sin(u+slow));
    }
    if(t>11.1&&t<24.9) {
        vec2 diff=(p-vec2(-2.64,.16))*vec2(.84,1.);
        float r=length(diff)+.78*(fbm(p*.59+vec2(slow*.26,.5))-.5);
        float pre=sm(11.4,12.92,t)*sm(14.5,13.3,t);
        q.y+=1.08*pre*exp(-sq(r*.35));
        float tt=slow-12.17;
        float width=2.5+max(0.,tt)*2.55;
        float front=r-width;
        q.y+=exp(-sq(front*.66))*1.75*sm(0.,.46,tt)*sm(3.1,.41,tt);
        q.y+=sin(2.4*front)*.41*sm(-5.,-.7,front)*sm(2.3,.0,front)*sm(-.13,.55,tt)*sm(4.,1.,tt);
        vec2 contact=p-vec2(3.47,-.22);
        q.y+=.79*exp(-.16*dot(contact,contact))*sm(18.8,19.68,t)*sm(20.67,19.89,t);
        vec2 crash=p-vec2(5.,0.);
        float r2=length(crash*vec2(.58,1.));
        float bend=fbm(crash*.31+vec2(-.7,1.)*slow*.29)-.5;
        r2+=sm(.6,4.9,r2)*(1.15*sin(4.*atan(crash.y,crash.x)+.74)+.64*cos(p.x*.9+.3*p.y)+1.53*bend);
        float tt2=t-20.39;
        float fc=r2-2.83-tt2*3.82;
        q.y+=((2.39+1.9*bend)*exp(-sq(fc*.56))+.49*sin(fc*1.88)*exp(-sq(fc*.16))-.87*exp(-sq(r2*.32)))*sm(.014,.50,tt2)*sm(3.6,1.05,tt2);
    }
    return q;
}
