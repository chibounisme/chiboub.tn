in vec2 uv;
out vec4 color;
uniform sampler2D sceneMap,scattering;
uniform float paperWhite,grainFrame;
const vec4 stops=vec4(-.5,.5,-.5,.35);

vec3 localLight(float z){
    vec2 size=vec2(textureSize(scattering,0));
    vec2 cell=uv*size-.5;
    vec2 f=fract(cell);
    vec2 p=(floor(cell)+.5)/size;
    vec4 a=textureLod(scattering,p,0.);
    vec4 b=textureLodOffset(scattering,p,0.,ivec2(1,0));
    vec4 c=textureLodOffset(scattering,p,0.,ivec2(0,1));
    vec4 d=textureLodOffset(scattering,p,0.,ivec2(1,1));
    vec4 w=vec4(1.-f.x,f.x,1.-f.x,f.x)*vec4(1.-f.y,1.-f.y,f.y,f.y);
    vec4 diff=vec4(a.a,b.a,c.a,d.a)-z;
    w/=1.+diff*diff*4400.;
    // A thin silhouette may have no matching depth at half resolution.
    return (a.rgb*w.x+b.rgb*w.y+c.rgb*w.z+d.rgb*w.w)/max(.1,dot(w,vec4(1.)));
}

#ifdef PACKED
vec3 deband(sampler2D image,vec3 center,vec2 offset){
    vec3 a=textureLod(image,uv+offset,0.).rgb-center;
    vec3 b=textureLod(image,uv-offset,0.).rgb-center;
    vec3 steps=255.*max(abs(a),abs(b));
    return center+clamp(.5*(a+b),-.5/255.,.5/255.)*(1.-smoothstep(vec3(1.),vec3(2.),steps));
}
#endif

uniform sampler2D mirror;
uniform bool reduced;

vec3 shutter(vec4 center){
    vec2 pixels=vec2(textureSize(sceneMap,0));
    vec4 v=textureLod(mirror,uv,0.);
    // At the silhouette, pull nearby motion from the premultiplied mip chain.
    if(v.a<.4)v=textureLod(mirror,uv,clamp(log2(min(pixels.x,pixels.y)/150.),1.,5.));
    if(v.a<.02)return center.rgb;
    v.rgb/=v.a;
    v.xy=(v.xy-.5)/8.;
    if(v.b>center.a+.012)return center.rgb;
    float travel=length(v.xy*pixels);
    if(travel<.65)return center.rgb;
    float edge=sm(.018,.005,abs(v.b-center.a));
    vec3 sum=center.rgb;
    for(int i=-5;i<=5;i++){
        if(i==0)continue;
        vec4 tap=textureLod(sceneMap,uv+v.xy*(float(i)/11.),0.);
        float weight=sm(.029,.011,abs(tap.a-v.b));
        weight=max(weight,edge*sm(-.019,-.006,tap.a-v.b));
        sum+=mix(center.rgb,tap.rgb,weight);
    }
    return mix(center.rgb,sum/11.,sm(.65,1.9,travel));
}

vec3 develop(){
    vec4 scene=textureLod(sceneMap,uv,0.);
    if(shot==3&&!reduced)scene.rgb=shutter(scene);
    vec3 light=localLight(scene.a);
    vec2 size=vec2(textureSize(sceneMap,0));
    float span=min(size.x,size.y);
#ifdef PACKED
    vec2 offset=(textureLod(noiseField,gl_FragCoord.xy/256.,0.).rg-.5)*(.08*span)/size;
    scene.rgb=deband(sceneMap,scene.rgb,offset);
    light=deband(scattering,light,offset);
#endif
    vec3 col=scene.rgb*(1.-light.z/(1.+2.*lum(scene.rgb)));
    col+=vec3(.8,.4,.16)*light.x+vec3(.31,.85,1.)*light.y;

    float level=log2(span/360.);
    vec3 core=textureLod(sceneMap,uv,level).rgb;
    vec3 bloom=.48*core+.28*textureLod(sceneMap,uv,level+1.5).rgb
               +.16*textureLod(sceneMap,uv,level+3.).rgb+.08*textureLod(sceneMap,uv,level+4.5).rgb;
    col=mix(col,bloom,.04);
    float halo=max(0.,core.r-scene.r)*sm(.5,1.5,core.r);
    col+=vec3(.016,.003,.0005)*halo/(1.+halo);

#ifdef PACKED
    // In RGBA8 the red and green channels of sunlight clip before the blue.
    if(shot!=3){
        float white=min(scene.r,min(scene.g,scene.b));
        col.rg+=vec2(.8,.12)*pow(scene.rg,vec2(6.))*sq(scene.g);
        col+=(9.*warm-1.)*pow(white,9.);
    }
#endif
    return col*exp2(stops[shot]);
}

vec3 grade(vec3 c){
    c=max(vec3(0.),c);
    float y=lum(c);
    if(shot==3)c=mix(c,vec3(y),.22);
    c=c*(c+.024)/(c*(c+.5)+.044);
    if(paperWhite<1.){
        float peak=max(y-.41,0.);
        c*=1.+2.23*peak/(peak+2.24);
    }
    return mix(12.92*c,1.055*pow(c,vec3(1./2.4))-.055,step(vec3(.0031308),c));
}

void main(){
    vec3 rgb=grade(develop());
    vec2 phase=floor(grainFrame*vec2(73.,139.125));
    vec2 grain=textureLod(noiseField,(gl_FragCoord.xy+phase)/256.,0.).rg;
    float tone=sat(lum(rgb));
    float dither=(grain.x+grain.y-1.)*(1./255.+.018*tone*(1.-tone));
    color=vec4(rgb*paperWhite+dither,1.);
}
