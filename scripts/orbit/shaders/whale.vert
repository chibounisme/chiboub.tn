in vec3 position,normal;
in vec4 skinIndex,skinWeight,tangent,_detail;
in vec2 uv;
out vec3 world,rest,geometric,girth,eyeAxis,up;
out vec4 axis,panel;
out vec2 tex;
out float clearance;

void main(){
    ivec4 i=ivec4(skinIndex);
    mat4 pose=joints[i.x]*skinWeight.x+joints[i.y]*skinWeight.y
             +joints[i.z]*skinWeight.z+joints[i.w]*skinWeight.w;
    world=(pose*vec4(position,1.)).xyz;
    gl_Position=vp*vec4(world,1.);
    float height=surfaceHeight(world.xz)+punch(world.xz).y;
    clearance=world.y-height;
    rest=position;
    geometric=mat3(pose)*normal;
    girth=mat3(pose)*vec3(0.,abs(position.z),-sign(position.z)*position.y);
    eyeAxis=mat3(pose)*vec3(.28,-.19,sign(position.z));
    up=vec3(0.,1.,0.)*mat3(pose);
    axis=vec4(mat3(pose)*tangent.xyz,tangent.w);
    tex=uv;
    panel=_detail;
}
