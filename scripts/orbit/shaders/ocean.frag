uniform vec3 guide;
uniform sampler2D mirror,coast,transmission;
uniform mat4 mirrorVP;
uniform float swimDepth;
uniform bool swimmer;
in vec2 rippleUV;
in vec3 pos,surface;
in float compression,aeration;
in vec2 occlusion;
out vec4 frag;

const float ior=1.333;
float waterReflectance(float airCos,float waterCos) {
    vec2 a=vec2(ior,1.)*airCos;
    vec2 w=vec2(1.,ior)*waterCos;
    vec2 r=(a-w)/(a+w);
    return .5*dot(r,r);
}

vec2 ripple(vec2 p,vec2 scale,vec2 drift,vec2 dx,vec2 dy) {
    return textureGrad(noiseField,p*scale+drift,scale*dx,scale*dy).ba-.5;
}

vec4 ripples(vec2 p,vec2 dx,vec2 dy) {
    vec2 wide=ripple(p,vec2(.017,.037),-vec2(.017,.048)*slow,dx,dy);
    vec2 mid=ripple(p.yx,vec2(.138,.082),wide*.043-vec2(.119,-.021)*slow,dx.yx,dy.yx);
    vec2 fine=ripple(p,vec2(.27,.46),mid*.047-vec2(-.058,.21)*slow,dx,dy);
    return vec4(.42*wide+.39*mid+.34*fine,.66*wide.x+.34*mid.x,.47*mid.y+.53*fine.y);
}

