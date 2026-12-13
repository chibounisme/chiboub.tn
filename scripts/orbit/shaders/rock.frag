uniform sampler2D strata,fissures,weatherMap;
uniform bool scanned;
in vec4 bounce;
in vec2 tc;
in vec3 point,face;
out vec4 frag;

void main(){
    float d=length(point-eye);
    vec3 V=(eye-point)/d;
    vec3 n=normalize(face);
    if(dot(n,V)<0.)n=-n;
    vec2 st=vec2(.78*point.x+.56*point.z,point.y+.19*point.z);
    vec2 fold=texture(noiseField,st*.00183).ba-.5;
    float weather=texture(noiseField,st*.0062).b;
    vec3 p=point*vec3(.169,-.202,.163);
    p.xz+=fold*.46;
    p.y+=.18*p.x+.092*p.z+.81*fold.x+.36*fold.y+.032*weather;
    vec3 weight=n*n*n*n;
    weight/=dot(weight,vec3(1.));
    vec3 stone=linearColor(texture(strata,p.zy).rgb*weight.x+
                           texture(strata,p.xz).rgb*weight.y+
                           texture(strata,p.xy).rgb*weight.z);
    vec2 yz=texture(fissures,p.zy).xy-.5;
    vec2 xz=texture(fissures,p.xz).xy-.5;
    vec2 xy=texture(fissures,p.xy).xy-.5;
    vec3 relief=weight.x*vec3(0.,-yz.y,yz.x)+weight.y*vec3(xz.x,0.,xz.y)+weight.z*vec3(xy.x,-xy.y,0.);
    vec3 albedo,base=n;
    vec2 minerals;
    if(scanned){
        minerals=texture(weatherMap,tc).rg;
        albedo=linearColor(texture(diffuseMap,tc).rgb);
        base=mix(n,normalBasis(n,point,tc,texture(normalMap,tc).rgb*2.-1.),.81);
    }else{
        vec2 bed=vec2(st.x*.043,p.y*.39)+.64*fold+.095*weather;
        minerals=texture(weatherMap,bed).rg;
        vec3 band=linearColor(texture(strata,bed).rgb);
        albedo=vec3(.015+.51*lum(band)+.37*lum(stone));
    }
    float distant=sm(162.,412.,d);
    vec3 N=normalize(base+relief*mix(1.25,.32,distant));
    float variance=dot(dFdx(N),dFdx(N))+dot(dFdy(N),dFdy(N));
    vec2 fleck=texture(noiseField,st*.061).ba;
    float streak=texture(noiseField,st*vec2(.021,.0027)+.013*fold).b;
    float joint=sm(.028,.182,lum(stone));
    float tide=point.y+.48*(weather-.5)+.19*(fleck.x-.5);
    float damp=max(sm(2.9,.84,tide),sm(.34,.78,streak+.52*(weather-.5))*.76);
    float moss=sm(.21,.73,N.y+1.37*(weather-.52)+.77*(fleck.x-.5)+.41*fold.y)*sm(1.6,4.8,tide);
    vec3 mineral=mix(vec3(lum(albedo)),albedo,.59)*(.49+1.13*joint);
    mineral*=mix(vec3(.7,.84,1.),vec3(1.18,1.04,.93),sm(.24,.74,weather+.41*fold.x));
    vec3 lichen=mix(vec3(.017,.032,.013),vec3(.159,.171,.066),sm(.28,.77,fleck.x+.29*fold.x));
    vec3 rock=mix(mineral,lichen*(.55+joint),moss)*mix(1.,.41,damp);
    float wrack=sm(1.14,.03,tide)*sm(.31,.61,weather+.57*(fleck.y-.5));
    rock=mix(rock,vec3(.023,.029,.012)*(.38+joint),wrack);
    float shells=sm(.63,.84,.63*fleck.x+.37*weather)*sm(.76,.06,abs(tide-.95));
    rock=mix(rock,vec3(.29,.27,.215),shells*minerals.r);

    if(distant>0.){
        vec2 cracks=textureLod(noiseField,st*vec2(.00058,.00019)+.009*fold,0.).ba;
        float slope=sm(.32,.77,cracks.x+.51*fold.y+.17*(weather-.5)-.4*(n.y-.5));
        vec3 mountain=mix(vec3(.015,.029,.027),vec3(.123,.144,.15),slope);
        rock=mix(rock,mountain*(.46+cracks.y),distant);
        moss*=1.-distant;
    }

    bool below=shot==3 && mirrorPass==0;
    if(mirrorPass!=0 && point.y<0.)discard;
    vec3 light=below?waterSun():lightDir;
    float nl=sat(dot(N,light));
    float nv=sat(dot(N,V));
    float direct=softSun(point+n*.095)*sm(-.16,.08,dot(n,light));
    vec3 sky=bounce.rgb+vec3(.018,.035,.055);
    vec3 key=warm*2.92*direct;
    if(below){
        sky=vec3(.023,.081,.112)*(.56+.44*N.y);
        key*=seaTransmission(max(0.,-point.y)/light.y)*whaleLight(point)*caustic(point);
    }
    float cavity=(.24+.76*minerals.r)*(.67+.33*joint);
    float wet=damp*(.54+.46*joint)*(1.-moss);
    float rough=mix(.12+.73*minerals.g,.16+.12*minerals.g,wet);
    rough=sqrt(sq(rough)+min(.13,.26*variance));
    vec3 r=reflect(-V,N);
    float f0=below?.003:mix(.044,.0204,wet);
    float fresnel=f0+(1.-f0)*pow(1.-nv,5.);
    vec3 reflected=below?sky:skyRadiance(r,rough*9.)*sm(.0,.61,r.y)*bounce.a;
    float visible=sm(-.07,.47,dot(r,n))*sm(-.08,.23,nv)*(1.-moss);
    vec3 h=normalize(V+light);
    float sunF=f0+(1.-f0)*pow(1.-sat(dot(V,h)),5.);
    float spec=ggx(max(.02,nv),nl,sat(dot(N,h)),rough);
    visible*=cavity*(.53+.47*joint);
    vec3 col=mix(rock*sky*cavity,reflected,fresnel*visible*(1.-.82*rough));
    col+=key*nl*(rock*(1.-sunF)+sunF*min(5.,spec)*visible*(.34+.66*wet));
    frag=vec4(below?seaFog(col,-V,d):air(col,point,-V,d),1.);
}
