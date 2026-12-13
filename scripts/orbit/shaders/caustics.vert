in vec3 position;
uniform sampler2D slopes;
out vec2 source;
out float intensity;

void main(){
    source=position.xy+.5;
    vec2 slope=textureLod(slopes,source,2.).rg-.5;
    vec3 n=normalize(vec3(slope.x,1.,slope.y));
    vec3 ray=-refract(-lightDir,n,1./ior);
    vec3 mean=waterSun();
    vec2 bend=mean.xz/mean.y-ray.xz/ray.y;
    intensity=sm(-.018,.19,dot(n,lightDir));
    gl_Position=vec4(2.*(position.xy+bend*(3.4/14.)),0.,1.);
}
