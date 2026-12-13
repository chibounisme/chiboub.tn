uniform sampler2D pigment,relief,chopMap;
uniform highp sampler3D grain;
uniform int transmissionPass;
in vec3 world,rest,geometric,girth,eyeAxis,up;
in vec4 axis,panel;
in vec2 tex;
in float clearance;
out vec4 frag;

float fifth(float x){
    float xx=x*x;
    return xx*xx*x;
}

vec3 environment(vec3 ray,float rough,bool below){
    float lod=.45+17.*rough*rough;
    if(!below){
        if(ray.y>=0.)return skyRadiance(ray,lod);
        float path=clearance/max(.06,-ray.y);
        vec2 at=world.xz+path*ray.xz;
        vec2 slope=textureLod(chopMap,at/wavePeriods.x,2.1+.62*lod).xy-.5;
        vec3 sea=normalize(vec3(slope.x,1.,slope.y));
        vec3 reflected=reflect(ray,sea);
        float water=.0204+.9796*fifth(1.-sat(-dot(ray,sea)));
        return mix(vec3(.007,.037,.052),skyRadiance(reflected,lod+1.4),water);
    }
    vec3 deep=mix(vec3(.002,.012,.021),vec3(.009,.062,.104),sat(.5+.5*ray.y));
    float k=1.-sq(ior)*(1.-sq(ray.y));
    float spread=.055+1.66*sq(rough);
    if(ray.y<=0. || k<=-spread)return deep;
    vec3 sky=skyRadiance(normalize(vec3(ior*ray.x,sqrt(max(0.,k)),ior*ray.z)),lod+1.);
    return mix(deep,sky*sq(ior)*seaTransmission(-clearance/ray.y),sm(-spread,spread,k));
}

float eyeDetail(vec2 p,float aa,float grainTone,inout vec3 base,inout vec3 n){
    p.y-=.086*p.x;
    float seam=p.y+.062*sq(p.x)+.053*(grainTone-.5);
    float lid=abs(seam)-(.65+.045*p.x)*sat(1.-sq(p.x));
    float rim=max(lid,abs(p.x)-1.);
    float aperture=sm(aa,-aa,rim);
    float brow=length(p*vec2(.69,.95))+.08*p.x+.13*(grainTone-.5);
    float tissue=sm(1.84,.84,brow);
    float crease=exp(-sq((lid-.055)*6.))*sm(1.91,.82,abs(p.x));
    base=mix(base,vec3(.066,.088,.099)*(.68+grainTone),tissue);
    base*=1.-.69*crease-.27*exp(-sq((brow-1.35)*5.));
    vec2 pupil=(p-vec2(.06,-.02))*vec2(1.,.807);
    float radius=length(pupil);
    float outer=sm(.46-aa,.54+aa,radius);
    float ring=sm(.32-aa,.39+aa,radius)*sm(.51+aa,.42-aa,radius);
    vec3 color=vec3(.003,.005,.009)+vec3(.095,.126,.154)*ring;
    color=mix(color,vec3(.14,.16,.17)*sm(.97,.46,radius),outer);
    base=mix(base,color*(.7+.6*grainTone)*sm(.23,-.13,rim),aperture);
    base+=vec3(.086,.099,.099)*(1.-aperture)*exp(-sq((lid-.16)*8.))*sm(1.08,.4,abs(p.x))*(.65+grainTone);

    vec3 center=normalize(eyeAxis);
    vec3 vertical=normalize(girth-center*dot(center,girth));
    vec3 forward=sign(rest.z)*cross(vertical,center);
    vec2 curve=(p-vec2(.05,-.11))*vec2(.95,1.55);
    vec3 cornea=normalize(center*sqrt(max(.04,1.-dot(curve,curve)))+curve.x*forward+curve.y*vertical);
    n=normalize(mix(n+vertical*sign(seam)*.22*crease,cornea,aperture));
    return aperture;
}

