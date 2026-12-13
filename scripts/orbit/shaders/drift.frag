in vec4 light;
in float bubble;
out vec4 frag;

void main(){
    vec2 p=gl_PointCoord*2.-1.;
    float r=dot(p,p);
    if(r>1.)discard;
    float glow=sq(1.-r);
    if(bubble>.5){
        float rim=exp(-sq((r-.61)*5.6));
        float glint=exp(-19.*dot(p+vec2(.26,.52),p+vec2(.26,.52)));
        glow=.11*glow+.56*rim+1.9*glint;
    }
    frag=vec4(light.rgb,light.a*glow);
}
