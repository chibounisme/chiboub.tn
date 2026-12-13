uniform float focal;
uniform vec2 viewSize;
uniform bool reduced;
out vec4 light;
out float vapor;
out vec2 stretch,glint;

void spray(vec3 p,vec3 velocity,float diameter,float opacity,float mist){
    vec4 clip=vp*vec4(p,1.);
    gl_Position=clip;
    gl_PointSize=1.;
    vapor=mist;
    stretch=vec2(0.);
    glint=vec2(0.);
    light=vec4(0.);
    if(clip.w<.32||opacity<.001||any(greaterThan(abs(clip.xy),vec2(clip.w))))return;
    vec3 ray=normalize(p-eye);
    float width=focal*diameter/clip.w;
    float sky=sm(-.23,3.,p.y);
    float sun=sunlight(p);
    if(t>12. && t<21.65)sun*=whaleLight(p);
    float back=pow(sat(dot(ray,lightDir)),11.);
    vec3 ambient=vec3(.072,.117,.167)+.44*irradiance(p,vec3(0,1,0)).rgb+flash*lightBlue;
    vec3 beam=warm*sun*(.24+1.31*back);
    vec3 color=ambient*(.64+.36*sky)+beam;
    if(mist>0.){
        gl_PointSize=clamp(width,1.,.14*viewSize.y);
        light=vec4(air(color,p,ray,clip.w),opacity*sm(1.,4.,clip.w));
        return;
    }
    vec4 v=vp*vec4(velocity,0.);
    vec2 travel=(v.xy-clip.xy*(v.w/clip.w))*viewSize*vec2(.5,-.5)/clip.w;
    float blur=focal*.0037*max(0.,1./clip.w-1./7.);
    float footprint=sqrt(1.47+width*width+blur*blur);
    float shutter=reduced?0.:.0041;
    stretch=travel*min(shutter,.0035*viewSize.y/max(.001,length(travel)))/footprint;
    float streak=length(stretch);
    gl_PointSize=footprint*(1.+streak);
    // Distribute the same intercepted light along the projected path during exposure.
    opacity*=width*width/(footprint*footprint*(1.+.83*streak));
    opacity*=sm(.43,1.48,clip.w);
    vec3 halfRay=normalize((mist<0.?waterSun():lightDir)-ray);
    vec4 spec=vp*vec4(halfRay,0.);
    glint=spec.xy*viewSize*vec2(.5,-.5)/focal;
    if(mist<0.){
        stretch=velocity.xy;
        color=vec3(.16,.39,.51)*(.61+.68*sat(-ray.y))+.22*skyLight(waterSun(),4.);
    }
    light=vec4(color,opacity);
}
