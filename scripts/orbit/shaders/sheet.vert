in vec2 uv;
out vec3 pos;
out vec2 coord;
out float density;

void main(){
    const float bounds[5]=float[5](0.,.25,.375,.8125,1.);
    int source=uv.x<bounds[1]?JAW:uv.x<bounds[2]?FIN:uv.x<bounds[3]?FLANK:LIP;
    if(sprayTime<onset[source]){
        pos=vec3(0.);
        gl_Position=vp*vec4(pos,1.);
        coord=uv;
        density=0.;
        return;
    }
    float start=bounds[source],end=bounds[source+1];
    float column=(uv.x-start)/(end-start);
    vec3 velocity;
    float age;
    pos=eject(source,column,uv.y,age,velocity);
    coord=vec2(column*vec4(4.,2.,9.,5.)[source],uv.y*1.79);
    float drain=age*vec4(1.67,2.2,1.23,1.86)[source];
    density=sm(0.,.021,age)*sm(1.22,.13,drain)*sm(0.,.091,uv.y)*sm(1.,.76,uv.y);
    // Leave both vertices of the triangles between separate sheets transparent.
    density*=sm(.0014,.007,min(uv.x-start,end-uv.x));
    if(source==JAW)density*=.73;
    gl_Position=vp*vec4(pos,1.);
}
