uniform vec3 guide;
uniform sampler2D mirror,coast,transmission;
uniform mat4 mirrorVP;
uniform float swimDepth;
uniform bool swimmer;
in vec2 rest;
in vec3 pos,surface;
in float compression;
out vec4 frag;

vec2 ripples(vec2 uv) {
    return texture(noiseField,uv).ba-.5;
}

void main(){
    vec3 delta=pos-eye;
    float d=length(delta);
    vec3 rd=delta/d;
    float wall=sm(1.5,5.4,pos.y)*sm(.98,.39,surface.y);
    vec2 wide=ripples(rest*vec2(.056,.071)-slow*vec2(.034,.06));
    vec2 mid=ripples(rest.yx*vec2(.19,.27)+.015*wide+slow*vec2(-.08,.04));
    vec2 fine=ripples(rest*vec2(.51,.79)+.008*mid+slow*vec2(.089,.152));
    if(wall>0.){
        vec2 face=vec2(.52*pos.x+pos.z,pos.y-3.2*slow);
        wide=mix(wide,ripples(face*vec2(.056,.071)-slow*vec2(.034,.06)),wall);
        mid=mix(mid,ripples(face.yx*vec2(.19,.27)+.015*wide+slow*vec2(-.08,.04)),wall);
        fine=mix(fine,ripples(face*vec2(.51,.79)+.008*mid+slow*vec2(.089,.152)),wall);
    }
    float detail=sm(68.,6.,d);
    vec2 curl=wide*.34+mid*(.24+.18*detail)+fine*.42*detail;
    vec3 N=normalize(surface+vec3(curl.x,-.24*wall*mid.x,curl.y));
    float tear=.47*wide.x+.32*mid.y+.21*fine.x;
    float crest=sm(.52,2.45,pos.y);
    float folds=sm(.35,.86,compression+tear*2.8+.13*crest);
    float foam=.72*folds+wall*sm(-.039,.24,tear);
    vec2 shore=(rest+96.)/vec2(192.,384.);
    float boundary=sm(.5,.44,max(abs(shore.x-.5),abs(shore.y-.5)));
    float rock=texture(coast,shore).r;
    float reef=sm(.61,.025,rock+.064*sin(rock*38.-t*2.7)+tear*1.38)*boundary;
    float plume=breach()*sm(4.+max(0.,slow-12.42)*2.7,1.4,length((pos.xz-vec2(-2.4,0.))*vec2(.77,1.))+tear*7.);
    float crash=sm(20.48,21.18,t)*sm(24.86,22.25,t)*sm(7.31+(t-21.)*3.54,1.4,length((pos.xz-vec2(4.77,0.))*vec2(.59,1.))+tear*7.);
    float shock=sm(19.64,19.89,t)*sm(21.,20.32,t);
    float wake=length(pos.xz-vec2(3.6,.22))-(t-19.69)*3.91;
    foam=sat(foam+reef+plume+crash+shock*exp(-sq((wake+tear*4.)*1.6)))*(.76+.24*sat(1.+fine.y*3.));

    if(t>23.4&&d<.38*sm(23.4,23.68,t)) discard;
    if(t>23.4&&!gl_FrontFacing) {
        float through=sm(.58,.76,dot(N,rd));
        vec3 col=mix(vec3(.004,.027,.047),vec3(.045,.39,.477),through);
        vec3 refr=refract(rd,-N,1.333);
        float shaft=pow(sat(dot(refr,normalize(vec3(.42,.36,-1.)))),64.);
        col+=vec3(.39,.83,.87)*shaft*1.47*through;
        col+=vec3(.48,.87,1.03)*pow(sat(dot(normalize(rd-.48*N.xzy*vec3(1,0,1)),normalize(vec3(.21,.8,-.4)))),38.);
        col=mix(col,vec3(.19,.53,.55),foam);
        frag=vec4(seaFog(col*1.8,rd,d),1.);
        return;
    }
    float facing=sat(dot(-rd,N));
    vec3 ref=reflect(rd,N);
    float haze=sm(18.,180.,d);
    vec4 projected=mirrorVP*vec4(pos+ref*max(6.,35.-pos.y),1.);
    vec2 uv=projected.xy/projected.w*.5+.5;
    vec3 reflected=textureLod(mirror,uv,.64+haze*1.4).rgb;
    float edge=sm(.50,.42,max(abs(uv.x-.5),abs(uv.y-.5)));
    vec3 horizon=mix(vec3(.013,.044,.11),vec3(.11,.23,.41),sat(ref.y));
    reflected=mix(horizon,reflected,edge*step(0.,projected.w));
    float fresnel=.031+.92*pow(1.-facing,5.);
    float specular=pow(sat(dot(ref,lightDir)),mix(1950.,164.,haze));
    float sunset=pow(sat(dot(rd,lightDir)),9.);
    float shade=.49+.51*sm(.02,.56,rock)*boundary+.51*(1.-boundary);
    vec3 depth=vec3(.004,.026,.043)+vec3(.011,.031,.038)*sat(N.y);
    depth+=vec3(.012,.139,.125)*(crest+wall*.29)*(.39+.68*sunset);
    depth+=vec3(.012,.082,.082)*reef;
    vec3 color=mix(depth,reflected,fresnel)*shade;
    color+=warm*specular*(3.1+6.*facing)*shade;

    if(swimmer) {
        vec3 transmit=refract(rd,normalize(N*.72+vec3(0.,.28,0.)),.75);
        vec3 source=pos+transmit*max(0.,(swimDepth-pos.y)/min(transmit.y,-.11));
        vec4 hit=vp*vec4(source,1.);
        vec2 coord=hit.xy/hit.w*.5+.5;
        vec4 below=textureLod(transmission,coord,1.).rgba;
        float reveal=sm(9.8,10.86,t)*sm(12.71,12.17,t)+.58*sm(21.8,22.9,t)*sm(23.75,23.32,t);
        float shape=below.a*reveal*sm(.01,.59,facing)*sm(6.5,.7,pos.y);
        float shoal=sm(9.9,10.75,t)*sm(11.95,11.68,t)*sm(.38,.93,facing);
        color+=vec3(.002,.097,.094)*shoal*(.65+wide.y);
        color=mix(color,vec3(.001,.014,.021)+below.rgb*vec3(.01,.048,.068),shape*.94);
        foam*=1.-.57*shape;
    }
    vec3 bubbles=(vec3(.102,.196,.293)*(.53+.47*N.y)+shade*(sat(dot(N,lightDir))*.43+.088)*warm);
    color=mix(color,bubbles*(.81+.59*tear),foam*.96);
    if(t<5.25){
        vec3 lamp=guide-pos;
        float r=length(lamp);
        color+=vec3(1.,.47,.05)*(2.6*pow(sat(dot(ref,lamp/r)),62.)+.18)*sm(12.,.1,r);
    }
    float surge=sm(7.69,9.45,t)*sm(11.16,10.14,t);
    color+=vec3(.028,.59,.54)*surge*sm(3.,9.,pos.y)*(.24+.5*mid.y+.41*foam);
    float ring=length(pos.xz-vec2(5.,0.));
    float glow=sm(21.06,21.71,t)*sm(23.56,22.52,t)*exp(-sq((ring-(t-21.)*6.55+tear*4.)*.98));
    color+=vec3(.012,.571,.668)*glow*(.32+.5*foam+wide.x);
    color+=flash*(.063+.11*foam)*lightBlue;
    frag=vec4(air(color,pos,rd,d),1.);
}
