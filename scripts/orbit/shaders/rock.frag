uniform sampler2D diffuseMap,normalMap;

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
    if(mirrorPass!=0&&point.y<0.)discard;
    float d=length(point-eye);
    vec3 V=normalize(eye-point);
    vec3 n=normalize(face);
    vec3 alb=texture(diffuseMap,tc).rgb;

    vec3 N=normalBasis(n,point,tc,texture(normalMap,tc).rgb*2.-1.);
    vec3 q=vec3(1.,.4,2.3)*point;
    float pat=fbm(q.xz+q.y*.61)+.38*fbm(q.zy*.63);
    float wet=sm(6.3,1.34,point.y+(pat-.7)*6.);
    vec3 color=pow(alb,vec3(2.2));
    color=mix(color,vec3(lum(color)),.63)*mix(.66,.28,wet);
    color*=mix(vec3(.66,.76,.88),vec3(1.22,.99,.8),sm(.54,.85,pat));
    vec3 moss=vec3(.087,.091,.028);
    color=mix(color,moss*(.24+lum(alb)),sm(.57,.83,n.y)*sm(2.,8.,point.y)*sm(.513,.9,pat));
    float dif=sat(dot(N,lightDir));
    float occ=mix(.39,1.,sm(.0,13.,point.y));
    float sky=sat(.49+.54*N.y)*.7+.17;
    vec3 ambient=vec3(.28,.42,.72)*sky*(1.+flash*2.);
    vec3 key=warm*(1.03*dif+.026)*occ;
    vec3 lr=reflect(-V,N);
    float ndv=1.-sat(dot(N,V));
    float sheen=.038+.8*pow(ndv,4.);
    vec3 spec=vec3(.09,.21,.44)*sm(-.05,.76,lr.y)*(.36+.64*sky);
    spec+=pow(sat(dot(lr,lightDir)),37.)*vec3(2.5,1.8,.87)*occ;
    spec+=pow(sat(dot(lr,lightDir)),151.)*warm*8.*occ;
    vec3 result=color*(key+ambient)+spec*sheen*(.14+.86*wet);
    result+=vec3(.002,.002,.002);
    float sub=sm(1.7,.58,eye.y)*sm(.74,.08,point.y)*sm(23.37,23.66,t);
    result=mix(air(result,point,-V,d),seaFog(result,-V,d),sub);
    frag=vec4(result,1);
}
