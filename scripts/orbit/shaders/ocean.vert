in vec3 position;
out vec2 rest;
out vec3 pos,surface;
out float compression;

void wave(vec2 dir,float lengthM,float amplitude,float offset,inout vec3 d,inout vec2 gradient) {
    float k=2.*PI/lengthM;
    float phase=dot(dir,rest)*k-sqrt(9.81*k)*slow+offset;
    float height=amplitude*sin(phase);
    float roll=amplitude*cos(phase);
    d+=vec3(dir.x*roll,height,dir.y*roll);
    gradient+=k*roll*dir;
    compression+=k*height;
}

void main(){
    rest=eye.xz+position.xz;
    vec3 displace=vec3(0.);
    vec2 gradient=vec2(0.);
    compression=0.;
    wave(vec2(.52,.85),43.,.52,.7,displace,gradient);
    wave(vec2(-.74,.67),31.,.39,3.6,displace,gradient);
    wave(vec2(.82,.57),24.,.33,1.7,displace,gradient);
    wave(vec2(-.29,.96),17.,.21,4.4,displace,gradient);
    wave(vec2(.13,.99),9.7,.14,2.9,displace,gradient);
    wave(vec2(.93,.37),6.3,.085,4.,displace,gradient);
    wave(vec2(-.42,.91),3.3,.038,.1,displace,gradient);
    float detail=sm(310.,44.,length(position.xz));
    vec3 s=vec3(0.);
    vec3 slope=vec3(0,1,0);
    if(t>7. && t<24.9 && abs(rest.x)<48. && abs(rest.y)<70.){
        s=punch(rest);
        vec3 a=punch(rest+vec2(.14,0.))-s+vec3(.14,0,0);
        vec3 b=punch(rest+vec2(0.,.14))-s+vec3(0,0,.14);
        slope=normalize(cross(b,a));
    }
    surface=normalize(slope-vec3(gradient.x,0.,gradient.y)*detail);
    pos=vec3(rest.x,0.,rest.y)+detail*displace+s;
    gl_Position=vp*vec4(pos,1.);
}
