in vec2 uv;
out vec3 pos,coord;
out float age;

void main(){
    float a=uv.x*(2.*PI);
    vec2 dir=vec2(sin(a),cos(a));
    vec3 velocity;
    pos=eject(dir,uv.y,1.,age,velocity);
    vec3 wobble=textureLod(noiseField,dir*.28+uv.y*.18,1.51).bab-.5;
    pos+=wobble*min(.71,max(0.,age))*.65;
    coord=vec3(dir,uv.y);
    gl_Position=vp*vec4(pos,1.);
}
