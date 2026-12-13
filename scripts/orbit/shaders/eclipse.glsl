uniform sampler2D clouds, galaxy;
uniform float crossing, eclipse;
uniform bool reduced;
uniform vec2 viewSize;
in vec3 anchor;

vec3 stars(vec2 p, float scale){
    vec2 s=p*scale;
    vec2 seed=textureLod(noiseField,(floor(s)+.5)/256.,0.).rg;
    vec2 delta=fract(s)-.08-.84*seed;
    float bright=sm(.882,1.,noise(floor(s)+vec2(83.5,37.5)));
    float r=dot(delta,delta);
    float width=max(.025,scale/min(viewSize.x,viewSize.y));
    float core=exp(-r/sq(width))*.002/sq(width);
    return mix(vec3(.44,.69,1.),vec3(1.,.79,.56),seed.y)*bright*
        (core*(.16+.91*bright)+.043*exp(-45.*r)*bright);
}

vec3 planetaryRings(vec3 col,vec3 ray,vec3 center,vec3 sun,float hit,float seconds){
    vec3 axis=normalize(vec3(-.26+.028*seconds,.91,.271+.021*seconds));
    float den=dot(axis,ray);
    if(abs(den)<.0001) return col;
    float z=dot(axis,center)/den;
    vec3 p=ray*z-center;
    float r=length(p);
    float width=min(.12,.5*fwidth(r));
    if(z<0. || z>hit || r<1.09 || r>2.71) return col;
    float column=sm(1.11,1.52,r)*sm(2.36,1.81,r);
    column*=1.-.98*sm(1.761-width,1.779+width,r)*sm(1.873+width,1.862-width,r);
    column*=1.-.91*sm(1.31-width,1.32+width,r)*sm(1.39+width,1.38-width,r);
    column+=.23*exp(-sq((r-2.32)*98.))+.06*exp(-sq((r-2.57)*43.));
    float fine=(noise(vec2(r*696.,13.))-.5)*sm(.005,.001,width);
    float dust=.62*noise(vec2(r*52.,171.))+.38*mix(.5,noise(vec2(r*308.,4.)),sm(.013,.002,width));
    dust=mix(.49,dust,sm(.035,.005,width));
    float orbit=atan(p.z,p.x)+seconds*.31/(r*sqrt(r));
    float ice=textureLod(noiseField,vec2(r*24.,orbit*38.)/63.,log2(max(1.,180.*width))).b;
    float shade=sm(.93,1.02,length(p+sun*max(0.,-dot(sun,p))));
    float density=column*(.1+1.26*dust+.37*fine)*(.64+.71*ice);
    vec3 hue=mix(vec3(.67,.9,1.1),vec3(1.12,.74,.43),sm(2.18,1.53,r));
    float scatter=.21+.31*dust+2.24*pow(sat(dot(sun,ray)),31.);
    vec3 c=hue*(.014+shade*scatter)*(.23+.48*density);
    return mix(col,c,sat(1.-exp(-density*.35/abs(den)))*sm(-3.68,-2.82,seconds));
}

