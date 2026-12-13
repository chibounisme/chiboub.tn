uniform sampler2D normalMap,fissures;
in vec4 bounce;
in vec2 tc;
in vec3 point,face;
out vec4 frag;

void main(){
    if(mirrorPass!=0 && point.y<0.)discard;
    vec3 delta=point-eye;
    float d=length(delta);
    // Radial terrain map. RG stores the slope normal in XZ, B measures local convexity.
    vec3 land=texture(normalMap,tc).rgb*2.-1.;
    vec3 slope=normalize(vec3(land.r,sqrt(max(.01,1.-dot(land.rg,land.rg))),land.g));
    vec2 p=vec2(.96*point.x+.29*point.z,point.y-.17*point.z);
    vec2 fold=texture(noiseField,p*vec2(.00076,.00037)).ba-.5;
    vec2 gully=texture(noiseField,p*vec2(.0035,.00131)+.023*fold).ba-.5;
    vec2 st=mat2(.59,-.81,.81,.59)*p*vec2(.013,.0091)+.134*fold+.042*gully;
    vec2 crack=texture(fissures,st).rg*2.-1.;
    vec2 detail=texture(fissures,st.yx*3.47+.112*gully).gr*2.-1.;
    vec2 cut=crack+.59*detail;
    float ridge=land.b+.35*(gully.x+fold.y);
    float tilt=slope.y-.31*ridge+.26*gully.y+.43*cut.x;
    float altitude=point.y+31.*fold.y+21.7*gully.x-18.*ridge+6.*cut.y;
    float trees=sm(.43,.88,tilt)*sm(56.,21.,altitude);
    float ice=sm(79.,92.,altitude)*sm(.859,.966,tilt);
    vec3 granite=vec3(.112,.125,.128)*clamp(.77+.66*gully.x+.64*fold.x+.19*ridge+.94*cut.y,.23,1.87);
    vec3 habitat=mix(granite,vec3(.018,.039,.027)*(.77+.39*cut.x),trees);
    habitat=mix(habitat,vec3(.69,.74,.79),ice);
    vec3 indirect=bounce.rgb+vec3(.128,.198,.268);
    float exposure=clamp(.98+.64*ridge+.59*(slope.y-.73)-.35*slope.x+.24*cut.x,.39,1.51);
    float direct=softSun(point+normalize(face)*.095)*sm(-.16,.08,dot(normalize(face),lightDir));
    vec3 ambient=indirect*exposure+warm*direct*sat(dot(slope,lightDir))*.61;
    frag=vec4(air(habitat*ambient,point,delta/d,d),1.);
}
