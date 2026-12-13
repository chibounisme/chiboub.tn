in vec4 position,launch;

void main(){
    gl_Position=vec4(2.,2.,2.,1.);
    gl_PointSize=1.;
    float age=sprayTime-position.w;
#ifdef STREAMS
    age=clamp(age,0.,.7);
#else
    if(age<0.||age>1.38)return;
#endif
    vec4 seed=texelFetch(noiseField,ivec2(gl_VertexID%256,(gl_VertexID/256)%256),0);
    float flow=launch.w;
    vec3 velocity=launch.xyz*(.72+.23*flow)+vec3(.4,-1.12,.0);
#ifdef STREAMS
    float drag=.48+.71*flow;
#else
    velocity+=(seed.xyz-.5)*(.43+1.36*flow);
    float drag=.36+1.74*sq(seed.y);
#endif
    float travel=(1.-exp(-drag*age))/drag;
    vec3 p=position.xyz+velocity*travel;
    p.y-=9.81*(age-travel)/drag;
#ifdef STREAMS
    gl_Position=vp*vec4(p,1.);
    float life=.17+.34*flow*flow;
    if(age<=0.||age>=life){
        light=vec4(0.);
        return;
    }
    float glisten=pow(sat(dot(normalize(p-eye),lightDir)),8.);
    float fade=sm(0.,.018,age)*sm(life,.12,age)*sm(-.17,.27,p.y)*sm(15.9,14.1,t);
    float key=sunlight(p)*whaleLight(p);
    light=vec4(vec3(.14,.22,.32)+warm*key*(.23+1.36*glisten),fade*(.064+.226*seed.z));
#else
    if(p.y<-.28)return;
    float speed=length(launch.xyz);
    velocity*=1.-drag*travel;
    velocity.y-=9.81*travel;
    float fade=sm(0.,.042,age)*sm(1.38,.36,age)*sm(-.28,.33,p.y)*sm(20.9,19.5,t);
    float distanceToEye=length(p-eye);
    fade*=sm(1.1,5.4,distanceToEye)*(.32+.68*sm(.34,5.,speed));
    float emerging=sm(13.63,12.36,position.w);
    float diameter=(.0017+.009*sq(seed.x))*(1.23-.67*age);
    diameter*=1.+emerging*(.36+.84*flow);
    diameter*=mix(.41,1.,sm(2.1,8.,distanceToEye));
    float mist=0.;
    if(seed.z<.069+.072*emerging){
        mist=1.+seed.x*82.;
        diameter=.062+.29*age+.057*flow;
        fade*=.019+.039*emerging;
    }
    float rate=.15+.85*sm(15.3,13.1,t)+.29*sm(17.35,19.5,t);
    spray(p,velocity*rate,diameter,fade,mist);
#endif
}
