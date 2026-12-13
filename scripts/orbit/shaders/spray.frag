in vec4 light;
in float vapor;
in vec2 stretch,glint;
out vec4 frag;

void main(){
    vec2 p=gl_PointCoord*2.-1.;
    if(vapor>0.){
        float speed=length(stretch);
        if(speed>.01){
            vec2 axis=stretch/speed;
            p=vec2(dot(p,axis.yx*vec2(1.,-1.)),dot(p,axis));
            p.x*=1.+min(.53*speed,3.27);
        }
        float r=dot(p,p);
        if(r>=1.)discard;
        vec2 st=p*3.4+vec2(vapor,vapor*3.19)-vec2(.37,.7)*t;
        vec2 billow=textureLod(noiseField,st*.026,0.).ba-.5;
        float wisps=fbm(st*3.7+billow*3.6);
        float cloud=sm(-.24,.3,billow.x+.61*billow.y+1.17*(wisps-.5));
        if(speed>.01)cloud*=sm(.19,.55,wisps)*sm(.13,.81,noise(st*11.2));
        frag=vec4(light.rgb*(.79+.38*wisps),1.-exp(-light.a*sq(1.-r)*cloud));
        return;
    }
    p*=1.+length(stretch);
    p-=stretch*clamp(dot(p,stretch)/max(.0001,dot(stretch,stretch)),-1.,1.);
    float r=dot(p,p);
    if(r>1.)discard;
    float rim=sm(.12,.94,r);
    float spec=exp(-27.*dot(p-glint,p-glint));
    float transmitted=exp(-sq(4.7*length(p+.62*glint)));
    vec3 radiance=light.rgb*(.52+.61*rim+1.68*transmitted+3.1*spec);
    frag=vec4(radiance,light.a*sm(1.,.07,r));
}
