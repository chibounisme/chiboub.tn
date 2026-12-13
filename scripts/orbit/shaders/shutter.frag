in vec4 before,now;
out vec4 frag;

void main(){
    vec2 travel=.5*(now.xy/now.w-before.xy/before.w);
    frag=vec4(.5+8.*travel,depthKey(gl_FragCoord.z),1.);
}
