uniform sampler2D pigment, relief, capture, inlay;
uniform highp sampler3D grain;
uniform vec3 sun, corneaRay;

uniform bool underwater;

in vec3 world, rest, geometric, panel;
in vec4 axis;
in vec2 tex;
in float cavity;
out vec4 frag;

const float pi = 3.14159265;
const vec3 solar = vec3(1.78, 1.81, 2.36);

float fifth(float x) {
    float xx = x*x;
    return xx*xx*x;
}

float ggx(float nv, float nl, float nh, float rough) {
    float a2 = rough*rough*rough*rough;
    float nd = nh*nh*(a2-1.) + 1.;
    float g = nl * sqrt(nv*nv*(1.-a2) + a2) + nv * sqrt(nl*nl*(1.-a2) + a2);
    return a2 / max(.00000015, 2.*pi*nd*nd*g);
}

vec3 environment(vec3 r, float rough, float ambient) {
    float lat = asin(clamp(r.y,-.9999,.9999));
    vec2 coord = vec2(atan(r.x,-r.z) / (2.*pi) + .5662, .5 - max(0.,lat) * .211);
    vec3 cloud = textureLod(capture,coord + t*vec2(.00032,.00023)*smoothstep(0.,.3,lat),
                            1.3 + 17.*rough*rough).rgb;
    cloud=7.2*cloud*cloud;
    float rim = exp(-abs(r.y)*3.4);
    float lum = dot(cloud,vec3(.23,.71,.06));
    vec3 sea = mix(vec3(.036,.11,.175), vec3(.31,.53,.68), rim);
    vec3 sky = vec3(.21,.53,.88) * (cloud*.27 + .41*lum*lum);
    float line = smoothstep(-.13-rough*.36,.15+rough*.34,r.y);
    vec3 color = mix(sea, sky, line);
    float rs = clamp(dot(r,sun),0.,1.);
    color += vec3(.43,.59,.84) * (1.2*pow(rs,8.) + 2.42*pow(rs,80.)) * ambient;
    return color;
}

float square(float x) {
    return x*x;
}

float stripe(float x, float width) {
    float aa=.56*fwidth(x);
    return 1.-smoothstep(width*.62-aa,width+aa,abs(x));
}

vec3 celestial(vec3 col, vec3 p, vec3 n, float edge, float grainTone) {
    float angle=atan(p.y,max(.0001,abs(p.z)));
    vec2 mantle=vec2((p.x+7.2)/14.4,clamp(.25+.5*angle/pi,.002,.498));
    vec2 foil=vec2((panel.x+.025)*.5/1.05,.5+(panel.y+.075)*.5/1.15);
    foil.x+=panel.z<0. ? .5:0.;
    float limb=abs(panel.z);
    vec4 design=mix(texture(inlay,mantle),texture(inlay,foil),limb);
    vec4 fringe=mix(textureLod(inlay,mantle,4.3),textureLod(inlay,foil,5.1),limb);
    float body=smoothstep(-6.24,-5.48,p.x)*(1.-smoothstep(6.66,7.,p.x));
    float eyeSpace=length((p.xy-vec2(3.799,.276))*vec2(1.,1.14));
    float mask=max(body,limb)*smoothstep(.18,.45,eyeSpace)*step(-.5,tex.x);
    vec3 pattern=design.rgb*mask;
    float close=1.-smoothstep(2.7,8.6,length(eye-world));
    vec4 ore=texture(grain,p*3.19);
    vec4 flakes=texture(grain,p*10.14);
    vec4 relief=mix(textureLod(inlay,mantle,1.36),textureLod(inlay,foil,2.4),limb);
    float height=.0047*relief.r+.00046*flakes.y+.00084*ore.z;
    vec2 slope=vec2(dFdx(height),dFdy(height))/max(vec2(.0001),vec2(length(dFdx(world)),length(dFdy(world))));
    vec3 face=normalize(vec3(-slope,.87));
    float reflection=pow(max(0.,dot(face,normalize(vec3(-.29,.47,.74)))),9.);
    float leaf=close*(.26*ore.r+.43*flakes.b+.34*reflection-.59);
    pattern.r*=1.+leaf;
    float rise=12.69+.14*(6.98-p.x)+.37*limb*panel.x;
    float ignition=smoothstep(rise-.09,rise+.94,t);
    float zenith=smoothstep(13.1,16.93,t)*(1.-smoothstep(17.55,20.75,t));
    float wave=t-17.16-abs(p.x-3.8)*.125-.24*limb*panel.x;
    float pulse=exp(-7.8*wave*wave);
    float swell=sin(p.x*.89+angle*.62+t*2.13+limb*panel.x*3.);
    float strength=(.15+ignition*.85)*(.77+.3*zenith+.46*pulse+.08*swell);
    float umber=.23+.72*grainTone+.46*edge+.14*max(0.,n.y);
    vec3 shell=vec3(.011,.049,.092) + col*vec3(.25,.44,.73);
    shell+=vec3(.008,.147,.281)*panel.x*panel.x*strength;
    col=mix(col,shell,limb*.82);
    col*=1.-.52*max(design.r,design.g)*mask;
    vec3 brass=vec3(1.,.505,.126);
    vec3 cyan=vec3(.032,1.04,1.51);
    vec3 molten=vec3(1.58,.69,.137) + vec3(.82,.78,.54)*smoothstep(.62,.94,grainTone);
    vec3 emission=pattern.r*molten*(.36+umber*.62)+pattern.g*cyan*(.42+limb*.36);
    emission+=pattern.b*vec3(4.64,4.66,3.28)*(1.+pulse+.21*swell+.13*sin(4.*t+12.*angle+p.x*2.13));
    emission+=fringe.rgb.b*vec3(2.21,1.56,.58)*mask;
    emission+=fringe.g*cyan*.59*mask;
    col=mix(col,brass*umber*.48,pattern.r*.74);
    float belly=(1.-smoothstep(-.82,-.34,angle))*smoothstep(-.74,1.97,p.x)*(1.-limb);
    float pleat=(1.571+angle)*(5.81+.81*smoothstep(3.8,6.8,p.x))+.29*sin(p.x*.76);
    float grooves=stripe(cos(pi*pleat),.21);
    float brightEdge=stripe(cos(pi*(pleat+.113)),.109);
    col*=1.-.54*belly*grooves;
    emission+=belly*(grooves*cyan*.24+brightEdge*brass*.58);
    return col+emission*strength*(underwater?1.09:1.);
}

