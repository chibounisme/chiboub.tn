uniform sampler2D needles;
in vec3 point,tips;
in vec2 needle;
flat in float variety;
out vec4 frag;

void main(){
    float leaves=texture(diffuseMap,needle).r;
    float width=length(fwidth(needle));
    float cutoff=mix(.39,.105,sm(.002,.046,width));
    float coverage=sat((leaves-cutoff)/max(.13,fwidth(leaves))+.5);
    vec3 color=texture(needles,needle).rgb;
    vec3 ray=normalize(point-eye);
    float height=sat(tips.y);
    float outer=sm(.012,.16,length(tips.xz));
    vec3 n=normalize(vec3(tips.x,.048+.094*height,tips.z));
    vec3 branch=normalBasis(n,point,needle,texture(normalMap,needle).rgb*2.-1.);
    vec3 N=normalize(mix(n,branch,.54*sm(.08,.004,width)));
    if(coverage<(mirrorPass==0?LEAF_CUTOFF:.5))discard;

    // The needle atlas has a black matte that darkens the filtered edges.
    vec3 albedo=linearColor(min(vec3(1.),color/max(.32,leaves)));
    vec3 green=mix(vec3(.51,.83,1.04),vec3(1.04,1.14,.71),variety);
    float foliage=sm(.15,.21,needle.x);
    albedo*=mix(vec3(.84,.79,.74),green,foliage);
    float exposure=.28+.57*height+.27*outer;
    float back=pow(sat(dot(ray,lightDir)),5.);
    float transmission=foliage*back*(.19+.86*outer+.29*height);
    float sun=softSun(point+lightDir*.17);
    vec3 light=irradiance(point,N).rgb*exposure+warm*sun*(1.54*sat(dot(lightDir,N))+transmission);
    frag=vec4(air(albedo*light,point,ray,length(point-eye)),coverage);
}
