in vec2 uv;
in float submersion;
out vec4 color;
uniform sampler2D sceneMap,scattering,exposure;
uniform highp sampler2D sceneDepth;
uniform mat4 shutterVP;
uniform vec2 sunUV;
uniform float focal,focusDistance,paperWhite,fadeIn,grainFrame;

vec3 imageAt(vec2 p) {
    float radius=1.;
    float z=textureLod(sceneDepth,p,0.).r;
    float size=min(viewSize.x,viewSize.y);
    if(t>14.2 && t<19.35){
        float aperture=.013*sm(14.2,16.2,t)*sm(19.35,17.85,t);
        float defocus=max(0.,abs(1./viewDepth(z)-1./focusDistance)-.025);
        radius=max(1.,min(size*.013,focal*aperture*defocus));
    }
    // During the dive the lens stays focused beyond the water touching the glass.
    if(t>23.32 && t<24.5){
        float aperture=.005*sm(23.32,23.67,t)*sm(24.5,24.04,t);
        float wet=sm(23.57,23.81,t)*sm(24.17,23.88,t);
        radius=max(radius,focal*aperture*max(0.,1./viewDepth(z)-1./6.)+wet*viewSize.y*.0026);
    }
    float level=log2(radius);
    vec4 c=textureLod(sceneMap,p,level);
    if(radius>1.){
        vec2 disk=vec2(.49*radius,0.);
        vec3 sum=c.rgb;
        for(int i=0;i<6;i++){
            sum+=textureLod(sceneMap,p+disk/viewSize,level-1.).rgb;
            disk=mat2(.5,.8660254,-.8660254,.5)*disk;
        }
        c.rgb=mix(c.rgb,sum/7.,sm(1.,2.,radius));
    }
    if(!reduced){
        float limit=mix(.016,.0025,sm(5.95,7.55,t))+.043*sm(4.65,5.55,t)*sm(6.4,5.93,t);
        limit+=.0045*sm(12.6,14.45,t)*sm(20.23,19.3,t)+.0035*sm(23.5,24.74,t);
        float sweep=sm(1.2,2.6,t)*sm(6.8,6.04,t);
        if(sweep>0.){
            // Probe along the motion of nearby architecture so thin rails also blur into the sky.
            vec4 rail=shutterVP*vec4(p*2.-1.,1.-2.*clipRange.x/6.5,1.);
            vec2 v=rail.xy/rail.w*.5+.5-p;
            v*=min(1.,limit*size/max(.001,length(v*viewSize)));
            float front=z;
            for(int i=1;i<=2;i++){
                vec2 delta=v*(float(i)*.24);
                front=min(front,min(textureLod(sceneDepth,p+delta,0.).r,textureLod(sceneDepth,p-delta,0.).r));
            }
            z=mix(z,front,sweep);
        }
        vec4 before=shutterVP*vec4(p*2.-1.,2.*z-1.,1.);
        if(before.w<=0.)return c.rgb;
        vec2 offset=before.xy/before.w*.5+.5-p;
        float span=length(offset*viewSize);
        float extent=min(span,limit*size);
        if(extent>radius){
            int taps=min(12,int(ceil(.5*extent/radius)));
            vec2 stepUV=offset*(extent/span)/float(2*taps+1);
            float sampleLevel=max(level,log2(extent/float(2*taps+1)));
            vec3 blur=c.rgb;
            float total=1.;
            for(int i=1;i<=taps;i++){
                vec2 shift=stepUV*float(i);
                vec4 a=textureLod(sceneMap,p+shift,sampleLevel);
                vec4 b=textureLod(sceneMap,p-shift,sampleLevel);
                // Resolved alpha stores log depth.
                vec2 dz=vec2(a.a,b.a)-c.a;
                vec2 w=mix(1./(1.+3200.*dz*dz),vec2(1.),sweep);
                blur+=a.rgb*w.x+b.rgb*w.y;
                total+=w.x+w.y;
            }
            return mix(c.rgb,blur/total,sm(1.,2.,extent/radius));
        }
    }
    return c.rgb;
}

vec3 localLight(vec2 at){
    vec2 size=vec2(textureSize(scattering,0));
    vec2 cell=at*size-.5;
    vec2 f=fract(cell);
    vec2 p=(floor(cell)+.5)/size;
    vec4 a=textureLod(scattering,p,0.);
    vec4 b=textureLodOffset(scattering,p,0.,ivec2(1,0));
    vec4 c=textureLodOffset(scattering,p,0.,ivec2(0,1));
    vec4 d=textureLodOffset(scattering,p,0.,ivec2(1,1));
    float z=depthKey(textureLod(sceneDepth,at,0.).r);
    vec4 w=vec4(1.-f.x,f.x,1.-f.x,f.x)*vec4(1.-f.y,1.-f.y,f.y,f.y);
    vec4 diff=vec4(a.a,b.a,c.a,d.a)-z;
    w/=1.+diff*diff*4400.;
    return (a.rgb*w.x+b.rgb*w.y+c.rgb*w.z+d.rgb*w.w)/dot(w,vec4(1.));
}