vec3 cornea(vec3 col,vec3 p,float grainTone) {
    vec2 coord=vec2((p.x-3.799)/.114,(p.y-.276)/.092);
    coord.y-=.132*coord.x;
    float side=smoothstep(1.,1.17,abs(p.z));
    float socket=length(coord);
    float radius=length(coord*vec2(1.,1.02+.112*coord.x*coord.x));
    float outer=1.-smoothstep(2.55,3.42,socket);
    float glow=smoothstep(13.21,15.15,t);
    float blink=smoothstep(16.71,16.96,t)*(1.-smoothstep(16.963,17.31,t));
    float open=1.-.995*blink;
    float arc=atan(coord.y,coord.x);
    vec2 lid=coord;
    lid.y+=blink*(.27-.26*coord.x*coord.x)+.071*coord.x*coord.x;
    float seam=lid.y;
    lid.y*=1.+.20*coord.x*coord.x;
    float rim=length(vec2(lid.x,lid.y/max(.022,open)));
    float aa=max(.005,.62*fwidth(seam));
    float signedDist=(rim-1.)*max(.022,open);
    float aperture=1.-smoothstep(-.018-aa,.002+aa,signedDist);
    aperture*=smoothstep(.006,.055,open);
    float awoken=smoothstep(16.983,17.27,t);
    float flare=sin(awoken*pi);
    vec2 eye=clamp(corneaRay.xy,vec2(-.36),vec2(.36));
    vec2 gaze=vec2(.096-.19*awoken,-.066+.113*awoken)+eye*.094;
    vec2 irisPos=(coord-gaze)*vec2(.987,.935);
    float r=length(irisPos);
    float angle=atan(irisPos.y,irisPos.x);
    vec2 dir=vec2(cos(angle),sin(angle));
    vec4 fiber=texture(grain,vec3(dir*.37,r*.049));
    vec4 dust=texture(grain,vec3(dir*.971,r*.18));
    vec4 plate=texture(grain,p*4.56);
    vec4 grit=texture(grain,p*14.6);
    float pupil=.511-.099*smoothstep(17.15,17.46,t)+.018*sin(4.22*t);
    float inner=length(irisPos*vec2(.961,1.042));
    float pupilEdge=smoothstep(pupil-.011,pupil+.013,inner);
    float rings=sin(122.*r+6.*dust.b+3.6*fiber.x);
    float filaments=sin(90.*angle+8.8*fiber.w+3.9*dust.x+.58*rings);
    float threads=sin(213.*angle+1.9*fiber.y+2.6*filaments+8.*r);
    float lobes=.315+.19*cos(24.*angle+8.*r+fiber.z)+.116*filaments+.069*threads+.46*fiber.g;
    float radiance=(.13+.87*glow)*(1.+.63*flare)*(1.-smoothstep(.64,.986,r+.07*dust.y));
    float shade=1.-.73*smoothstep(.095,.88,lid.y/max(.14,open));
    vec3 color=mix(vec3(.004,.041,.136),vec3(.033,1.11,1.03),smoothstep(.26,.96,lobes));
    color+=vec3(.27,.67,.52)*max(0.,filaments)*dust.z;
    color*=shade*(.34+.85*lobes)*radiance;
    float corona=exp(-square((r-.734+.073*fiber.y)*12.));
    color+=vec3(.016,.48,.53)*corona*max(.01,threads)*dust.y;
    float flame=exp(-square((inner-pupil-.032*fiber.g)*12.));
    color+=vec3(.06,.75,.66)*flame*dust.z;
    color+=vec3(1.85,.67,.086)*exp(-square((inner-pupil-.032*fiber.g)*69.))*(.27+.73*fiber.r);
    color+=vec3(1.55,.72,.11)*pow(max(.0,.54*grit.x+.46*dust.y),11.)*smoothstep(.49,.75,lobes);
    color=mix(vec3(.00044,.0017,.005),color,pupilEdge);
    color*=mix(.08,1.,smoothstep(.02,.28,1.-rim));
    vec2 cap=coord*vec2(.91,.84)-eye*.41;
    float ridge=cap.y+.055*sin(9.*cap.x)+.027*cos(17.5*cap.x)+.017*sin(31.*cap.x)-.196;
    float sky=smoothstep(-.013,.014,ridge);
    float horizon=exp(-square(21.*ridge));
    color+=sky*vec3(.018,.054,.118)+horizon*vec3(.047,.032,.026);
    float curtain=exp(-square(6.31*(cap.y-.29-.061*sin(cap.x*5.8))));
    color+=curtain*sky*vec3(.008,.155,.155)*(.31+.69*plate.z);
    vec2 key=cap-vec2(-.224,.268);
    vec2 rimKey=key+vec2(.11,.079);
    float hotspot=exp(-square(length(key)*21.8));
    float twin=exp(-square(length(rimKey)*49.));
    float line=exp(-square((cap.y-.55+.27*cap.x*cap.x)*54.)-square((cap.x+.21)*3.24));
    color+=vec3(4.91,5.66,5.91)*(hotspot+.44*twin+.041*line*sky);
    color+=vec3(.071,.111,.18)*exp(-square(length(key)*6.14));
    vec2 moon=cap-vec2(.117,.258);
    float moonlight=(1.-smoothstep(.118,.13,length(moon)))*smoothstep(-.132,.099,moon.x);
    float ring=length(vec2(moon.x,3.06*(moon.y-.24*moon.x)));
    float girdle=exp(-square((ring-.228)*42.))*smoothstep(.138,.23,abs(moon.x)+.075);
    color+=sky*(moonlight*vec3(.079,.124,.22)+girdle*vec3(.158,.109,.057));
    float moisture=exp(-square(68.*(rim-.944)))*smoothstep(.01,.41,-lid.y);
    color+=vec3(.51,.83,.92)*moisture*(.21+.79*plate.x);

    vec4 rind=texture(grain,p*.68);
    vec4 pores=texture(grain,p*8.86);
    float fold=length(vec2(coord.x,coord.y*1.13));
    float wave=sin(6.*arc+1.57*plate.r);
    float grooves=sin(16.7*fold+.46*wave+grainTone*3.8+2.61*rind.r);
    grooves*=smoothstep(.72,1.11,radius)*(.41+.47*rind.b);
    grooves+=.2*sin(31.*radius+1.84*rind.z+3.*arc)*smoothstep(1.65,2.8,radius);
    float ridgeR=radius+.034*sin(4.*arc+.74)+.014*sin(7.*arc+.12)+.005*(plate.w-.5);
    float strength=pow(smoothstep(.08,.54,abs(sin(arc*2.0+.47))),.68);
    float band=stripe(ridgeR-1.5,.038)*(.16+.84*strength);
    float rimlet=stripe(ridgeR-1.73-.083*sin(arc*3.),.015)*smoothstep(.0,.72,abs(cos(arc+.42)));
    float link=stripe(ridgeR-1.62,.013)*smoothstep(-.7,.7,sin(4.*arc-1.2));
    float lidRange=1.-smoothstep(.965,1.24,abs(coord.x));
    float seamRidge=exp(-square((signedDist-.131)*9.4))*lidRange;
    float foldShade=exp(-square((signedDist-.038)*28.))*lidRange;
    float brow=exp(-square((fold-1.38)*3.4));
    float metal=band+.71*rimlet;
    float height=.211*seamRidge+.158*brow+.028*grooves+.037*metal+.012*plate.g+.004*grit.b+.014*rind.r;
    vec2 derivatives=vec2(dFdx(height),dFdy(height))/max(vec2(.00001),vec2(length(dFdx(coord)),length(dFdy(coord))));
    vec3 raised=normalize(vec3(-derivatives,.96));
    vec3 beam=normalize(vec3(-.35,.58,.82));
    float sheen=max(0.,dot(raised,beam));
    float spec=pow(sheen,37.)*(.25+.75*grit.g);
    vec3 gilt=vec3(1.38,.59,.081)*(.16+.44*grainTone+.32*sheen+.84*spec);
    vec3 socketColor=col*(.68+.13*grooves+.21*plate.x+.13*grit.y);
    socketColor+=vec3(.008,.018,.043)*(.14+.66*sheen+.68*grainTone);
    socketColor*=.31+.86*sheen;
    socketColor+=vec3(.046,.11,.176)*spec*(.44+2.39*seamRidge);
    socketColor*=1.-.72*foldShade;
    socketColor+=gilt*(metal+.082*link);
    socketColor+=vec3(.012,.38,.54)*link*glow;
    socketColor+=vec3(.004,.057,.078)*exp(-square((radius-.99)*2.96))*glow*open;
    socketColor+=vec3(.113,.271,.342)*exp(-square((signedDist-.072)*47.))*smoothstep(.0,.39,-seam)*plate.x;
    socketColor+=vec3(.012,.22,.34)*exp(-square(seam*19.))*blink*(1.-smoothstep(.5,1.,abs(coord.x)));
    float enamel=smoothstep(.65,.85,pores.x*.71+.29*plate.w);
    socketColor+=enamel*pow(sheen,8.)*vec3(.146,.231,.367)*(.22+.78*rind.b);
    float notch=sin(arc*5.+.64);
    float studs=exp(-square((ridgeR-1.82)*22.)-square(notch*6.));
    socketColor+=studs*glow*vec3(.071,.61,.73)*smoothstep(.28,.86,abs(sin(arc*2.)));
    color=mix(socketColor,color,aperture);
    return mix(col,color,side*outer);
}

