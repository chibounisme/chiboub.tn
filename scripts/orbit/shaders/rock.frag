uniform sampler2D strata,fissures,weatherMap;
in vec4 bounce;
uniform bool scanned;
uniform vec3 guide;
in vec2 tc;
in vec3 point,face;
out vec4 frag;

void main(){
    if(mirrorPass!=0 && point.y<0.)discard;
    float d=length(point-eye);
    vec3 V=(eye-point)/d;
    vec3 n=normalize(face);
    if(dot(n,V)<0.)n=-n;
    vec2 st=vec2(.78*point.x+.56*point.z,point.y+.19*point.z);
    vec2 fold=texture(noiseField,st*.00183).ba-.5;
    float wind=fbm(st*.39);
    vec3 p=point*vec3(.169,-.202,.163);
    p.xz+=fold*.46;
    p.y+=.18*p.x+.092*p.z+.81*fold.x+.36*fold.y+.032*wind;
    vec3 weight=n*n*n*n;
    weight/=dot(weight,vec3(1.));
    vec3 stone=texture(strata,p.zy).rgb*weight.x+
               texture(strata,p.xz).rgb*weight.y+
               texture(strata,p.xy).rgb*weight.z;
    vec2 yz=texture(fissures,p.zy).xy-.5;
    vec2 xz=texture(fissures,p.xz).xy-.5;
    vec2 xy=texture(fissures,p.xy).xy-.5;
    vec3 relief=weight.x*vec3(0.,-yz.y,yz.x)+weight.y*vec3(xz.x,0.,xz.y)+weight.z*vec3(xy.x,-xy.y,0.);
    vec3 albedo,base=n;
    vec2 minerals;
    if(scanned){
        minerals=texture(weatherMap,tc).rg;
        albedo=texture(diffuseMap,tc).rgb;
        base=mix(n,normalBasis(n,point,tc,texture(normalMap,tc).rgb*2.-1.),.78);
    }else{
        vec2 bed=vec2(st.x*.043,p.y*.39)+.64*fold+.095*wind;
        minerals=texture(weatherMap,bed).rg;
        vec3 band=texture(strata,bed).rgb;
        albedo=(.066+.44*band+.37*lum(stone))*vec3(1.03,.94,.81);
    }
    vec3 N=normalize(base+relief*1.31);
    float fleck=texture(noiseField,st*.061).b;
    float damp=sm(5.8,.63,point.y+(wind-.53)*6.);
    float patina=sm(.26,.68,N.y+1.41*(wind-.54)+.81*(fleck-.5)+.32*fold.y);
    float lichen=patina*sm(1.8,5.5,point.y);
    float seam=sm(.071,.636,lum(stone));
    vec3 mineral=(.011+albedo*albedo)*(.25+1.38*seam)*vec3(.97,1.08,1.16);
    mineral*=mix(vec3(.68,.78,.87),vec3(1.14,.97,.78),sm(.21,.77,wind+.41*fold.x));
    vec3 moss=mix(vec3(.017,.028,.01),vec3(.218,.196,.062),sm(.29,.73,fleck+.28*fold.x))*(.46+seam);
    vec3 rock=mix(mineral,moss,lichen)*mix(1.,.43,damp);

    float diffuse=sat(dot(N,lightDir));
    float direct=softSun(point+n*.095)*sm(-.16,.08,dot(n,lightDir));
    vec3 sky=bounce.rgb+vec3(.014,.021,.028);
    float cavity=(.26+.74*minerals.r)*(.71+.29*seam)*(.71+.29*sm(-.2,5.,point.y));
    vec3 col=rock*(sky*cavity*(1.+flash*2.)+warm*diffuse*direct*2.93);
    vec3 r=reflect(-V,N);
    float fresnel=.034+.44*pow(1.-sat(dot(N,V)),5.);
    float rough=mix(.24+.61*minerals.g,.17+.12*minerals.g,damp*(.47+.53*seam))+.12*lichen;
    vec3 reflected=skyLight(r,rough*6.)*sm(-.13,.54,r.y)*bounce.a;
    float nh=sat(dot(N,normalize(V+lightDir)));
    float lobe=ggx(max(.02,dot(N,V)),diffuse,nh,rough);
    reflected+=warm*direct*min(9.,2.93*lobe*diffuse);
    float visible=sm(-.07,.47,dot(r,n))*sm(-.15,.27,dot(N,V));
    col+=reflected*fresnel*(.17+.61*damp)*(1.-lichen)*visible;
    if(guideLight()>0.){
        vec3 lamp=guide-point;
        col+=warm*guideLight()*rock*sat(dot(N,normalize(lamp)))*13./(1.+dot(lamp,lamp));
    }
    float sub=sm(1.7,.58,eye.y)*sm(.74,.08,point.y)*sm(23.37,23.66,t);
    frag=vec4(mix(air(col,point,-V,d),seaFog(col,-V,d),sub),1.);
}
