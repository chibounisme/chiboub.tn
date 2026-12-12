uniform sampler2D pigment, relief, bands;
uniform highp sampler3D grain;
uniform vec3 corneaRay;
uniform bool underwater;

in vec3 world, rest, geometric, panel, girth;
in vec4 axis;
in vec2 tex;
in float cavity;
out vec4 frag;

const vec2 socket = vec2(3.799, .276);

float fifth(float x) {
    float xx=x*x;
    return xx*xx*x;
}

float ggx(float nv, float nl, float nh, float rough) {
    float a2 = sq(sq(rough));
    float nd = nh*nh*(a2-1.)+1.;
    float g = nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2);
    return a2/max(.00000015,2.*PI*nd*nd*g);
}

vec3 environment(vec3 r, float rough) {
    vec3 sky=skyLight(r,.23+19.*rough*rough)*2.54;
    float rim=exp(-abs(r.y)*4.);
    vec3 sea=mix(vec3(.023,.09,.12),vec3(.39,.54,.63),rim);
    float glow=pow(sat(dot(r,lightDir)),24.);
    sky+=vec3(.84,.48,.19)*glow+vec3(.18,.29,.49)+flash*lightBlue;
    return mix(sea,sky,sm(-.04-rough*.36,.04+rough*.36,r.y));
}

vec3 iris(vec2 uv, vec3 view, float awake) {
    vec2 cap=uv*vec2(.69,.63);
    vec3 n=normalize(vec3(cap,sqrt(max(.01,1.-dot(cap,cap)))));
    vec3 ray=refract(-view,n,.73);
    vec2 gaze=mix(vec2(.064,-.039),vec2(-.066,.06),awake);
    vec2 irisPos=uv+ray.xy*(.28*n.z)/max(.5,-ray.z)-gaze;
    float r=length(irisPos);
    vec2 radial=irisPos/max(r,.001);
    float angle=atan(radial.y,radial.x+1.e-6);
    vec4 coarse=textureLod(grain,vec3(radial*.19,r*.18),0.);
    vec4 fiber=textureLod(grain,vec3(radial*.57,r*.219+coarse.g*.073),0.);
    vec4 fleck=textureLod(grain,vec3(radial*1.71,r*.53+fiber.x*.11),0.);
    float lace=sin(47.*r+8.*fiber.a+5.*coarse.r+fleck.g*1.1);
    float threads=sin(123.*angle+8.*fiber.r+coarse.z*11.+fleck.y*2.+lace);
    float veins=.27*coarse.b+.39*fiber.a+.34*fleck.r+.11*threads+.102*lace;
    float light=sm(17.1,17.59,t);
    float pupil=.56-.089*light+.018*sin(4.22*t);
    vec2 oval=irisPos*vec2(.94,1.13);
    oval.y+=(.081+.14*light)*sm(.54,.03,abs(oval.x))*sm(-.13,.28,oval.y);
    float edge=length(oval)-pupil+.022*(fiber.w-.5);
    float gold=sm(.24,.024,edge+.22*(coarse.a-.5)+.064*fiber.b);
    float pulse=exp(-sq(3.66*(t-17.29)));
    vec3 irisColor=mix(vec3(.023,.094,.132),vec3(.332,.153,.038),gold);
    irisColor+=vec3(.024,.174,.166)*pulse;
    float bright=sm(.46,.85,veins);
    float limbus=sm(.945,.71,r+.094*(fiber.g-.5));
    vec3 color=irisColor*(.25+.97*bright+veins*veins*1.37)*limbus;
    color+=vec3(.57,.51,.33)*sm(.76,.98,veins)*limbus;
    color*=1.-.8*sm(-.17,.67,uv.y);
    color=mix(vec3(.0008,.0016,.0024),color,sm(-.012,.021,edge));

    vec3 reflected=reflect(-view,n)*vec3(-1.,1.,-1.);
    vec3 sky=environment(reflected,.107);
    vec3 center=normalize(vec3(-.246,.565,-1.));
    vec3 delta=(reflected-center)/.282;
    float d=length(delta);
    vec2 disk=vec2(dot(delta,vec3(.926,.375,-.016)),dot(delta,vec3(-.314,.788,.53)));
    float arc=length(disk*vec2(1.,2.91));
    float ring=sm(2.28,2.16,arc)*sm(1.34,1.47,arc)*sm(.91,1.06,d);
    ring*=1.-.86*exp(-sq(23.*(arc-1.88)));
    vec3 gas=textureLod(bands,vec2(.269+.18*disk.x,.5-.335*disk.y),2.2).rgb;
    float shade=sm(-.16,.86,disk.x-.58*disk.y);
    vec3 planet=gas*gas*vec3(7.8,6.51,5.7)*(.27+shade)+vec3(.14,.65,1.17)*sm(.68,1.,d);
    sky=mix(sky,planet,sm(1.03,.976,d))+vec3(2.21,1.88,1.41)*ring;
    float fresnel=.032+.82*fifth(1.-sat(dot(view,n)));
    color=mix(color,sky,fresnel);
    float sunDist=length(reflected-lightDir);
    color+=warm*(5.6*exp(-sq(sunDist*46.))+.21*exp(-sq(sunDist*9.)));
    return color;
}

