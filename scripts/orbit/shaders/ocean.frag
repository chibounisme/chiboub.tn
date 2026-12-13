uniform vec3 guide;
uniform sampler2D mirror,coast,transmission,slopes,foamMap;
uniform mat4 mirrorVP;
uniform float swimDepth;
uniform bool swimmer;
in vec2 rippleUV;
in vec3 pos,surface,tangent;
in float compression,aeration,plunge;
in vec2 occlusion;
out vec4 frag;

float waterReflectance(float airCos,float waterCos) {
    vec2 a=vec2(ior,1.)*airCos;
    vec2 w=vec2(1.,ior)*waterCos;
    vec2 r=(a-w)/(a+w);
    return .5*dot(r,r);
}

float penumbra(vec3 p,float foam){
    vec3 q=(animalVP*vec4(p,1.)).xyz*.5+.5;
    if(any(lessThan(q,vec3(0.)))||any(greaterThan(q,vec3(1.))))return 1.;
    float radius=.0017+.008*foam+.013*max(0.,q.z-.45);
    vec2 tap=vec2(.24,.97)*radius;
    q.z-=.00079;
    float sun=texture(animalDepth,q);
    for(int i=0;i<12;i++){
        tap=mat2(-.7374,.6755,-.6755,-.7374)*tap;
        sun+=texture(animalDepth,q+vec3(tap*sqrt((float(i)+.5)/12.),0.));
    }
    return mix(sun/13.,1.,foam*.61);
}

vec4 ripples(vec2 p,vec2 dx,vec2 dy){
    vec4 low=textureGrad(slopes,p/14.,dx/14.,dy/14.);
    vec4 high=textureGrad(slopes,p.yx/5.2+.37,dx.yx/5.2,dy.yx/5.2);
    vec2 a=low.xy-.5,b=high.yx-.5;
    float variance=max(0.,low.z*.25-dot(a,a))+.18*max(0.,high.z*.25-dot(b,b));
    return vec4(a+.42*b,variance,low.w-.5);
}

vec3 currents(vec2 st,vec2 dx,vec2 dy){
    vec2 eddy=textureGrad(noiseField,st*.018,dx*.018,dy*.018).ba-.5;
    vec2 vein=textureGrad(noiseField,st*.063+.039*eddy,dx*.063,dy*.063).ba-.5;
    vec2 detail=textureGrad(noiseField,st*.172+.026*vein,dx*.172,dy*.172).ba-.5;
    return vec3(.72*eddy.x+.39*vein.y+.18*detail.y,.48*eddy.y+.64*vein.x+.24*detail.x,detail.y);
}

vec4 froth(vec2 st,vec2 dx,vec2 dy){
    vec2 warp=textureGrad(noiseField,st*.038,dx*.038,dy*.038).ba-.5;
    vec2 p=st*.358+.194*warp;
    vec4 sheet=textureGrad(foamMap,p,dx*.358,dy*.358);
    vec4 fine=textureGrad(foamMap,2.93*p.yx+.43,dx.yx*1.049,dy.yx*1.049);
    return .68*sheet+.32*fine;
}

