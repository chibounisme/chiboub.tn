in vec3 origin,launch,position;
out vec3 q,coord;
void main(){
    float h=position.y;
    float age=h*sqrt(.204*(origin.y+1.18));
    float parcel=age-t+origin.z;
    vec3 side=normalize(cross(eye-origin,vec3(0,1,0)));
    vec3 center=origin+vec3(launch.x,0.,launch.z)*(age*1.95+.13);
    center.y-=4.905*age*age;
    vec2 wind=textureLod(noiseField,vec2(parcel*.046,origin.z*.071),0.).ba-.5;
    center.xz+=h*h*(vec2(1.18+.52*sin(age*2.-t+origin.x),.32)+3.2*wind);
    float spread=launch.y*(.58+1.27*exp(-age)+h*h*(4.1+2.45*wind.x));
    q=center+side*spread*position.x;
    coord=vec3(position.x,parcel,h);
    gl_Position=vp*vec4(q,1.);
}
