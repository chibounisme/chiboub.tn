in vec4 light;
in float vapor;
in vec2 stretch,glint;
out vec4 frag;

void main(){
    vec2 p=gl_PointCoord*2.-1.;
    if(vapor>0.){
        float r=dot(p,p);
        if(r>=1.)discard;
        vec2 st=p*3.4+vapor-vec2(.37,.7)*swellTime;
        vec2 billow=textureLod(noiseField,st*.026,0.).ba-.5;
        float wisps=fbm(st*3.7+billow*3.6);
        float cloud=sm(-.21,.33,billow.x+.61*billow.y+.81*(wisps-.5));
        frag=vec4(light.rgb*(.79+.38*wisps),light.a*sq(1.-r)*cloud);
        return;
    }
    if(vapor<0.){
        p.y=p.y*(stretch.y+.08*p.x)+p.x*stretch.x+.18*p.x*p.x;
        float r=dot(p,p);
        if(r>1.)discard;
        float rim=exp(-sq((r-.64)*6.2));
        float sun=exp(-sq(6.*length(p-.68*glint)));
        vec3 col=light.rgb*(.51+.44*p.y)+vec3(.61,.86,.96)*sun;
        frag=vec4(col,light.a*sat(.05+.67*rim+.74*sun));
        return;
    }
    p*=1.+length(stretch);
    p-=stretch*clamp(dot(p,stretch)/max(.0001,dot(stretch,stretch)),-1.,1.);
    float r=dot(p,p);
    if(r>1.)discard;
    float rim=sm(.12,.91,r);
    float spec=exp(-27.*dot(p-glint,p-glint));
    float transmitted=exp(-sq(4.7*length(p+.62*glint)));
    vec3 radiance=light.rgb*(.52+.61*rim+1.68*transmitted+3.1*spec);
    frag=vec4(radiance,light.a*sm(1.,.17,r));
}
