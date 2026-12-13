in vec3 position;
uniform sampler2D chopMap,slopes;
out vec2 source;
out float intensity;

void main(){
    vec2 center=shot==3?surfaceLight(eye):round(joints[0][3].xz/wavePeriods.x)*wavePeriods.x;
    vec2 rest=center+position.xy*wavePeriods.x;
    vec3 dx,dz;
    vec3 pos=sea(rest,dx,dz);
    vec3 area=cross(dz,dx);
    vec3 geom=normalize(area);
    vec3 tangent=normalize(dx);
    vec2 slope=textureLod(chopMap,rest/wavePeriods.x,0.).rg-.5;
    slope+=textureLod(slopes,rest/wavePeriods.y,2.5).rg-.5;
    slope*=1.-.5*shelter(rest);
    vec3 n=normalize(geom+slope.x*tangent+slope.y*cross(tangent,geom));
    vec3 ray=-refract(-lightDir,n,1./ior);
    float airCos=sat(dot(n,lightDir));
    vec2 a=airCos*vec2(ior,1.);
    vec2 b=dot(ray,n)*vec2(1.,ior);
    vec2 r=(a-b)/(a+b);
    intensity=length(area)*airCos*(1.-.5*dot(r,r))*sunlight(pos)/lightDir.y;
    for(int i=1;i<=4;i++){
        float d=.31*float(i*i);
        vec3 crest=sea(rest+lightDir.xz*d,dx,dz);
        intensity*=sm(-.045,.045,pos.y+d*lightDir.y-crest.y);
    }
    float depth=shot==3?-.5*eye.y:clamp(-joints[0][3].y,1.,8.);
    vec3 hit=pos-ray*((pos.y+depth)/ray.y);
    source=position.xy;
    gl_Position=vec4(2.*(surfaceLight(hit)-center)/wavePeriods.x,0.,1.);
}
