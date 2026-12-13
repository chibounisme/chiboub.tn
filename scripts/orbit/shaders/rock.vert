in vec3 position,normal;
in vec2 uv;
in mat4 instanceMatrix;
in float lightOffset;
uniform sampler2D cliffLight;
out vec4 bounce;
out vec2 tc;
out vec3 point,face;
void main() {
    vec4 world=instanceMatrix*vec4(position,1.);
    mat3 m=mat3(instanceMatrix);
    vec3 squareScale=vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]));
    face=normalize(m*(normal/squareScale));
    int index=int(lightOffset)+gl_VertexID;
    int width=textureSize(cliffLight,0).x;
    vec4 baked=texelFetch(cliffLight,ivec2(index%width,index/width),0);
    bounce=baked*baked;
    tc=uv;
    point=world.xyz;
    gl_Position=vp*world;
}