vec3 cornea(vec3 skin, vec2 coord, float grainTone) {
    coord.y-=.132*coord.x;
    float blink=sm(16.71,16.96,t)*sm(17.31,16.963,t);
    float awake=sm(16.983,17.27,t);
    float socketRadius=length(coord*vec2(.85,1.));
    vec3 uvw=vec3(rest.xy,1.29-dot(rest.xy-socket,vec2(.21,.38)));
    vec4 ripple=textureLod(grain,uvw*.87,0.);
    vec4 crease=textureLod(grain,uvw*3.24,0.);
    vec3 surface=uvw+.014*(crease.gba-.5)+.005*(ripple.rgb-.5);
    vec4 pores=textureLod(grain,surface*14.6,0.);
    float span=sat(1.-sq(coord.x));
    float seam=coord.y+blink*(.262+.043*coord.x)*span+.083*sq(coord.x)+.016*(crease.r-.5);
    float open=max(.024,1.-blink);
    float height=(.762+.049*coord.x)*open;
    float rim=(length(vec2(coord.x,seam*(1.+.154*sq(coord.x))/height))-1.)*open;
    rim=max(rim,abs(coord.x)-1.);
    float aa=max(.004,.57*fwidth(rim));
    float aperture=sm(.002+aa,-.009-aa,rim)*sm(.999,.95,blink);

    float lip=exp(-sq((rim-.102)*10.))*sm(1.22,.85,abs(coord.x));
    float lid=exp(-sq((socketRadius-1.12)*2.67));
    float bone=socketRadius+.137*ripple.a+.047*crease.w+.11*sin(3.*coord.x+coord.y);
    float fold=sin(17.1*bone)+.38*cos(42.*bone+2.*ripple.b)+.108*cos(88.*bone+crease.a);
    float depth=sm(.59,1.31,socketRadius)*(.34+.66*ripple.y);
    float wrinkle=fold*depth;
    float bump=.116*lip+.15*lid+.019*wrinkle+.046*ripple.b+.015*crease.y;
    vec2 gradient=vec2(dFdx(bump),dFdy(bump))/max(vec2(.0001),vec2(length(dFdx(coord)),length(dFdy(coord))));
    vec3 normal=normalize(vec3(-gradient+.27*(pores.xy-.5),1.));
    float key=sat(dot(normal,normalize(vec3(-.28,.57,.81))));
    float film=pow(key,37.)*(.17+.83*pores.g);
    vec3 tissue=vec3(.025,.034,.042)*(.45+grainTone+.11*crease.g);
    vec3 lidColor=mix(skin,tissue,sm(3.42,1.13,socketRadius));
    lidColor+=vec3(.059,.029,.02)*lip*(.42+crease.b);
    lidColor*=mix(.39,1.2,key)*(.73+.29*wrinkle+.28*pores.b+.19*crease.y);
    lidColor+=vec3(.15,.194,.239)*film*(.93+lip);
    lidColor+=vec3(.031,.041,.055)*sm(.72,.918,pores.r)*(.27+.73*key)*crease.g;
    lidColor*=1.-.83*exp(-sq(rim*21.));
    float tear=exp(-sq((rim-.024)*58.))*sm(.1,-.32,seam);
    lidColor+=vec3(.20,.26,.3)*tear*crease.g;
    if(aperture>0.) {
        vec3 view=normalize(vec3(corneaRay.xy,max(.48,abs(corneaRay.z))));
        vec3 color=iris(coord,view,awake);
        float shadow=sm(.0,-.29,rim);
        color*=mix(.08,1.,shadow)*sm(.993,.67,blink);
        float meniscus=exp(-sq(53.*(rim+.052)))*sm(.01,-.42,seam);
        color+=vec3(.21,.25,.29)*meniscus*(.24+crease.a)*(.5+pores.z);
        lidColor=mix(lidColor,color,aperture);
    }
    return mix(skin,lidColor,sm(3.56,2.35,socketRadius)*sm(1.,1.14,abs(rest.z)));
}

