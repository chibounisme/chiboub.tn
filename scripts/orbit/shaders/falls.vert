in vec3 origin;
in vec3 launch;
in vec3 position;
out vec3 q;
out vec3 coord;
void main(){
    float age=position.y*sqrt(.204*origin.y);
    vec3 side=normalize(cross(eye-origin,vec3(0,1,0)));
    vec3 center=origin+vec3(launch.x,0.,launch.z)*(age*1.95+.13);
    center.y-=4.905*age*age;
    float drift=position.y*position.y;
    center.x+=drift*(1.04+.61*sin(age*2.-t+origin.x));
    float spread=launch.y*(.48+.74*exp(-age)+drift*4.);
    q=center+side*spread*position.x;
    coord=vec3(position.x,age-t+origin.z,position.y);
    gl_Position=vp*vec4(q,1.);
}