vec3 develop(vec2 coord) {
    float splash=sm(23.62,23.85,t)*sm(24.26,23.91,t);
    vec2 at=coord;
    float veil=0.;
    if(splash>0.) {
        vec2 sheet=(coord-.5)*viewSize/viewSize.y-vec2(.12,.95)*(t-23.85);
        vec2 drops=textureLod(noiseField,sheet*vec2(.14,.24),.45).ba-.5;
        veil=splash*sm(.08,.52,length(sheet)+drops.x*.84);
        if(!reduced)at+=drops*vec2(.045,.093)*veil;
    }
    vec3 col=imageAt(at);
    float ev=textureLod(exposure,vec2(.5),0.).r*2.-1.;
    float gain=exp2(ev);
    float radius=clamp(log2(min(viewSize.x,viewSize.y)/800.),-1.2,1.4);
    vec3 glow=vec3(0.);
    float halo=0.;
    for(int i=0;i<5;i++){
        vec3 tap=textureLod(sceneMap,at,radius+1.82+1.29*float(i)).rgb;
        float bright=sm(.31,1.9,lum(tap)*gain);
        glow+=tap*(.003+.032*bright);
        if(i<2)halo+=max(0.,lum(tap-col))*bright;
    }
    vec3 light=localLight(at);
    col=col*(.972-light.z/(1.+2.*lum(col)))+glow;
    col+=vec3(.082,.145,.16)*veil*(.23+.67*fbm(coord*12.+t));
    col+=vec3(1.,.49,.193)*light.x+vec3(.31,.85,1.)*light.y;
    if(submersion<1.) {
        vec2 dst=(at-sunUV)*viewSize/viewSize.y;
        float sun=sm(.52,.38,max(abs(sunUV.x-.5),abs(sunUV.y-.5)));
        float flare=sm(1.3,4.,lum(textureLod(sceneMap,sunUV,radius+3.6).rgb))*sun;
        col+=warm*flare*(1.-submersion)*(.067*exp(-349.*abs(dst.y)-4.*abs(dst.x))+.086*exp(-8.*length(dst)));
    }
    col+=vec3(1.,.65,.33)*light.x*1.25*sm(2.79,.36,t);
    col+=vec3(.053,.012,.002)*(1.-submersion)*halo/(1.+halo);
    col*=gain;
    vec3 fill=mix(vec3(.86,.95,1.02),vec3(.76,.83,.98),submersion);
    vec3 key=mix(vec3(1.09,.98,.81),vec3(.91,1.06,1.03),submersion);
    return col*mix(fill,key,sm(.025,.42,lum(col)));
}

vec3 grade(vec3 c){
    c=max(vec3(0.),c);
    float y=lum(c);
    c=mix(vec3(y),c,1.035-.29*sm(.72,5.3,y));
    c=clamp(c,vec3(0.),vec3(64.));
    c=c*(c+.012)/(c*(c+.34)+.044);
    if(paperWhite<1.){
        float peak=max(y-.41,0.);
        c*=1.+2.23*peak/(peak+2.24);
    }
    return mix(12.92*c,1.055*pow(c,vec3(1./2.4))-.055,step(vec3(.0031308),c));
}

void main() {
    vec2 scale=viewSize/min(viewSize.x,viewSize.y);
    vec2 p=(uv-.5)*scale;
    vec2 st=uv;
    vec3 col=vec3(0.);
    float passage=eclipse;
    float s=reduced?0.:crossing;
    if(passage>0.){
        float swell=4.*eclipse*(1.-eclipse);
        vec2 focus;
        float altitude;
        col=orbitLight(p,s,focus,altitude);
        if(swell>0. && !reduced) {
            vec2 delta=p-focus;
            float r=length(delta);
            vec2 flow=textureLod(noiseField,p*.078+vec2(.021,-.016)*s,0.).ba-.5;
            float ripple=sin(42.*r-5.*s+flow.x*2.)*exp(-r*3.);
            float edge=.32-.63*sat(r)+.15*flow.y+.076*ripple;
            passage=sm(.05,.94,eclipse+swell*edge);
            st+=swell*(flow*.074-delta*(.11+.18*ripple))/scale;
            col+=vec3(.23,.78,.96)*swell*exp(-sq(altitude*35.))*.39;
        }
    }
    if(passage<1.) col=mix(develop(st),col,passage);
    col*=1.-.68*dot(uv-.5,uv-.5);
    vec3 rgb=grade(col);
    rgb=(rgb+vec3(.006,.009,.012)*(1.-rgb))*paperWhite;
    vec2 grain=textureLod(noiseField,(gl_FragCoord.xy+grainFrame*vec2(73.,139.))/256.,0.).rg;
    float tone=sat(lum(rgb)/paperWhite);
    rgb+=(grain.x+grain.y-1.)*(.006+.029*tone*(1.-tone))*paperWhite;
    color=vec4(rgb*fadeIn,1.);
}
