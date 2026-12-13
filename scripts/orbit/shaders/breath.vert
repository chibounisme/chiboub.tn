in vec3 position,seed;
in vec4 source;

void main(){
    gl_Position=vec4(2.,2.,2.,1.);
    gl_PointSize=1.;
    float age=t-source.w;
    if(age<=0.||age>3.7)return;
    float impulse=1.-.56*sm(2.08,2.48,source.w);
    float angle=position.x*2.*PI;
    float radius=sqrt(position.y);
    vec2 side=vec2(cos(angle),sin(angle))*radius;
    float split=gl_VertexID%2==0?1.:-1.;
    float gust=sin(19.*(source.w-2.)+split);
    bool vaporDrop=seed.y<.39;
    vec3 jet=vec3(2.1*side.x+.52*split+.37*gust,
        (6.1+2.7*seed.x+.48*split)*(1.-.25*position.y),side.y*2.8);
    jet*=impulse;
    jet+=vec3(.94,.16,-1.82);
    float drag=vaporDrop?2.34:1.05;
    float travel=(1.-exp(-drag*age))/drag;
    vec3 wind=vec3(1.06,vaporDrop?-.16:-9.81/drag,.32);
    vec3 p=source.xyz+jet*travel+wind*(age-travel);
    vec3 speed=mix(jet,wind,drag*travel);
    float strength=sm(0.,.033,age)*sm(3.6,.32,age);
    float mist=0.;
    float width=.003+.016*sq(position.z);
    if(vaporDrop){
        float eddy=sin(4.1*p.y+2.4*p.x-1.5*age);
        p+=age*(seed.zxy-.5)*vec3(.76,.62,.69);
        p.x+=.22*age*(eddy+.55*gust);
        p.y+=age*.17*sin(6.*side.x+gust);
        width=.135+.17*position.z+.55*age;
        strength*=.056/(1.+age*age*3.4);
        mist=1.+seed.z*67.;
    }
    if(p.y>-.52)spray(p,speed*sprayShutter,width,strength,mist);
}
