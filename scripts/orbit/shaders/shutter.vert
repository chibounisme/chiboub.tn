in vec3 position;
in vec4 skinIndex,skinWeight;
uniform mat4 joints[17],openJoints[17];
out vec4 before,now;

void main(){
    ivec4 i=ivec4(skinIndex);
    vec4 p=vec4(position,1.);
    mat4 pose=joints[i.x]*skinWeight.x+joints[i.y]*skinWeight.y
             +joints[i.z]*skinWeight.z+joints[i.w]*skinWeight.w;
    mat4 start=openJoints[i.x]*skinWeight.x+openJoints[i.y]*skinWeight.y
              +openJoints[i.z]*skinWeight.z+openJoints[i.w]*skinWeight.w;
    gl_Position=now=vp*pose*p;
    before=vp*start*p;
}
