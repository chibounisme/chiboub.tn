in vec3 position,normal;
in float _metal;
uniform mat4 modelMatrix;

out vec3 q,N;
flat out int matID;
void main(){
    vec3 p=position;
    matID=int(_metal);
    if(matID==5){
        float a=1.69*(t-5.50);
        vec3 axis=normalize(vec3(.226,-.495,.839));
        vec3 d=position-vec3(0.,26.8,0.);
        p+=cross(axis,d)*sin(a)+(d-axis*dot(axis,d))*(cos(a)-1.);
    }
    q=(modelMatrix*vec4(p,1)).xyz;
    N=mat3(modelMatrix)*normal;
    gl_Position=vp*vec4(q,1.);
}
