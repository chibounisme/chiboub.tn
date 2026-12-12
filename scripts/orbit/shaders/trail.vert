in vec3 position;
uniform float focal,trailLength;
out vec4 light;
void main() {
    float birth=.48+4.83*float(gl_VertexID)/trailLength;
    float age=t-birth;
    light=vec4(0.);
    gl_PointSize=1.;
    gl_Position=vec4(2.,2.,2.,1.);
    if(age<0.||age>.61) return;
    float head=sm(.028,0.,age);
    float fade=sm(.61,.0,age)*sm(5.52,5.17,t);
    float k=mod(float(gl_VertexID),3.);
    float a=birth*16.+sin(birth*8.)+k*PI;
    vec3 p=position;
    if(k>.5) p.xy+=vec2(sin(a),cos(a))*(.31+.19*sin(3.45*birth))*sm(.0,.18,age);
    vec4 clip=vp*vec4(p,1.);
    if (clip.w<.5) return;
    gl_Position=clip;
    float size=(.27+head*1.28)*focal/clip.w;
    gl_PointSize=clamp(size,1.8,136.);
    vec3 hue=mix(vec3(1.,.4,.061),vec3(.06,.59,1.),.66*step(1.5,k));
    light=vec4(hue*(.53+1.7*head)*fade*min(1.,size*.47),head);
}
