in vec4 light;
in float vapor;
in vec2 stretch;
out vec4 frag;
void main() {
    vec2 p=gl_PointCoord*2.-1.;
    if(vapor<0.)p.y=p.y*(stretch.y+.12*p.x)+p.x*stretch.x+.26*p.x*p.x;
    float radius=dot(p,p);
    if(radius>1.) discard;
    if(vapor>0.){
        float cloud=fbm(p*2.6+vapor-vec2(swellTime*.29,swellTime*.61));
        frag=vec4(light.rgb,light.a*sq(1.-radius)*sm(.21,.71,cloud));
        return;
    }
    float glint=exp(-sq(length(p-vec2(.24,-.49))*7.));
    if(vapor<0.){
        float rim=exp(-sq((radius-.71)*9.));
        float internal=sm(.25,.6,radius)*sm(.76,.62,radius);
        vec3 bubble=mix(vec3(.004,.026,.06),light.rgb*(.53-.36*p.y),rim);
        float sun=glint+sm(.51,.8,p.y)*internal;
        frag=vec4(bubble+1.52*sun,light.a*sat(.07+.49*rim+.64*internal+sun));
        return;
    }
    float side=p.x*stretch.y-p.y*stretch.x;
    float bead=exp(-4.*(radius+3.*side*side));
    frag=vec4(light.rgb*(.69+.54*bead+glint),light.a*bead);
}
