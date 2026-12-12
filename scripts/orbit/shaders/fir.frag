uniform sampler2D diffuseMap;
in vec3 point,tips;
in vec2 needle;
in float variety;
out vec4 frag;

void main(){
    float leaves=texture(diffuseMap,needle).r;
    float width=length(fwidth(needle));
    if(leaves<mix(.41,.104,sm(.002,.049,width)))discard;
    vec3 V=point-eye;
    float d=length(V);
    V/=d;
    float height=sat(tips.y);
    vec3 N=normalize(vec3(tips.x,.049+.114*height,tips.z));
    float sky=.24+.53*height+1.23*length(tips.xz);
    float back=pow(sat(dot(V,lightDir)),4.);
    float sun=sunlight(point+lightDir*.235);
    float diffuse=sat(dot(lightDir,N));
    vec3 albedo=mix(vec3(.011,.035,.023),vec3(.12,.149,.038),sm(.24,.89,variety));
    albedo*=.81+.54*height-.28*leaves;
    if(needle.x<.18)albedo=vec3(.066,.043,.029);
    vec3 light=vec3(.37,.54,.8)*sky*(1.+flash)+warm*sun*(diffuse+back*1.86);
    frag=vec4(air(albedo*light,point,V,d),1.);
}
