in vec3 position,seed;
in vec4 source;
uniform float focal;
out vec4 light;
out float bubble;

void main(){
    gl_Position=vec4(2.,2.,2.,1.);
    gl_PointSize=1.;
    bubble=step(.1,source.w);
    float age=t-source.w;
    float diameter;
    float opacity;
    vec3 p;
    if(bubble>.5){
        age-=seed.z*.12;
        if(age<0.||age>5.)return;
        float rise=.12+.24*seed.y;
        p=source.xyz+vec3(.36,rise*age,-.19)*(1.-exp(-6.*age));
        p+=(position-.5)*(.24+.21*age);
        p.xz+=.037*vec2(cos(12.*age+seed.x*11.),sin(7.*age+seed.z*3.));
        diameter=.002+.014*sq(seed.y);
        opacity=sm(0.,.13,age)*sm(5.,1.2,age)*sm(-.13,-.82,p.y);
    }else if(gl_VertexID%256==0){
        // A few nearby bubbles rise past the housing as the underwater shot opens.
        bubble=1.;
        age=t-29.8;
        if(age>7.)return;
        float group=float(gl_VertexID%3);
        float side=group==1.?1.:-1.;
        float depth=1.03+.38*group;
        p=eye+vec3(.17+side*(group==2.?.32:.71),.21,-.98)*depth;
        p+=(position-.5)*vec3(.28,.48,.24);
        p+=age*vec3(.053,.18+.12*seed.y,.026);
        p.xz+=.019*vec2(sin(6.3*age+seed.x*22.),cos(8.*age+seed.y*27.));
        diameter=.0018+.013*sq(seed.y);
        opacity=.8*sm(4.65,2.93,age);
    }else{
        p=vec3(13.6,-3.95,-12.)+(position-.5)*vec3(26.,9.,20.);
        p+=vec3(.053,.013*(seed.z-.4),.026)*(t-29.8);
        p+=.071*sin(.76*t+p.yzx+4.8*seed.xyz);
        diameter=.001+.0066*sq(seed.x*seed.x);
        opacity=(.14+.27*seed.z)*sm(-.27,-.92,p.y);
    }
    vec4 clip=vp*vec4(p,1.);
    if(clip.w<.25||any(greaterThan(abs(clip.xy),vec2(clip.w))))return;
    float r=length(p-eye);
    float footprint=focal*diameter/clip.w;
    float blur=focal*.009*max(0.,1./clip.w-.29);
    gl_PointSize=min(28.,sqrt(2.2+sq(footprint)+sq(blur)));
    float beam=whaleLight(p)*caustic(p)*sunlight(vec3(surfaceLight(p).x,0.,surfaceLight(p).y));
    vec3 glow=vec3(.092,.166,.18)+vec3(.63,.81,.7)*beam;
    opacity*=sat(sq(footprint/gl_PointSize))*sm(.34,1.5,r)*sm(13.,4.,r);
    light=vec4(seaFog(glow,(p-eye)/r,r),opacity);
    gl_Position=clip;
}