void main(){
    vec3 delta=pos-eye;
    float d=length(delta);
    vec3 rd=delta/d;
    vec3 geom=normalize(surface);
    float wall=sm(.89,.48,abs(geom.y));
    vec2 du=dFdx(rippleUV),dv=dFdy(rippleUV);
    vec4 water=vec4(0.);
    if(wall<1.)water=ripples(rippleUV,du,dv);
    vec3 dx=dFdx(pos),dy=dFdy(pos);
    vec3 slope=vec3(water.x,0.,water.y);
    if(wall>0.){
        float plane=sm(.08,.92,sq(geom.x)/(1.-sq(geom.y)));
        vec2 warp=vec2(1.83,.51);
        vec2 flow=vec2(.19,3.8)*slow;
        vec4 a=vec4(0.),b=vec4(0.);
        if(plane>0.)a=ripples((pos.zy-flow)*warp,dx.zy*warp,dy.zy*warp);
        if(plane<1.)b=ripples((pos.xy-flow)*warp,dx.xy*warp,dy.xy*warp);
        slope=mix(slope,mix(vec3(b.xy,0.),vec3(0.,a.yx),plane),wall);
        water=mix(water,mix(b,a,plane),wall);
    }
    vec3 N=normalize(geom+slope*(.92+.57*wall));
    float tear=water.z+.67*water.w;
    float crest=sm(.23,2.08,pos.y+1.5*tear);
    float breaks=sm(.29,.7,compression+.72*tear+.07*crest);
    float froth=sm(.11,.92,aeration+tear*1.78+water.w*.71)*sm(0.,.48,aeration);
    float foam=.77*breaks*sq(1.-wall)+.86*froth;
    foam+=wall*crest*sm(.167,.28,water.w+.36*water.z);

    vec2 shore=(pos.xz+96.)/vec2(192.,384.);
    float boundary=sm(.5,.47,max(abs(shore.x-.5),abs(shore.y-.5)));
    // Shore distances at -1, 0 and +1 m, each covering the nearest 5 m of water.
    vec3 banks=texture(coast,shore).rgb;
    float rock=mix(1.,mix(banks.g,pos.y<0.?banks.r:banks.b,sat(abs(pos.y))),boundary);
    float contact=sm(.192,.025,rock+.36*water.z+.21*water.x+.12*water.w);
    float reef=sm(.61,.071,rock+.032*sin(rock*26.-slow*3.1)+.91*tear);
    foam+=contact*(.41+.35*crest+.21*breaks)+reef*(.06+.71*sm(-.082,.104,water.w-water.z));
    if(t>12.05 && t<15.7) {
        float plume=breach()*sm(4.+max(0.,slow-12.42)*2.7,1.4,length((pos.xz-vec2(-2.4,0.))*vec2(.77,1.))+tear*6.);
        foam+=plume*(.59+.32*sm(-.06,.09,water.w));
    }
    if(t>19.64 && t<24.86) {
        float crash=sm(20.48,21.18,t)*sm(24.86,22.25,t)*sm(7.31+max(-.52,t-21.)*3.54,1.4,length((pos.xz-vec2(4.77,0.))*vec2(.59,1.))+tear*6.);
        float wake=length(pos.xz-vec2(3.6,.22))-(t-19.69)*3.91;
        float shock=sm(19.64,19.89,t)*sm(21.,20.32,t)*exp(-sq((wake+tear*3.)*1.6));
        foam+=(crash+shock)*(.58+.37*sm(-.06,.09,water.w));
    }
    float lace=sm(.058,.009,abs(water.w-.63*water.z));
    foam=sat(foam*(.87+water.w*2.3+.42*lace));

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
        vec3 col=vec3(.002,.015,.024);
        vec3 refr=refract(rd,-N,ior);
        float airCos=dot(N,refr),waterCos=dot(N,rd);
        if(airCos>0.&&waterCos>0.) {
            float window=1.-waterReflectance(airCos,waterCos);
            vec3 sky=skyLight(refr,1.92);
            float ray=pow(sat(dot(refr,lightDir)),148.);
            col=mix(col,vec3(.023,.14,.17)+sky*vec3(.47,1.54,1.92)+vec3(1.32,2.08,2.41)*ray,window);
        }
        col=mix(col,vec3(.23,.56,.63),foam);
        frag=vec4(seaFog(col,rd,d)*(1.-.77*grazing)*(1.-.62*lip)+line,1.);
        return;
    }

    float facing=sat(dot(-rd,N));
    vec3 ref=reflect(rd,N);
    float haze=sm(15.,170.,d);
    vec4 projected=mirrorVP*vec4(pos+ref*max(6.,35.-pos.y),1.);
    vec2 uv=projected.xy/max(projected.w,.0001)*.5+.5;
    vec3 reflected=textureLod(mirror,uv,.46+haze*1.4).rgb;
    float edge=sm(.50,.42,max(abs(uv.x-.5),abs(uv.y-.5)))*step(0.,projected.w)*sm(-.29,.0,ref.y);
    if(edge<1.) {
        vec3 horizon=vec3(.006,.033,.047);
        if(ref.y>-.13)horizon=mix(horizon,skyLight(ref,2.3),sm(-.13,.31,ref.y));
        reflected=mix(horizon,reflected,edge);
    }
    float fresnel=waterReflectance(facing,sqrt(1.-(1.-sq(facing))/sq(ior)));
    float direct=sunlight(pos)*(1.-occlusion.x);
    float backlit=pow(sat(dot(rd,lightDir)),9.);
    float shade=.56+.44*sm(.02,.43,rock);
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
    depth+=vec3(.005,.085,.08)*reef;
    vec3 color=mix(depth,reflected,fresnel)*shade;
    float spec=pow(sat(dot(ref,lightDir)),mix(1450.,125.,haze));

    if(swimmer) {
        vec3 transmit=refract(rd,normalize(N*.72+vec3(0.,.28,0.)),1./ior);
        vec3 source=pos+transmit*max(0.,(swimDepth-pos.y)/min(transmit.y,-.11));
        vec4 hit=vp*vec4(source,1.);
        vec2 coord=hit.xy/max(hit.w,.0001)*.5+.5;
        vec4 below=textureLod(transmission,coord,1.);
        float reveal=sm(9.8,10.86,t)*sm(12.71,12.17,t)+.58*sm(21.8,22.9,t)*sm(23.75,23.32,t);
        float shape=below.a*reveal*sm(.01,.59,facing)*sm(6.5,.7,pos.y);
        float shoal=sm(9.9,10.75,t)*sm(11.95,11.68,t)*sm(.38,.93,facing);
        color+=vec3(.002,.097,.094)*shoal*(.65+water.y);
        vec3 skin=vec3(.001,.011,.016)+min(below.rgb,vec3(.43))*vec3(.071,.31,.43);
        color=mix(color,mix(skin,reflected,fresnel)*shade,shape*.93);
        foam*=1.-.57*shape;
    }
    color+=warm*spec*(3.32+4.6*facing)*shade*direct;
    vec3 bubbles=vec3(.21,.32,.45)*(.34+.66*sky)+warm*direct*(.22+.89*sat(dot(N,lightDir)))+(aeration+.62*contact)*vec3(.081,.142,.182);
    color=mix(color,bubbles*(.83+1.22*tear),foam*.82);
    color*=1.-.43*occlusion.y-.18*occlusion.x;
    if(t<5.25){
        vec3 lamp=guide-pos;
        float r=length(lamp);
        color+=vec3(1.,.47,.05)*(2.6*pow(sat(dot(ref,lamp/r)),62.)+.18)*sm(12.,.1,r);
    }
    if(t>21.06 && t<23.56) {
        vec2 pulse=pos.xz-vec2(5.,0.);
        float ring=length(pulse*vec2(.89,1.))+.68*sin(.88*pulse.y+.34*pulse.x)+.37*pos.y;
        float glow=sm(21.06,21.71,t)*sm(23.56,22.52,t)*exp(-sq((ring-(t-21.)*6.13+tear*4.)*.83));
        color+=vec3(.012,.58,.71)*glow*(.08+foam*(.17+.63*lace)+sm(-.02,.31,water.x));
    }
    color+=flash*(.063+.11*foam)*lightBlue;
    color=air(color,pos,rd,d);
    if(d>142.)color=mix(color,horizonLight(sat(dot(rd,lightDir))),sm(142.,470.,d));
    frag=vec4(color*(1.-.77*grazing)*(1.-.68*lip)+line,1.);
}
