in vec3 position;
out vec2 uv;
out float submersion;

void main() {
    uv=.5+.5*position.xy;
    gl_Position=vec4(position.xy,1.,1.);
    submersion=float(shot==3 && mirrorPass==0);
}
