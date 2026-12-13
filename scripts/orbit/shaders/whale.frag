uniform sampler2D pigment, relief, bands;
uniform highp sampler3D grain;
uniform vec3 corneaRay;
in float immersion;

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

vec3 environment(vec3 r, float rough) {
    vec3 sky=skyLight(r,.23+19.*rough*rough)*2.54;
    float rim=exp(-abs(r.y)*4.);
    vec3 sea=mix(vec3(.023,.09,.12),vec3(.39,.54,.63),rim);
    float glow=pow(sat(dot(r,lightDir)),24.);
    sky+=vec3(.84,.48,.19)*glow+vec3(.18,.29,.49)+flash*lightBlue;
    return mix(sea,sky,sm(-.04-rough*.36,.04+rough*.36,r.y));
}

vec3 iris(vec2 uv, vec3 view, float awake) {
    vec2 cap=uv*vec2(.71,.59);
    vec3 n=normalize(vec3(cap,sqrt(max(.01,1.-dot(cap,cap)))));
    vec3 ray=refract(-view,n,.73);
    vec2 gaze=mix(vec2(.064,-.039),vec2(-.066,.06),awake);
    vec2 irisPos=(uv+ray.xy*(.14*n.z)/max(.5,-ray.z)-gaze)*vec2(1.77,1.49);
    float r=length(irisPos);
    vec2 radial=irisPos/max(r,.001);
    float angle=atan(radial.y,radial.x+1.e-6);
    vec4 coarse=textureLod(grain,vec3(radial*.19,r*.18),0.);
    vec4 fiber=textureLod(grain,vec3(radial*.57,r*.219+coarse.g*.073),0.);
    vec4 fleck=textureLod(grain,vec3(radial*1.71,r*.53+fiber.x*.11),0.);
    float lace=sin(47.*r+8.*fiber.a+5.*coarse.r+fleck.g*1.1);
    float threads=sin(123.*angle+8.*fiber.r+coarse.z*11.+fleck.y*2.+lace);
    float veins=.27*coarse.b+.39*fiber.a+.34*fleck.r+.047*threads+.081*lace;
    float light=sm(17.1,17.59,t);
    float pupil=.77-.047*light+.009*sin(4.22*t);
    vec2 oval=irisPos*vec2(.98,1.09);
    oval.y+=(.064+.071*light)*sm(.69,.03,abs(oval.x))*sm(-.13,.28,oval.y);
    float edge=length(oval)-pupil+.011*(fiber.w-.5);
    float pulse=exp(-sq(3.66*(t-17.29)));
    float bright=sm(.46,.85,veins);
    float glimmer=sm(.24,.018,edge+.14*(coarse.a-.5)+.034*fiber.b);
    vec3 irisColor=mix(vec3(.005,.014,.027),vec3(.026,.060,.103),glimmer);
    irisColor+=vec3(.035,.024,.009)*sm(.48,-.74,uv.y)*bright;
    float limbus=sm(1.02,.81,r+.029*(fiber.g-.5));
    vec3 color=irisColor*(.25+.63*bright+veins*veins*1.09)*limbus;
    color*=1.-.67*sm(-.17,.67,uv.y);
    color=mix(vec3(.0009,.0021,.0042),color,sm(-.012,.021,edge));
    color+=vec3(.009,.037,.088)*exp(-sq((edge+.011*coarse.g)*19.))*(.29+.56*pulse)*(.53+.85*veins);
    float sclera=sm(.68,.97,abs(uv.x)+.42*abs(uv.y)+.038*fiber.b);
    color+=vec3(.093,.164,.204)*sclera*(.41+.47*fiber.z);

    vec3 reflected=reflect(-view,n)*vec3(-1.,1.,-1.);
    vec3 sky=environment(reflected,.094)*.41;
    vec3 center=normalize(vec3(-.246,.565,-1.));
    vec3 delta=(reflected-center)/.282;
    float d=length(delta);
    vec2 disk=vec2(dot(delta,vec3(.926,.375,-.016)),dot(delta,vec3(-.314,.788,.53)));
    float arc=length(disk*vec2(1.,2.91));
    float ring=sm(2.28,2.16,arc)*sm(1.34,1.47,arc)*sm(.91,1.06,d);
    ring*=1.-.86*exp(-sq(23.*(arc-1.88)));
    vec3 gas=textureLod(bands,vec2(.269+.18*disk.x,.5-.335*disk.y),2.2).rgb;
    float shade=sm(-.16,.86,disk.x-.58*disk.y);
    vec3 planet=gas*gas*vec3(8.21,6.74,5.3)*(.27+shade)+vec3(.14,.65,1.17)*sm(.68,1.,d);
    sky=mix(sky,planet,sm(1.03,.976,d))+vec3(2.21,1.88,1.41)*ring;
    float fresnel=.025+.82*fifth(1.-sat(dot(view,n)));
    color=mix(color,sky,fresnel);
    float sunDist=length(reflected-lightDir);
    color+=warm*(5.6*exp(-sq(sunDist*46.))+.21*exp(-sq(sunDist*9.)));
    return color;
}

