in vec2 source;
in float intensity;
out vec4 frag;
void main(){
    // A smaller refracted footprint concentrates the same incident flux.
    float area=abs(determinant(mat2(dFdx(source),dFdy(source))));
    frag=vec4(min(1.,area*512.*512.*.183)*intensity,0.,0.,1.);
}
