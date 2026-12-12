in vec4 light;
out vec4 frag;
void main() {
    vec2 p=2.*gl_PointCoord-1.;
    float q=dot(p,p);
    float flare=exp(-37.*min(abs(p.x),abs(p.y))-4.2*sqrt(q));
    float glow=exp(-16.*q)+.08*exp(-6.*q)+light.a*(.21*flare+exp(-120.*q));
    frag=vec4(light.rgb*glow,1.);
}