void main(){
    bool below=mirrorPass==0 && (shot==3 || transmissionPass!=0);
    vec3 geom=normalize(geometric);
    vec3 tangent=axis.xyz-geom*dot(geom,axis.xyz);
    tangent*=inversesqrt(max(1.e-10,dot(tangent,tangent)));
    vec3 bitangent=cross(geom,tangent)*sign(axis.w);
    vec3 pigmentColor=linearColor(texture(pigment,tex).rgb);
    vec2 mapped=texture(relief,tex).xy*2.-1.;
    float limb=abs(panel.z);

    vec3 q=vec3(.79*rest.x+.26*rest.y-.55*rest.z,-.57*rest.x+.64*rest.y-.51*rest.z,.22*rest.x+.72*rest.y+.65*rest.z);
    float footprint=max(length(dFdx(q)),length(dFdy(q)))*32.;
    vec4 broad=texture(grain,q*.035);
    vec4 mid=texture(grain,q*.19);
    vec4 fine=mix(vec4(.5),texture(grain,q*.58),sm(1.8,.55,footprint));
    vec4 pore=mix(vec4(.5),texture(grain,q*1.68),sm(.65,.19,footprint));
    float mottling=.49*broad.g+.31*mid.r+.2*fine.b;
    float angle=atan(rest.y,max(.0001,abs(rest.z)));
    float pleat=(1.571+angle)*(7.1+.62*sm(3.8,6.8,rest.x))+.138*sin(rest.x*.76)+.044*mid.x;
    float belly=sm(-.31,-.84,angle)*sm(-.93,1.27,rest.x)*(1.-limb);
    float grooves=belly*sm(.42,.13,fwidth(pleat));
    float fold=grooves*sm(.13,.98,cos(2.*PI*pleat));

    float trail=0.;
    vec2 detail=(mid.xy-.5)*.067+(fine.xy-.5)*.091+(pore.xy-.5)*.115;
    if(!below){
        vec3 flow=rest*.41+.018*(mid.xyz-.5)+up*(.083*(t-(shot==2?25.4:2.)));
        vec4 film=texture(grain,flow)+texture(grain,flow+.032*up)+texture(grain,flow+.065*up);
        trail=max(sm(.46,.73,film.x/3.),sm(.32,0.,clearance))*(1.-fold);
        detail+=(film.yz/3.-.5)*(.064+.24*trail);
    }
    vec2 slope=mapped*mix(.95,.39,trail)+detail;
    vec3 coat=geom+tangent*slope.x+bitangent*slope.y;
    vec3 n=normalize(coat-.18*grooves*sin(2.*PI*pleat)*girth);

    float pale=sm(.18,.79,lum(pigmentColor));
    float ventral=sm(.29,-.21,rest.y+.23*(mid.b-.5));
    float chalk=pale*mix(.29,1.,max(ventral,limb));
    float fin=sm(.09,.32,panel.x)*max(0.,panel.z);
    float edge=.74*panel.x-.25*panel.y+.19*(broad.r-.5)+.21*(mid.g-.5)+.145*(fine.r-.5)+.07*(pore.r-.5);
    chalk=max(chalk,fin*.91*sm(.125,.18,edge));
    vec3 base=vec3(.027,.041,.052)+pigmentColor*.37;
    base=mix(base,vec3(.54,.52,.48),chalk)*(.27+1.06*mottling+.32*fine.z+.1*pore.r);
    float freckle=sm(.68,.87,.26*broad.r+.28*mid.b+.46*fine.w);
    vec2 marking=(rest.xy-vec2(3.24,.18))*vec2(4.6,9.);
    float scar=sm(1.12,.64,length(marking)+.83*(mid.g-.5)+.61*(fine.w-.5))*sm(.95,1.2,rest.z);
    base+=vec3(.19,.18,.164)*(freckle+.57*scar);
    float thin=sat(.68*sq(panel.x)+.91*sq(panel.y));
    float spots=sm(.63,.82,.39*broad.a+.35*mid.y+.26*fine.w);
    base*=max(.24,1.+fin*chalk*(.48*thin-.32+.44*(broad.a-.5)+.24*(mid.y-.5)-.62*spots));
    base*=1.-.36*fold;
    base*=1.-.42*fin*sm(.67,.99,panel.x+.18*(mid.r-.5)+.09*(fine.w-.5));

    vec2 offset=(rest.xy-vec2(3.799,.276))/vec2(.114,.092);
    float aa=clamp(.5*length(fwidth(offset)),.007,.5);
    float aperture=0.;
    if(abs(rest.z)>1. && dot(offset,offset)<10.)aperture=eyeDetail(offset,aa,.52*fine.z+.48*mid.y,base,n);
    float variance=dot(dFdx(n),dFdx(n))+dot(dFdy(n),dFdy(n));
    float rough=mix(.297+.1*(mid.a-.5)-.086*trail+.09*fold,.095,aperture);
    rough=sqrt(sq(rough)+min(.14,.4*variance));
    if(!gl_FrontFacing || (clearance<0.)!=below)discard;

    float distanceToEye=length(eye-world);
    vec3 v=(eye-world)/distanceToEye;
    vec3 light=below?waterSun():lightDir;
    vec3 h=normalize(v+light);
    float nv=clamp(dot(n,v),.017,1.);
    float nh=sat(dot(n,h));
    float nl=dot(n,light);
    nl=below?sat(nl):.5*(nl+sqrt(sq(nl)+.012*(1.-sq(nl))));
    float vh=sat(dot(v,h));
    float ao=clamp(panel.w,.12,1.);
    float visibility=whaleLight(world+.024*geom)*sm(-.14,.08,dot(geom,light));
    vec3 key=2.92*warm*visibility;
    vec3 ambient;
    if(below){
        float depth=-clearance;
        vec2 source=surfaceLight(world);
        float sun=softSun(vec3(source.x,0.,source.y));
        key*=sun*seaTransmission(depth/light.y)*(.11+3.4*caustic(world));
        vec3 openWater=vec3(-lightDir.z,0.,lightDir.x);
        float side=sq(sat(.31+.69*dot(n,openWater)));
        ambient=mix(vec3(.065,.152,.19),vec3(.35,.54,.69),sm(-.94,1.,n.y));
        ambient+=vec3(.3,.65,.8)*side;
        ambient*=seaTransmission(depth)*(1.+.46*sm(-.17,.75,n.y));
    }else{
        key*=softSun(world+.07*geom);
        ambient=irradiance(world,n).rgb;
        float facing=sat(-n.y);
        vec2 water=world.xz+n.xz*clearance/max(.21,facing);
        ambient+=.21*facing*irradiance(vec3(water.x,0.,water.y),vec3(0.,1.,0.)).rgb;
        if(fin>0.){
            float sun=whaleLight(world+.09*light)*softSun(world-.06*geom);
            ambient+=fin*thin*(.37*irradiance(world,-n).rgb+.75*warm*sun*sat(-dot(n,light)));
        }
    }

    float f0=below?.003:.0204;
    float fresnel=f0+(1.-f0)*fifth(1.-nv);
    float sunF=f0+(1.-f0)*fifth(1.-vh);
    vec3 ray=reflect(-v,n);
    vec3 reflected=environment(ray,rough,below);
    float visible=sm(-.09,.16,dot(ray,geom))*sm(-.06,.11,dot(n,v));
    visible=mix(visible,sm(.08,.27,nv),aperture);
    float spec=sunF*ggx(nv,nl,nh,rough)*visible*nl;
    vec3 col=mix(base*ambient*ao,reflected*mix(ao,1.,aperture),fresnel*visible);
    col+=key*(nl*base*(1.-sunF)/PI+spec/(1.+.21*spec))*sqrt(ao);
    if(!below){
        vec3 wet=normalize(n+vec3(0.,.35+.23*trail,0.));
        vec3 beads=environment(reflect(-v,wet),rough+.19,false);
        float cover=sat(.61+.33*n.y+.63*trail+.93*(mid.r-.5))*(1.-aperture)*(1.-fold);
        float film=.082+.918*fifth(1.-sat(dot(wet,v)));
        col=mix(col,beads*ao,cover*film*(1.-fresnel)*sm(.0,.24,dot(wet,v)));
        col=air(col,world,-v,distanceToEye);
    }else if(shot==3)col=seaFog(col,-v,distanceToEye);
    frag=vec4(col,1.);
}
