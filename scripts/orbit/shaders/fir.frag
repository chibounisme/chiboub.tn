uniform sampler2D needles;
in vec3 point,tips;
in vec2 needle;
in float variety;
out vec4 frag;

void main(){
    float leaves=texture(diffuseMap,needle).r;
    float width=length(fwidth(needle));
    float coverage=sat((leaves-mix(.41,.104,sm(.002,.049,width)))/max(.09,fwidth(leaves))+.5);
    vec3 color=texture(needles,needle).rgb;
    vec3 V=point-eye;
    float d=length(V);
    V/=d;
    float height=sat(tips.y);
    vec3 N=normalize(vec3(tips.x,.049+.114*height,tips.z));
    N=normalize(N+.57*normalBasis(N,point,needle,texture(normalMap,needle).rgb*2.-1.));
    if(coverage<(mirrorPass==0 ? LEAF_CUTOFF : .5))discard;
    float sky=.34+.49*height+.73*length(tips.xz);
    float back=pow(sat(dot(V,lightDir)),4.);
    float sun=sunlight(point+lightDir*.235);
    float diffuse=sat(dot(lightDir,N));
    vec3 albedo=color*color*mix(vec3(.42,.72,.84),vec3(.96,1.06,.66),variety);
    vec3 light=irradiance(point,N).rgb*sky*(1.+flash)+warm*sun*(diffuse+back*1.86);
    frag=vec4(air(albedo*light,point,V,d),coverage);
}