vec3 orbitLight(vec2 p, float s, out vec2 focus, out float altitude){
    float plunge=sm(.35,3.36,s);
    vec2 sunPos=mix(vec2(.143+.019*s,.185),vec2(.057,.088),plunge);
    sunPos=mix(sunPos,anchor.xy,sm(1.83,2.28,s));
    vec3 sun=normalize(vec3(sunPos,-1.04));
    float distanceToCenter=1.041+3.28*exp(-.23*s-.026*sq(sq(max(s,0.))));
    float height=.034*tanh(1.14*s)+.045*plunge;
    float angle=asin(1./distanceToCenter)+height;
    vec3 tilt=vec3(cos(.72+.82*plunge+.046*s),sin(.72+.82*plunge+.046*s),0.);
    vec3 tangent=normalize(tilt-sun*dot(sun,tilt));
    vec3 center=distanceToCenter*(sun*cos(angle)-tangent*sin(angle));
    focus=sunPos;
    if(s<0.){
        vec2 planet=-1.04*center.xy/center.z;
        float resolve=sm(-3.34,-1.64,s);
        focus=mix(anchor.xy,planet,resolve);
        float scale=1.04/(sqrt(sq(distanceToCenter)-1.)*max(.04,anchor.z));
        p=planet+(p-focus)*mix(clamp(scale,.62,1.7),1.,resolve);
    }
    vec3 ray=normalize(vec3(p,-1.04));
    float projected=dot(center,ray);
    vec3 limb=ray*projected-center;
    float radius=length(limb);
    float edge=radius-1.;
    altitude=edge;
    float pixel=max(fwidth(radius),.00003);
    vec2 sky=p*.89+vec2(.022,-.011)*s-.19*plunge;
    vec2 milky=vec2(dot(sky,vec2(.32,-.27)),dot(sky,vec2(.29,.54)));
    vec3 nebula=textureLod(galaxy,vec2(.742,.588)+milky,0.).rgb;
    vec3 space=vec3(.00064,.0017,.004)+nebula*nebula*vec3(.103,.154,.224);
    space+=stars(sky,53.)+.42*stars(sky+53.,127.);
    float hit=projected-sqrt(max(0.,1.-radius*radius));
    float mask=sm(pixel,-pixel,edge)*step(0.,projected);
    vec3 color=space;
    vec2 delta=p-sunPos;
    float rad=length(delta);
    float direct=sm(-.021,.011,height);
    float toward=max(0.,dot(normalize(limb),tangent));
    float day=pow(toward,4.);
    vec3 scatter=mix(vec3(.051,.378,.86),vec3(1.,.497,.168),day);
    if(mask>0.){
        vec3 n=normalize(ray*hit-center);
        float facing=abs(dot(n,ray));
        float lon=atan(n.x,n.z)/(2.*PI)+.654-.009*s;
        float lat=asin(clamp(n.y,-1.,1.))/PI;
        vec2 uv=vec2(lon,.5-lat);
        float vapour=textureLod(clouds,uv,1.-facing).r;
        float curl=textureLod(clouds,uv*2.73+.41,0.).r;
        float cover=sat(vapour*.93+curl*.19);
        float cloudShadow=textureLod(clouds,uv-vec2(.0025,-.004),.75).r;
        float terminator=dot(n,sun);
        float back=sm(-.14,.052,terminator);
        vec3 water=mix(vec3(.001,.003,.007),vec3(.006,.034,.049),back);
        vec3 shade=vec3(.019,.043,.081)*(.69+.29*n.y);
        vec3 sunlit=vec3(1.5,.64,.21)*back*(.16+1.41*sat(terminator)-.1*cloudShadow);
        vec3 terrain=water+(shade+sunlit)*cover;
        float glint=pow(sat(dot(reflect(ray,n),sun)),177.);
        terrain+=glint*warm*(.14+1.77*direct)*(1.-cover);
        float night=sm(-.23,-.51,terminator);
        float cluster=sm(.44,.69,fbm(uv*172.))*sm(.65,.87,fbm(uv*513.));
        terrain+=vec3(.91,.39,.074)*cluster*night*sq(1.-cover)*noise(uv*4100.);
        terrain+=scatter*(.087+.54*day)*exp(-facing*10.)*(.66+.54*cover);
        color=mix(space,terrain,mask);
    }
    float rim=exp(-abs(edge)*77.)+.28*exp(-abs(edge)*17.);
    color+=scatter*rim*(.16+2.12*day)*sm(-.032,.005,edge)*step(0.,projected);
    color=planetaryRings(color,ray,center,sun,mask>.5?hit:100.,s);
    float phi=atan(delta.y,delta.x);
    float rays=.46+.26*noise(vec2(phi*77.,.23*s))+.28*noise(vec2(phi*211.,.64*s));
    float star=exp(-rad*18.)*(.37+1.56*rays)+.34*exp(-rad*6.7);
    float spike=exp(-abs(delta.y)*282.-abs(delta.x)*5.);
    float flare=direct*(28.*exp(-sq(rad*62.))+.39*spike+star);
    color+=vec3(1.,.57,.23)*(flare+.078*exp(-rad*8.));
    return color;
}