vec3 cornea(vec3 skin, vec2 coord, float grainTone) {
    coord.y-=.086*coord.x;
    float blink=sm(16.71,16.96,t)*sm(17.31,16.963,t);
    float awake=sm(16.983,17.27,t);
    vec3 uvw=vec3(rest.xy,1.29-dot(rest.xy-socket,vec2(.21,.38)));
    vec4 ripple=textureLod(grain,uvw*.87,0.);
    vec4 crease=textureLod(grain,uvw*3.24,0.);
    vec3 surface=uvw+.004*(crease.gba-.5)+.003*(ripple.rgb-.5);
    vec4 pores=textureLod(grain,surface*14.6,0.);
    float x=abs(coord.x);
    float span=pow(sat(1.-sq(x)),.91);
    float seam=coord.y+blink*(.219+.054*coord.x)*span+.062*sq(x)+.017*(crease.r-.5);
    float open=max(.021,1.-blink);
    float height=span*(.591+.045*coord.x)*open;
    float rim=max(abs(seam)-height,x-1.);
    float aa=max(.004,.69*fwidth(rim));
    float aperture=sm(.002+aa,-.009-aa,rim)*sm(.999,.95,blink);

    float r=length(vec2(coord.x*.68,seam*.93));
    float lid=abs(seam)-.56*span;
    float channel=abs(seam)-height+.032*(crease.a-.5)+.041*(ripple.z-.5);
    float tail=sm(2.92,.66,x)*exp(-sq(channel*10.));
    float edge=sm(1.61,.73,x);
    float brow=r+.081*(ripple.a-.5)+.041*(crease.w-.5)+.079*coord.x;
    float pad=exp(-sq((brow-1.08)*2.19));
    float ridge=exp(-sq((channel-.191)*5.6))*edge;
    float ditch=exp(-sq((brow-1.72)*4.2));
    float fold=sin(18.1*brow+.93*crease.w)+.34*cos(39.*brow+1.44*ripple.b);
    float foldZone=sm(.77,1.44,brow);
    float bump=.074*ridge+.26*pad-.137*ditch-.061*tail+.012*fold*foldZone;
    vec2 gradient=vec2(dFdx(bump),dFdy(bump))/max(vec2(.0001),vec2(length(dFdx(coord)),length(dFdy(coord))));
    float path=mix(.91*channel,brow,sm(.04,1.05,lid))+.011*(crease.z-.5);
    float lines=sin(176.*path+1.4*ripple.a+1.31*crease.a)*sm(3.52,1.,176.*fwidth(path));
    lines*=sm(.22,.65,.66*ripple.g+.34*pores.w);
    vec3 normal=normalize(vec3(-gradient+.164*(pores.xy-.5)+vec2(.028,.077)*lines,1.));
    float key=sat(dot(normal,normalize(vec3(-.37,.74,.61))));
    float film=pow(key,18.)*(.23+.77*pores.g);
    float wet=sm(-.26,.94,normal.y+.27*ripple.w);
    float highlight=sm(1.11,.61,x)*sm(.91,.23,abs(channel-.13));
    vec3 tissue=vec3(.009,.015,.022)*(.49+grainTone+.24*crease.g);
    vec3 lidColor=mix(skin,tissue,sm(2.14,.97,brow));
    lidColor*=mix(.31,1.3,key)*(.81+.117*lines+.24*pores.b+.17*crease.y);
    lidColor+=vec3(.11,.178,.236)*film*(.61+ridge);
    lidColor+=vec3(.051,.099,.151)*wet*wet*ridge*(.79+.212*lines);
    lidColor+=vec3(.154,.209,.251)*sm(.63,.91,pores.r)*sm(.52,.76,crease.y)*(.23+.76*key);
    lidColor+=vec3(.074,.108,.141)*highlight*sm(.17,-.14,seam)*exp(-sq((channel-.088)*10.));
    float creaseEnd=sm(.78,1.14,x)*sm(2.9,1.17,x);
    lidColor*=(1.-.86*tail)*(1.-.62*ditch)*(1.-.83*creaseEnd*exp(-sq(channel*5.8)));
    float tear=exp(-sq((rim-.036)*57.))*sm(.1,-.32,seam);
    lidColor+=vec3(.22,.34,.42)*tear*(.16+crease.g)*sm(1.,.76,x);
    if(aperture>0.) {
        vec3 view=normalize(vec3(corneaRay.xy,max(.48,abs(corneaRay.z))));
        vec3 color=iris(coord,view,awake);
        float shadow=sm(.0,-.29,rim);
        color*=mix(.08,1.,shadow)*sm(.993,.67,blink);
        float meniscus=exp(-sq(53.*(rim+.052)))*sm(.01,-.42,seam);
        color+=vec3(.21,.25,.29)*meniscus*(.24+crease.a)*(.5+pores.z);
        lidColor=mix(lidColor,color,aperture);
    }
    return mix(skin,lidColor,sm(2.8,1.82,r)*sm(1.,1.14,abs(rest.z)));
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
    float flow=.034*(sprayTime-13.6);
    drainage.xz+=.04*(large.xy-.5)+.018*(broad.zw-.5);
    vec4 film=texture(grain,drainage*vec3(.64,.065,.68)+vec3(.005*large.x,flow,.007*large.y));
    vec4 rivulet=texture(grain,drainage*vec3(.21,.03,.25)+vec3(.01*broad.x,flow*.39,.0));
    float trail=sm(.55,.78,film.x*.68+rivulet.w*.32);
    float wet=(1.-immersion)*(.63+.33*trail);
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
    base=mix(base,vec3(.52,.496,.463)*(.48+.59*dapple+.41*fine.b),chalk);
    float rough=clamp(.253+.1*(large.a-.5)-.093*trail,.12,.39);
    float variance=dot(dFdx(coat),dFdx(coat))+dot(dFdy(coat),dFdy(coat));
    rough=sqrt(sq(rough)+min(.054,.24*variance));

    vec3 light=normalize(mix(lightDir,waterSun(),immersion));
    vec3 h=normalize(v+light);
    float nv=clamp(dot(n,v),.017,1.);
    float nh=sat(dot(n,h));
    float nl=sat(dot(n,light));
    float vh=sat(dot(v,h));
    float ao=clamp(cavity,.12,1.);
    float visible=sm(-.12,.10,dot(geom,light));
    float wrap=sat(.51+.49*n.y);
    vec4 bounce=irradiance(world,n);
    vec3 ambient=bounce.rgb+flash*lightBlue*bounce.a*(.34+.66*wrap);
    vec3 key=vec3(3.4,2.17,1.23);
    float shafts=0.;
    if (immersion<1.) key*=.32+.68*softSun(world);
    if (immersion>0.) {
        shafts=caustic(world);
        key=mix(key,vec3(.34,1.27,1.53)*(.26+2.68*shafts),immersion);
        ambient*=mix(vec3(1.),vec3(.31,.48,.64),immersion);
    }
    key*=.13+.87*whaleLight(world+.032*geom);
    vec3 reflected=reflect(-v,n);
    float f0=mix(.027,.008,immersion);
    float fresnel=f0+(.87-f0)*fifth(1.-nv);
    float sunF=f0+(.985-f0)*fifth(1.-vh);
    vec3 radiance=vec3(.013,.174,.251)*(.54+.46*reflected.y);
    if (immersion<1.) radiance=mix(environment(reflected,rough),radiance,immersion);
    float spec=sunF*mix(ggx(nv,nl,nh,.51),ggx(nv,nl,nh,rough),wet);
    vec3 col=base*ambient*ao*(1.-fresnel);
    col+=key*visible*nl*(base*(1.-sunF)/PI+spec)*sqrt(ao);
    col+=radiance*fresnel*ao;

    float sheen=pow(sat(dot(reflected,normalize(vec3(-.68,.62,.41)))),8.);
    float edge=pow(1.-sat(dot(geom,v)),2.3);
    float glint=sat(dot(reflected,normalize(vec3(.05,.44,.89))));
    col+=vec3(.23,.31,.41)*pow(glint,21.)*(.084+trail+.16*fine.a)*wet*ao;
    float bead=sm(.57,.79,.53*fine.r+.31*film.z+.16*mid.b);
    col+=vec3(.068,.095,.115)*sheen*(.51+large.b+trail*1.6+bead)*ao*wet;
    float back=pow(sat(dot(-v,lightDir)),5.)*sm(-.44,.12,dot(geom,lightDir));
    vec3 rim=mix(vec3(.048,.086,.141),vec3(.96,.46,.153),back*(1.-immersion));
    col+=rim*(.42+.58*wrap)*edge*ao;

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
    float bloom=plankton*ignition*(1.-.92*chalk)*mix(.036+.12*pulse,.38,immersion);
    col+=vec3(.42,1.11,1.22)*bloom+vec3(.009,.043,.051)*edge*ignition*immersion;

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
        vec2 drops=drainage.xy*vec2(42.,36.)+vec2(0.,4.6*(sprayTime-13.9));
        drops+=.23*(fine.xy-.5);
        vec4 seed=textureLod(noiseField,(floor(drops)+.5)/256.,0.);
        vec2 local=fract(drops)-.5-.56*(seed.xy-.5);
        local.y*=1.-.29*trail;
        local.x+=.12*local.y;
        vec2 center=local/(.047+.129*sm(.36,.77,seed.b));
        float r2=dot(center,center);
        float mask=sm(.51,.78,seed.a)*sm(1.,.42,r2)*dropArea*(.44+.56*wet);
        if(mask>.001){
            vec3 slope=cross(lat,geom)*center.x+lat*center.y;
            vec3 beadNormal=normalize(n*sqrt(max(.04,1.-r2))+.83*slope);
            vec3 ray=reflect(-v,beadNormal);
            float reflectance=.021+.979*fifth(1.-sat(dot(beadNormal,v)));
            float glint=pow(sat(dot(ray,light)),84.);
            vec3 reflection=environment(ray,.136)+key*glint*3.6;
            col=mix(col,col*.71+reflection*min(.36,reflectance),mask);
        }
    }
    vec3 glow=vec3(.054,.28,.31)*edge*(.14+.86*wrap);
    glow+=vec3(.17,.47,.43)*shafts*sm(.04,.81,n.y)*(.58+.42*mid.w);
    col=mix(air(col,world,-v,d*.51),seaFog(col*.75+glow,-v,d*.17),immersion);
    frag=vec4(clamp(col,vec3(0.),vec3(15.)),1.);
}
