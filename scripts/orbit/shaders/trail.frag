in vec4 light;
out vec4 frag;
void main() {
    vec2 p=2.*gl_PointCoord-1.;
    float q=dot(p,p);
    float glow=exp(-14.*q);
    if(light.a>0.){
        float flare=exp(-197.*abs(p.y)-3.8*abs(p.x));
        glow+=.081*flare+.055*exp(-4.3*q)+4.8*sm(.027,.008,q);
    }else{
        glow=mix(glow,.093*sm(.86,.69,q),-light.a);
    }
    frag=vec4(light.rgb*glow,1.);
}
