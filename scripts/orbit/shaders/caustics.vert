in vec3 position;
uniform sampler2D chopMap,slopes;
out vec2 source;
out float intensity;

void main(){
    source=position.xy+.5;
    vec2 p=position.xy*wavePeriods.x;
    vec2 slope=textureLod(chopMap,p/wavePeriods.x,0.).rg-.5;
    slope+=textureLod(slopes,p/wavePeriods.y,2.).rg-.5;
    vec3 n=normalize(vec3(slope.x,1.,slope.y));
    vec3 ray=-refract(-lightDir,n,1./ior);
    vec3 mean=waterSun();
    vec2 bend=mean.xz/mean.y-ray.xz/ray.y;
    intensity=sm(-.018,.19,dot(n,lightDir));
    gl_Position=vec4(2.*(position.xy+bend*(3.4/wavePeriods.x)),0.,1.);
}
