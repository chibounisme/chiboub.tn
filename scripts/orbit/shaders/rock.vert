in vec3 position,normal;
in vec2 uv;
in mat4 instanceMatrix;
out vec2 tc;
out vec3 point,face;
void main() {
    vec4 world=instanceMatrix*vec4(position,1.);
    mat3 m=mat3(instanceMatrix);
    vec3 squareScale=vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]));
    face=m*(normal/squareScale);
    tc=uv;
    point=world.xyz;
    gl_Position=vp*world;
}