float caustic(vec3 point) {
    vec2 plane=point.xz-point.y*vec2(.19,-.7);
    vec2 ripple=texture(noiseField,plane*.013+vec2(.01,.004)*t).ba-.5;
    vec2 cell=texture(noiseField,plane*.021+.042*ripple-vec2(.004,.009)*t).ba-.5;
    float ridge=min(abs(cell.x),abs(cell.y));
    return exp(-sq(62.*ridge));
}

void main() {
    if (mirrorPass==1 && world.y<0.) discard;
    vec3 v=normalize(eye-world);
    vec3 geom=normalize(geometric);
    vec3 tangent=axis.xyz-geom*dot(geom,axis.xyz);
    tangent*=inversesqrt(max(1e-10,dot(tangent,tangent)));
    vec3 b=cross(geom,tangent)*sign(axis.w);
    vec3 encoded=texture(pigment,tex).rgb;
    vec3 mapped=texture(relief,tex).xyz*2.-1.;
    vec3 p=rest;
    float d=length(eye-world);
    float close=sm(4.85,1.51,d)*sm(.8,1.06,abs(p.z));
    vec3 q=vec3(.79*p.x+.26*p.y-.55*p.z,-.57*p.x+.64*p.y-.51*p.z,.22*p.x+.72*p.y+.65*p.z);
    vec4 broad=texture(grain,q*.023);
    vec4 large=texture(grain,q*.081);
    vec4 mid=texture(grain,q*.22);
    vec4 fine=texture(grain,q*.63);
    vec4 pore=texture(grain,q*1.77);

    vec3 drainage=vec3(p.x-.51*p.y,p.y+.51*p.x,p.z);
    float elapsed=t-15.;
    float flow=.038*elapsed+.054*max(elapsed-3.8,0.);
    drainage.xz+=.04*(large.xy-.5)+.018*(broad.zw-.5);
    vec4 film=texture(grain,drainage*vec3(.64,.065,.68)+vec3(.005*large.x,flow,.007*large.y));
    vec4 rivulet=texture(grain,drainage*vec3(.21,.03,.25)+vec3(.01*broad.x,flow*.39,.0));
    float trail=sm(.55,.78,film.x*.68+rivulet.w*.32);
    float wet=underwater ? 0. : .63+.33*trail;
    float dapple=.55*broad.g+.3*large.r+.15*mid.r;
    vec2 detail=(mid.xy-.5)*.067+(fine.xy-.5)*.091+(pore.xy-.5)*.14;
    detail+=(film.yz-.5)*(.027+.16*trail)*wet;
    vec2 perturb=mapped.xy*mix(.89,.55,wet)+detail;
    float angle=atan(p.y,max(.0001,abs(p.z)));
    float pleat=(1.571+angle)*(7.1+.62*sm(3.8,6.8,p.x))+.138*sin(p.x*.76)+.044*mid.x;
    float belly=sm(-.31,-.84,angle)*sm(-.93,1.27,p.x)*(1.-abs(panel.z));
    float ridges=belly*sm(.39,.103,fwidth(pleat));
    float fold=ridges*sm(.14,.99,cos(2.*PI*pleat));
    vec3 lat=girth-geom*dot(geom,girth);
    lat*=inversesqrt(max(1.e-10,dot(lat,lat)));
    vec3 skinDetail=detail.y*lat+detail.x*cross(lat,geom);
    vec3 coat=geom+mix(tangent*perturb.x+b*perturb.y,skinDetail,close);
    vec3 n=normalize(coat-.205*ridges*sin(2.*PI*pleat)*girth);

    float pale=sm(.44,.91,lum(encoded));
    float ventral=sm(.27,-.21,p.y+.24*(large.b-.5));
    float limb=abs(panel.z);
    float chalk=pale*mix(.31,1.,max(ventral,limb));
    float freckle=sm(.65,.85,.26*large.r+.28*mid.b+.46*fine.w);
    vec3 base=vec3(.017,.023,.026)+pow(encoded,vec3(2.2))*.32;
    base*=.27+.71*dapple+.27*fine.z+.21*mid.x;
    base+=vec3(.239,.232,.208)*freckle;
    base=mix(base,vec3(.58,.558,.534)*(.56+.49*dapple+.36*fine.b),chalk);
    float rough=clamp(.253+.1*(large.a-.5)-.093*trail,.12,.39);
    float variance=dot(dFdx(coat),dFdx(coat))+dot(dFdy(coat),dFdy(coat));
    rough=sqrt(sq(rough)+min(.054,.24*variance));

    vec3 light=underwater ? normalize(vec3(.19,1.,-.7)) : lightDir;
    vec3 h=normalize(v+light);
    float nv=clamp(dot(n,v),.017,1.);
    float nh=sat(dot(n,h));
    float nl=sat(dot(n,light));
    float vh=sat(dot(v,h));
    float ao=clamp(cavity,.12,1.);
    float visible=sm(-.12,.10,dot(geom,light));
    float wrap=sat(.51+.49*n.y);
    vec3 ambient=mix(vec3(.069,.145,.194),vec3(.38,.49,.63),wrap);
    vec3 key=vec3(3.4,2.17,1.23);
    float shafts=0.;
    if (underwater) {
        shafts=caustic(world);
        key=vec3(.23,1.56,1.73)*(.38+1.38*shafts);
        ambient*=vec3(.41,.68,.88);
    } else {
        ambient+=flash*vec3(.35,.54,.77);
        key*=.32+.68*sunlight(world);
    }
    vec3 reflected=reflect(-v,n);
    float f0=underwater ? .008 : .027;
    float fresnel=f0+(.87-f0)*fifth(1.-nv);
    float sunF=f0+(.985-f0)*fifth(1.-vh);
    vec3 radiance=underwater ? vec3(.013,.174,.251)*(.54+.46*reflected.y) : environment(reflected,rough);
    float spec=sunF*mix(ggx(nv,nl,nh,.51),ggx(nv,nl,nh,rough),wet);
    vec3 col=base*ambient*ao*(1.-fresnel);
    col+=key*visible*nl*(base*(1.-sunF)/PI+spec)*sqrt(ao);
    col+=radiance*fresnel*ao;

    float sheen=pow(sat(dot(reflected,normalize(vec3(-.68,.62,.41)))),8.);
    float edge=pow(1.-sat(dot(geom,v)),2.3);
    float glint=sat(dot(reflected,normalize(vec3(.05,.44,.89))));
    col+=vec3(.34,.43,.57)*pow(glint,21.)*(.084+trail+.16*fine.a)*wet*ao;
    float bead=sm(.57,.79,.53*fine.r+.31*film.z+.16*mid.b);
    col+=vec3(.081,.11,.131)*sheen*(.51+large.b+trail*1.6+bead)*ao*wet;
    col+=(vec3(.083,.13,.19)+warm*.19*sat(dot(-v,lightDir)))*(.42+.58*wrap)*edge*ao;

    col*=1.-.31*fold;
    float rise=12.69+.14*(6.98-p.x)+.37*limb*panel.x;
    float pulse=exp(-sq(2.95*(t-17.16-abs(p.x-3.8)*.133-.24*limb*panel.x)));
    float ignition=sm(rise-.09,rise+.94,t);
    float cells=sm(.51,.78,.67*large.x+.33*mid.g);
    float plankton=cells*sm(.56,.86,.29*fine.b+.71*pore.w);
    float detailFade=sm(.008,.002,max(length(dFdx(q)),length(dFdy(q))));
    if(detailFade>0.) {
        float luminous=textureLod(grain,5.1*q+.036*(pore.xyz-.5),0.).b;
        float motes=sm(.61,.89,luminous)*(.51+.53*film.a);
        plankton*=mix(1.,.185+5.2*motes,detailFade);
    }
    plankton*=.31+sm(.0,.28,abs(p.x-3.799))*.69;
    float bloom=plankton*ignition*(1.-.92*chalk)*(underwater ? 1.23 : .39+2.43*pulse);
    col+=vec3(.067,1.19,1.42)*bloom+vec3(.013,.102,.117)*edge*ignition;

    if (close>0.) {
        vec4 skin=textureLod(grain,vec3(p.x*3.1,p.y*14.7,p.z*6.9)+.057*(pore.zyx-.5),0.);
        float flecks=sm(.62,.93,.15*pore.y+.85*skin.x);
        col*=1.+close*(.37*(skin.z-.5)+.31*(skin.x-.5));
        col+=close*vec3(.061,.078,.086)*flecks*(.14+.83*skin.w);
    }
    vec2 offset=(p.xy-socket)/vec2(.114,.092);
    if (abs(offset.x)<4.3 && abs(offset.y)<4.2) col=cornea(col,offset,.52*fine.z+.48*mid.y);
    float dropArea=close*sm(.98,1.37,length(offset));
    if (dropArea>0.) {
        vec2 droplets=drainage.xy*vec2(49.,42.)+vec2(.0,.31*t);
        droplets+=.32*(fine.xy-.5);
        vec4 seed=textureLod(noiseField,(floor(droplets)+.5)/256.,0.);
        vec2 local=fract(droplets)-.5-.62*(seed.xy-.5);
        float radius=.052+.137*sm(.46,.76,seed.b);
        vec2 center=local/radius;
        float r=length(center);
        float mask=sm(.421,.648,seed.a)*sm(1.06,.72,r)*dropArea;
        float shine=exp(-sq(4.7*length(center-vec2(-.37,.41))));
        float rim=exp(-sq(8.1*(r-.74)))*sm(-.28,-.79,center.y);
        col+=mask*(vec3(.91,.93,1.)*(shine+.21*rim)-.52*col);
    }
    if (underwater) {
        col+=vec3(.031,.184,.21)*edge*(.35+.65*wrap);
        col+=vec3(.052,.174,.183)*shafts*sm(-.18,.78,n.y)*(.58+.42*mid.w);
        col=seaFog(col,-v,d*.23);
    } else col=air(col,world,-v,d*.51);
    frag=vec4(clamp(col,vec3(0.),vec3(15.)),1.);
}