void main() {
    if(mirrorPass==1&&world.y<0.)discard;
    vec3 v = normalize(eye - world);
    vec3 geom = normalize(geometric);
    vec3 tanAxis = axis.xyz - geom * dot(geom,axis.xyz);
    tanAxis *= inversesqrt(max(1e-10, dot(tanAxis,tanAxis)));
    vec3 b = cross(geom, tanAxis) * sign(axis.w);
    vec3 encoded = texture(pigment, tex).rgb;
    vec3 mapped = texture(relief, tex).xyz*2.-1.;
    float dry = .73;
    vec3 p = rest;

    vec3 q = vec3(.79*p.x+.26*p.y-.55*p.z, -.57*p.x+.64*p.y-.51*p.z, .22*p.x+.72*p.y+.65*p.z);
    vec4 broad = texture(grain,q*.023);
    vec4 large = texture(grain, q*.081);
    vec4 mid = texture(grain, q*.22);
    vec4 fine = texture(grain, q*.63);
    vec4 pore = texture(grain, q*1.77);
    vec3 drainage = vec3(p.x-.51*p.y, p.y+.51*p.x, p.z);
    float elapsed = t-15.;
    float flow = -.019 * elapsed + .047 * max(elapsed-3.8, 0.);
    drainage.x += .019 * (broad.x-.5) + .045 * (large.z-.5);
    drainage.z += .038 * (large.y-.5);
    vec4 film = texture(grain, drainage*vec3(.64,.045,.68) + vec3(.005*large.x, flow, .007*large.y));
    vec4 rivulet = texture(grain,drainage*vec3(.21,.03,.25) + vec3(.01*broad.x, flow*.39, .0));
    float trail = smoothstep(.59,.82,film.x*.68 + rivulet.w*.32);
    float wet = underwater ? .0 : .56 + .33*trail + .11*fine.b;
    float dapple = .55*broad.g + .3*large.r + .15*mid.r;
    vec2 detail = (mid.xy-.5)*.073 + (fine.xy-.5)*.093 + (pore.xy-.5)*.17;
    detail += (film.yz-.5) * (.064+.29*trail) * wet;
    vec2 perturb = mapped.xy * mix(.87,.61,wet) + detail;
    vec3 n = normalize(geom + tanAxis*perturb.x + b*perturb.y);

    float pale = smoothstep(.43,.91,dot(encoded, vec3(.24,.68,.08)));
    float ventral = 1.-smoothstep(-.17,.35,p.y + .19*(large.b-.5));
    float chalk = pale * (.27 + .73 * ventral);
    float freckle = smoothstep(.64,.81,.26*large.r+.28*mid.b+.46*fine.w);
    vec3 base = vec3(.027,.042,.056) + pow(encoded,vec3(2.2)) * .38;
    base *= .41 + .71*dapple + .25*fine.z + .19*mid.x;
    base += vec3(.24,.25,.25) * freckle;
    base = mix(base, vec3(.55,.525,.504)*(.56+.49*dapple+.36*fine.b), chalk);
    float rough = clamp(.277 + 1.24*(dry-.735) + .11*(large.a-.5) - .12*trail, .112, .39);

    float lens = (1.-smoothstep(.096,.142,length(p.xy-vec2(3.799,.276))))*smoothstep(.95,1.15,abs(p.z));
    n = normalize(mix(n,geom,lens));
    float variance = dot(dFdx(n),dFdx(n)) + dot(dFdy(n),dFdy(n));
    rough = sqrt(rough*rough + min(.058,.26*variance));

    vec3 h = normalize(v + sun);
    float nv = clamp(dot(n,v), .017,1.);
    float nh = clamp(dot(n,h), 0.,1.);
    float nl = clamp(dot(n,sun), 0.,1.);
    float vh = clamp(dot(v,h), 0.,1.);
    float ao = clamp(cavity,.12,1.);
    float visible = smoothstep(-.12,.10,dot(geom,sun));
    float wrap = clamp(.51+.49*n.y,0.,1.);
    vec3 ambient = mix(vec3(.034,.101,.184), vec3(.215,.384,.64), wrap);
    vec3 key = solar;
    if (underwater) {
        vec3 water = world + sun * (-world.y/sun.y);
        vec3 flicker = texture(grain,water*.021+vec3(.012,t*.017,.04)).rgb;
        float focus = 1.-smoothstep(.03,.16,abs(flicker.r+.17*flicker.g-.56));
        key *= vec3(.16,.61,.76) * (.67 + .52*focus);
        ambient *= vec3(.55,.98,1.08);
    }
    vec3 reflected = reflect(-v,n);
    float f0 = underwater ? .008 : .027;
    float fresnel = f0 + (.87 - f0) * fifth(1.-nv);
    float sunF = f0 + (.985 - f0) * fifth(1.-vh);
    vec3 radiance = environment(reflected,rough,visible);
    if (underwater) radiance *= vec3(.1,.31,.39);
    float skin = ggx(nv,nl,nh,.51);
    float water = ggx(nv,nl,nh,rough);
    float spec = sunF * mix(skin,water,wet+.05);
    vec3 col = base * ambient * ao * (1.-fresnel);
    col += key * visible * nl * (base * (1.-sunF)/pi + spec) * sqrt(ao);
    col += radiance * fresnel * mix(.64,1.13,wet) * ao;

    float blue = max(0.,dot(reflected,normalize(vec3(-.68,.62,.41))));
    float sheen = pow(blue,7.) * (.35+large.b + trail*1.6);
    float edge = pow(1.-clamp(dot(geom,v),.0,1.),2.3);
    float scatter = (.42+.58*wrap)*edge*ao;
    float bead = smoothstep(.56,.8, .53*fine.r+.31*film.z+.16*mid.b);
    float line = .43*trail + .69*bead + 1.75*trail*bead;
    vec3 cool = vec3(.034,.058,.082);
    col += cool * (sheen + line*(.13+wrap*.65)) * ao * wet * (1.-.92*lens);
    col += vec3(.07,.113,.168) * scatter;
    col += vec3(.146,.077,.047) * scatter * max(0., dot(-v,sun));
    float tone=.23*large.r+.36*fine.z+.41*mid.y;
    col=celestial(col,p,n,edge,tone);
    if (abs(p.x-3.799)<.46 && abs(p.y-.276)<.39) col=cornea(col,p,tone);
    float dist = length(eye-world);
    float haze = min(.037, max(0.,dist-10.) * .0015);
    col = mix(col,vec3(.073,.184,.37),haze);
    if (underwater) {
        col*=mix(.76,1.13,chalk);
        col+=vec3(.011,.124,.186)*(.045+pow(max(0.,n.y),2.));
        col+=vec3(.058,.254,.32)*edge*(.25+.75*wrap);
        col = mix(col,vec3(.011,.16,.22),1.-exp(-dist*.0055));
    }
    frag = vec4(clamp(col,vec3(0.),vec3(15.)),1.);
}