void main(){
    vec3 delta=pos-eye;
    float d=length(delta);
    vec3 rd=delta/d;
    vec3 geom=normalize(surface);
    float wall=sm(.89,.48,abs(geom.y));
    vec2 du=dFdx(rippleUV),dv=dFdy(rippleUV);
    float roller=sm(7.,8.4,t)*sm(11.62,10.57,t);
    float curl=roller*sm(.29,4.8,pos.y);
    vec2 flowUV=rippleUV+vec2(-.061,.029)*swellTime;
    if(t>20.){
        vec2 drift=flowUV-vec2(5.35,-.24);
        float wake=sm(20.,23.87,t)*exp(-.0032*dot(drift,drift));
        flowUV+=vec2(-.46*drift.x+.37*drift.y,-.53*drift.y-.21*drift.x)*wake;
        flowUV+=wake*(textureLod(noiseField,drift*.009+.003*swellTime,1.).ba-.5)*1.27;
        du=dFdx(flowUV);
        dv=dFdy(flowUV);
    }
    vec4 water=ripples(rippleUV,du,dv);
    vec3 turbulence=currents(flowUV,du,dv);
    float lace=0.;
    vec2 fold=flowUV*vec2(.74,2.19)+turbulence.xy*.081;
    vec2 fx=dFdx(fold),fy=dFdy(fold);
    if(curl>0.){
        vec4 rippled=ripples(fold,fx,fy);
        water+=curl*vec4(rippled.xy*vec2(.41,1.09),rippled.z,rippled.w);
        turbulence+=currents(fold,fx,fy)*curl*.59;
    }
    vec3 tx=normalize(tangent);
    vec3 slope=tx*water.x+cross(tx,geom)*water.y;
    vec3 N=normalize(geom+slope*(.92+.39*wall));
    vec3 nx=dFdx(N),ny=dFdy(N);
    float variance=water.z+min(.041,.085*(dot(nx,nx)+dot(ny,ny)));
    float crestChop=water.w;
    water.z=turbulence.x;
    water.w=turbulence.y+.15*crestChop;
    float tear=water.z+.67*water.w;
    float crest=sm(.23,2.08,pos.y+1.5*tear);
    float breaks=sm(.21,.51,compression+.34*crestChop+.43*tear+.08*crest);
    float cap=sm(.11,.92,aeration+tear*1.78+water.w*.71)*sm(0.,.48,aeration);
    float foam=.76*breaks*sq(1.-wall)*(1.-.97*curl)+.96*cap;
    foam+=wall*crest*sm(.124,.31,water.w+.36*water.z+.46*turbulence.z);

    vec2 shore=(pos.xz+96.)/vec2(192.,384.);
    float boundary=sm(.5,.47,max(abs(shore.x-.5),abs(shore.y-.5)));
    // Shore distances at -1, 0 and +1 m, each covering the nearest 5 m of water.
    vec3 banks=texture(coast,shore).rgb;
    float rock=mix(1.,mix(banks.g,pos.y<0.?banks.r:banks.b,sat(abs(pos.y))),boundary);
    float contact=sm(.192,.025,rock+.36*water.z+.21*water.x+.12*water.w);
    float reef=sm(.61,.071,rock+.032*sin(rock*26.-swellTime*1.7)+.73*tear);
    foam+=contact*(.41+.35*crest+.21*breaks)+reef*(.06+.71*sm(-.082,.104,water.w-water.z));
    foam+=plunge*(1.24+2.1*tear+.63*turbulence.z);
    if(t>12.05 && t<19.2) {
        vec2 wake=(pos.xz-vec2(-2.84,.21))*vec2(.78,1.);
        float radius=1.43+max(0.,sprayTime-12.03)*2.49;
        float plume=sm(12.48,13.23,t)*sm(19.2,14.31,t)*sm(radius,1.03,length(wake)+tear*5.);
        foam+=plume*(.67+.47*sm(-.08,.11,water.w));
    }
    if(t>18.85 && t<24.86) {
        vec2 crash=pos.xz-vec2(5.35,-.24);
        float age=max(0.,t-20.13);
        float dist=length(crash-vec2(clamp(crash.x,-5.,4.24),-.14*crash.x));
        float trail=sm(2.39,4.39,dist+1.31*tear);
        float life=mix(sm(22.98,21.65,t),sm(23.82,22.17,t),trail);
        float wake=sm(20.,20.93,t)*life*sm(2.29+age*4.52,.16,dist+6.46*tear);
        float eddy=sm(20.25,21.3,t)*sm(23.19,21.77,t);
        wake+=eddy*sm(3.17+3.92*age,1.,dist+8.9*water.w)*sm(-.02,.25,tear);
        vec2 drag=pos.xz-mix(vec2(4.1,-1.9),vec2(5.7,-.2),sm(18.85,20.16,t));
        float shock=sm(18.85,19.26,t)*sm(21.,20.,t)*exp(-sq((length(drag)+tear*3.)*.94));
        foam+=(wake+shock)*(.62+.64*sm(-.06,.11,water.w));
    }
    if(foam>.005){
        vec4 film=froth(flowUV,du,dv);
        if(curl>0.)film=mix(film,froth(fold,fx,fy),curl);
        lace=film.x+.71*film.y;
        float mass=foam*(.43+water.w*2.13+.75*film.w+.62*lace+1.36*turbulence.z);
        foam=sm(.05,.94,mass)*(.72+.37*lace+.26*film.z);
        foam=sat(foam+sm(.04,.29,mass)*.32*lace);
        foam*=sat(.46+.72*film.w+.61*lace+.46*film.z);
    }
    float lip=0.;
    float grazing=0.;
    vec3 line=vec3(0.);
    if(t>23.4&&d<2.28){
        float shell=d-.42*sm(23.4,23.68,t);
        if(shell<0.)discard;
        grazing=sm(2.28,.46,d)*sm(.39,.024,abs(dot(rd,geom)));
        lip=sm(.093,.0,shell);
        N=normalize(N-rd*.31*lip);
        float rim=(.19+.64*sm(-.08,.24,tear+water.x))*exp(-sq((lip-.84)*14.));
        line=rim*mix(vec3(.37,.79,.88),vec3(1.12,.84,.67),pow(sat(dot(rd,lightDir)),18.));
        line+=vec3(.036,.167,.203)*grazing*(.69+.57*tear);
    }
    if(t>24.5 || (t>23.4&&!gl_FrontFacing)) {
        float waterCos=sat(dot(N,rd));
        float k=1.-sq(ior)*(1.-sq(waterCos));
        float aa=clamp(.51*fwidth(k)+2.68*variance,.024,.34);
        float airCos=sqrt(max(.001,k+.19*aa));
        vec3 refr=normalize(ior*rd+(airCos-ior*waterCos)*N);
        float window=sm(-aa,aa,k)*(1.-waterReflectance(airCos,waterCos));
        vec3 sky=skyLight(refr,1.61+4.*aa);
        float ray=pow(sat(dot(refr,lightDir)),138.);
        vec3 reflected=reflect(rd,N);
        vec3 col=vec3(.0007,.009,.021)+vec3(.004,.042,.054)*sm(-.62,.27,reflected.y);
        float path=sm(-.12,.56,refr.y);
        vec3 skylight=sky*vec3(.26,.84,1.08)+vec3(1.97,2.69,2.74)*ray;
        skylight=mix(vec3(.016,.075,.093),skylight,path);
        col=mix(col,skylight,window);
        col=mix(col,vec3(.23,.56,.63),foam);
        frag=vec4(seaFog(col,rd,d)*(1.-.77*grazing)*(1.-.62*lip)+line,1.);
        return;
    }

    float facing=abs(dot(-rd,N));
    vec3 ref=reflect(rd,N);
    float haze=sm(15.,170.,d);
    vec4 projected=mirrorVP*vec4(pos+ref*max(6.,35.-pos.y),1.);
    vec2 uv=projected.xy/max(projected.w,.0001)*.5+.5;
    float blur=sqrt(variance);
    vec3 reflected=textureLod(mirror,uv,.33+blur*14.+haze*1.4).rgb;
    float edge=sm(.50,.42,max(abs(uv.x-.5),abs(uv.y-.5)))*step(0.,projected.w)*sm(-.29,.0,ref.y);
    if(edge<1.) {
        vec3 horizon=vec3(.006,.033,.047);
        if(ref.y>-.13)horizon=mix(horizon,skyLight(ref,2.3),sm(-.13,.31,ref.y));
        reflected=mix(horizon,reflected,edge);
    }
    float fresnel=waterReflectance(facing,sqrt(1.-(1.-sq(facing))/sq(ior)));
    float direct=softSun(pos);
    direct=mix(direct,.55+.45*direct,curl);
    if(t>12. && t<21.5)direct*=penumbra(pos,foam);
    float backlit=pow(sat(dot(rd,lightDir)),9.);
    vec4 bounce=irradiance(pos+geom*.37,N);
    float shade=(.6+.4*sm(.02,.43,rock))*(.56+.44*bounce.a);
    float sky=.5+.5*N.y;
    float scatter=crest*max(0.,.53+.17*wall+.71*tear+.69*water.x)*(.51+.43*sky);
    vec3 depth=vec3(.002,.012,.021)+vec3(.004,.022,.026)*sky;
    float height=sm(.08,10.,pos.y+1.7*tear);
    float sunlightThrough=backlit*(.26+.51*direct)+height*(.31+.4*direct);
    depth+=mix(vec3(.001,.05,.069),vec3(.008,.236,.241),sunlightThrough)*scatter;
    if(wall>0.) {
        float caustic=sm(.18,.012,abs(water.x+water.w*.61));
        float streak=sm(.11,.27,tear-.52*water.x);
        float flare=(.12+.6*height+.25*aeration)*(streak+.36*caustic);
        float lift=sm(.36,.95,N.y*.55+height*.48+water.w+water.x*.42+.32);
        float transmitted=sq(height)*sat(dot(-N,lightDir))*backlit*(.37+.63*direct);
        depth*=1.+wall*(.59*lift-.31);
        depth+=vec3(.084,.31,.19)*wall*transmitted*(.71+lift);
        depth+=vec3(.013,.15,.16)*flare*wall;
        depth+=vec3(.16,.52,.44)*wall*sq(streak*height);
        reflected+=vec3(.43,.68,.88)*wall*(.36+.81*height)*(.28+water.y+caustic*.49);
    }
    depth*=vec3(.58)+min(vec3(.74),bounce.rgb*vec3(1.29,1.06,.84));
    depth+=vec3(.005,.085,.08)*(reef+plunge);
    if(curl>0.){
        float thin=sat(.3*geom.y+.41*sm(2.1,6.,pos.y)+.35+.24*tear);
        float thickness=(1.22-thin)/max(.19,abs(dot(N,lightDir)));
        float through=pow(sat(dot(rd,lightDir)),7.);
        vec3 beam=exp(-thickness*vec3(3.8,.95,.88))*vec3(.043,.618,.55)*through;
        float streak=dot(N-geom,lightDir);
        vec3 tint=vec3(.001,.024,.049)+beam*(.74+1.53*streak+.78*tear);
        depth=mix(depth,tint,curl);
        float close=sm(.44,-.28,geom.y);
        vec3 waterColor=vec3(.018,.058,.094)+beam*.34;
        reflected=mix(reflected,waterColor,curl*(.38+.57*close));
        reflected+=mix(vec3(.122,.234,.303),vec3(.73,.59,.4),through)*(.52+tear)*curl*sm(-.04,.15,streak);
    }
    vec3 color=mix(depth,reflected,fresnel)*shade;
    vec3 halfRay=normalize(lightDir-rd);
    float sunAngle=sat(dot(lightDir,N));
    float sunRough=pow(.00029+.24*variance+.001*haze,.25);
    float sunF=.0204+.9796*pow(1.-sat(dot(lightDir,halfRay)),5.);
    float spec=ggx(max(.02,facing),sunAngle,sat(dot(N,halfRay)),sunRough)*sunAngle*sunF;

    if(swimmer) {
        vec3 transmit=refract(rd,normalize(N*.72+vec3(0.,.28,0.)),1./ior);
        vec3 source=pos+transmit*max(0.,(swimDepth-pos.y)/min(transmit.y,-.11));
        vec4 hit=vp*vec4(source,1.);
        vec2 coord=hit.xy/max(hit.w,.0001)*.5+.5;
        vec4 below=textureLod(transmission,coord,1.);
        float reveal=sm(9.8,10.67,t)*sm(12.71,12.17,t)+sm(21.65,22.68,t)*sm(23.85,23.57,t);
        float shape=below.a*reveal*sm(.012,.48,facing)*sm(6.5,.7,pos.y);
        float shoal=sm(9.9,10.75,t)*sm(11.95,11.68,t)*sm(.38,.93,facing);
        shoal+=sm(21.7,22.58,t)*sm(23.94,23.64,t)*sm(.0,.67,facing);
        color+=vec3(.002,.097,.094)*shoal*(.65+water.y);
        vec3 skin=vec3(.001,.011,.016)+min(below.rgb,vec3(.43))*vec3(.071,.31,.43);
        color=mix(color,mix(skin,reflected,fresnel)*shade,shape*.93);
        foam*=1.-.8*shape;
    }
    color+=warm*min(26.,spec*3.16)*shade*direct;
    vec3 bubbles=bounce.rgb*(.29+.58*sky)+warm*direct*(.22+.89*sat(dot(N,lightDir)))+(aeration+.62*contact)*vec3(.081,.142,.182);
    bubbles*=.82+1.16*tear+.17*lace;
    color=mix(color,bubbles,foam*(.81-.18*curl));
    color*=1.-.43*occlusion.y-.18*occlusion.x;
    if(guideLight()>0.){
        vec3 lamp=guide-pos;
        float r=length(lamp);
        color+=guideLight()*vec3(1.,.47,.05)*(2.6*pow(sat(dot(ref,lamp/r)),62.)+.18)*sm(12.,.1,r);
    }
    if(t>21.06 && t<23.56) {
        vec2 pulse=pos.xz-vec2(5.,0.);
        float ring=length(pulse*vec2(.89,1.))+.68*sin(.88*pulse.y+.34*pulse.x)+.37*pos.y;
        float glow=sm(21.06,21.71,t)*sm(23.09,22.38,t)*exp(-sq((ring-(t-21.)*6.13+tear*4.)*.83));
        color+=vec3(.012,.58,.71)*glow*(.08+foam*(.17+.63*lace)+sm(-.02,.31,water.x));
    }
    color+=flash*(.063+.11*foam)*lightBlue;
    color=air(color,pos,rd,d);
    if(d>142.)color=mix(color,horizonLight(sat(dot(rd,lightDir))),sm(142.,470.,d));
    frag=vec4(color*(1.-.77*grazing)*(1.-.68*lip)+line,1.);
}
