uniform sampler2D diffuseMap,normalMap,strata,fissures;
uniform bool scanned;
uniform vec3 guide;
in vec2 tc;
in vec3 point,face;
out vec4 frag;

vec3 normalBasis(vec3 n,vec3 pos,vec2 st,vec3 normal){
    vec3 t=dFdx(pos),b=dFdy(pos);
    vec2 u=dFdx(st),v=dFdy(st);
    vec3 t1=cross(b,n),t2=cross(n,t);
    vec3 T=t1*u.x+t2*v.x;
    vec3 B=t1*u.y+t2*v.y;
    float k=inversesqrt(max(max(dot(T,T),dot(B,B)),1.e-15));
    return normalize(mat3(T*k,B*k,n)*normal);
}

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
    if(scanned){
        albedo=texture(diffuseMap,tc).rgb;
        base=mix(n,normalBasis(n,point,tc,texture(normalMap,tc).rgb*2.-1.),.78);
    }else{
        vec2 bed=vec2(st.x*.043,p.y*.39)+.64*fold+.095*wind;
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
    float direct=sunlight(point+n*.095)*sm(-.16,.08,dot(n,lightDir));
    float hemi=.59+.41*N.y;
    vec3 sky=mix(vec3(.063,.129,.16),vec3(.47,.63,.86),hemi*hemi);
    float cavity=(.51+.49*seam)*(.71+.29*sm(-.2,5.,point.y));
    vec3 col=rock*(sky*cavity*(1.+flash*2.)+warm*diffuse*direct*2.93);
    vec3 r=reflect(-V,N);
    float fresnel=.034+.44*pow(1.-sat(dot(N,V)),5.);
    vec3 reflected=skyLight(r,3.8)*sm(-.13,.54,r.y);
    reflected+=warm*direct*pow(sat(dot(r,lightDir)),95.)*2.3;
    float visible=sm(-.07,.47,dot(r,n))*sm(-.15,.27,dot(N,V));
    col+=reflected*fresnel*(.17+.61*damp)*(1.-lichen)*visible;
    if(t<5.39){
        vec3 lamp=guide-point;
        col+=warm*rock*sat(dot(N,normalize(lamp)))*13./(1.+dot(lamp,lamp));
    }
    float sub=sm(1.7,.58,eye.y)*sm(.74,.08,point.y)*sm(23.37,23.66,t);
    frag=vec4(mix(air(col,point,-V,d),seaFog(col,-V,d),sub),1.);
}
