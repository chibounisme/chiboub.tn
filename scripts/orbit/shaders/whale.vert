uniform mat4 joints[17];
in vec3 position,normal;
in vec4 skinIndex,skinWeight,tangent,_detail;
in vec2 uv;
out vec3 world,rest,geometric,panel,girth;
out vec4 axis;
out vec2 tex;
out float cavity;
void main() {
    ivec4 i=ivec4(skinIndex);
    mat4 pose=joints[i.x]*skinWeight.x+joints[i.y]*skinWeight.y
             +joints[i.z]*skinWeight.z+joints[i.w]*skinWeight.w;
    world=(pose*vec4(position,1.)).xyz;
    gl_Position=vp*vec4(world,1.);
    rest=position;
    geometric=mat3(pose)*normal;
    girth=mat3(pose)*vec3(0.,abs(position.z),-sign(position.z)*position.y);
    axis=vec4(mat3(pose)*tangent.xyz,tangent.w);
    tex=uv;
    panel=_detail.xyz;
    cavity=_detail.w;
}
