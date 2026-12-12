in vec3 position;
uniform float focal,trailLength;
uniform vec3 guide;
out vec4 light;
void main() {
    bool core=gl_VertexID==0;
    float birth=.48+4.83*float(gl_VertexID)/trailLength;
    float age=core?0.:t-birth;
    light=vec4(0.);
    gl_PointSize=1.;
    gl_Position=vec4(2.,2.,2.,1.);
    if(age<0. || age>.68) return;
    vec3 p=guide;
    float size=1.98;
    vec3 hue=vec3(1.,.59,.27)*8.;
    if(!core){
        ivec2 cell=ivec2(gl_VertexID%256,gl_VertexID/256);
        vec2 seed=texelFetch(noiseField,cell,0).rg;
        vec2 jitter=texelFetch(noiseField,cell+ivec2(0,57),0).rg;
        float twist=17.*birth+5.*age+.83*sin(14.*birth);
        vec2 plume=vec2(cos(twist),sin(twist));
        vec2 scatter=vec2(cos(6.28*seed.x),sin(6.28*seed.x));
        float spread=.31+4.1*sq(seed.y);
        p=position;
        p.xy+=age*(plume*.92+scatter*spread);
        p.y-=1.72*age*age;
        p.z+=age*(2.31+4.2*jitter.x);
        float fade=sm(.74,.94,birth)*sm(.32+.36*jitter.x,0.,age);
        float blue=sm(.84,.98,seed.y);
        hue=mix(vec3(1.,.39,.094),vec3(.18,.67,1.),blue);
        float spark=sm(.76,.98,jitter.y);
        size=mix(.36,.093,spark)*(.61+.6*jitter.x);
        hue*=fade*(.118+2.83*spark)*(.63+.47*sin(seed.x*31.+age*23.));
    }
    vec4 clip=vp*vec4(p,1.);
    if (clip.w<.5) return;
    gl_Position=clip;
    float radius=size*focal/clip.w;
    float blur=sm(7.,1.,clip.w)*(core?0.:1.);
    gl_PointSize=clamp(radius+blur*23.,2.,175.);
    hue*=sm(5.52,5.17,t)*sm(.7,3.9,clip.w)*min(1.,radius*.44);
    light=vec4(hue,core?1.:-blur);
}
