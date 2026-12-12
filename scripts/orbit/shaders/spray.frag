in vec4 light;
in float vapor;
out vec4 frag;
void main() {
    vec2 p=gl_PointCoord*2.-1.;
    float radius=dot(p,p);
    if(radius>1.)discard;
    if(vapor>0.){
        float cloud=fbm(p*2.6+vapor-vec2(slow*.29,slow*.61));
        frag=vec4(light.rgb,light.a*sq(1.-radius)*sm(.25,.74,cloud));
        return;
    }
    float bead=exp(-3.7*radius);
    float rim=exp(-sq((radius-.57)*7.));
    float opacity=bead+.34*rim+.32*exp(-sq(length(p-vec2(.21,.43))*6.));
    frag=vec4(light.rgb,light.a*opacity);
}
