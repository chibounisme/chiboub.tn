in vec2 uv;
in float submersion;
out vec4 color;
uniform sampler2D sceneMap,scattering,exposure;
uniform highp sampler2D sceneDepth;
uniform mat4 shutterVP;
uniform vec2 sunUV;
uniform float focal,paperWhite;

vec3 imageAt(vec2 p) {
    float radius=1.;
    float z=textureLod(sceneDepth,p,0.).r;
    // During the dive the lens stays focused beyond the water touching the glass.
    if(t>23.32 && t<24.5){
        float aperture=.005*sm(23.32,23.67,t)*sm(24.5,24.04,t);
        float wet=sm(23.57,23.81,t)*sm(24.17,23.88,t);
        radius=max(radius,focal*aperture*max(0.,1./viewDepth(z)-1./6.)+wet*viewSize.y*.0026);
    }
    float level=log2(radius);
    vec3 c=textureLod(sceneMap,p,level).rgb;
    if((t<12.5 || t>21.6) && !reduced){
        vec4 before=shutterVP*vec4(p*2.-1.,2.*z-1.,1.);
        vec2 offset=(before.xy/before.w*.5+.5-p)*(sm(12.5,11.5,t)+sm(21.6,23.,t));
        float span=length(offset*viewSize);
        if(span>radius){
            float extent=min(span,.007*viewSize.y);
            int taps=int(ceil(.5*extent/radius));
            vec2 stepUV=offset*(extent/span)/float(2*taps+1);
            vec3 blur=c;
            for(int i=1;i<=taps;i++){
                vec2 shift=stepUV*float(i);
                blur+=textureLod(sceneMap,p+shift,level).rgb+textureLod(sceneMap,p-shift,level).rgb;
            }
            return mix(c,blur/float(2*taps+1),sm(1.,2.,span/radius));
        }
    }
    if(t>14.7 && t<19.){
        float focus=textureLod(sceneDepth,vec2(.5),0.).r;
        float falloff=abs(z-focus)/max(1.-focus,.0001);
        float blur=sm(.014,.27,falloff)*sm(14.7,16.68,t)*sm(19.,17.72,t);
        if(blur>.03)return textureLod(sceneMap,p,2.77*blur).rgb;
    }
    return c;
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
    for(int i=0;i<5;i++){
        vec3 tap=textureLod(sceneMap,at,radius+1.82+1.29*float(i)).rgb;
        float bright=sm(.095,1.47,lum(tap)*gain);
        glow+=tap*(.007+.039*bright);
    }
    vec3 light=localLight(at);
    col=col*(.972-light.z/(1.+2.*lum(col)))+glow;
    col+=vec3(.082,.145,.16)*veil*(.23+.67*fbm(coord*12.+t));
    col+=vec3(1.,.58,.29)*light.x+vec3(.239,.805,1.)*light.y;
    col*=mix(vec3(1.),vec3(.84,.95,1.03),submersion);
    if(submersion<1.) {
        vec2 dst=(at-sunUV)*viewSize/viewSize.y;
        float sun=sm(.52,.38,max(abs(sunUV.x-.5),abs(sunUV.y-.5)));
        float flare=sm(.48,2.,lum(textureLod(sceneMap,sunUV,4.8).rgb))*sun;
        col+=warm*flare*(1.-submersion)*(.076*exp(-349.*abs(dst.y)-4.*abs(dst.x))+.132*exp(-8.*length(dst)));
    }
    return col*gain;
}

vec3 grade(vec3 c){
    c=max(vec3(0.),c);
    float y=lum(c);
    c=mix(vec3(y),c,1.014-.19*sm(.81,5.3,y));
    c=clamp(c,vec3(0.),vec3(64.));
    c=c*(c+.009)/(c*(c+.30)+.047);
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
            if(s>0.){
                vec2 layer=delta*vec2(1.,2.6)*(.028+.14*eclipse)+flow*.014+vec2(.32,.48);
                float mist=textureLod(clouds,layer,1.3).r;
                float edge=-clamp(altitude*1.7,-.45,.45)+.21*(mist-.5)+.11*flow.y;
                passage=sm(.08,.9,eclipse+swell*edge);
                float fog=swell*sm(.56,.0,abs(passage-.5))*(.24+.43*mist);
                vec3 cloud=vec3(.19,.32,.47)+warm*2.4*exp(-r*4.);
                col=mix(col,cloud,fog*sm(.02,.21,r));
                st-=swell*swell*(delta*.18+flow*.064)/scale;
            }else{
                float ripple=sin(42.*r-5.*s+flow.x*2.)*exp(-r*3.);
                float edge=.32-.63*sat(r)+.15*flow.y+.076*ripple;
                passage=sm(.05,.94,eclipse+swell*edge);
                st+=swell*(flow*.074-delta*(.11+.18*ripple))/scale;
                col+=vec3(.23,.78,.96)*swell*exp(-sq(altitude*35.))*.39;
            }
        }
    }
    if(passage<1.) col=mix(develop(st),col,passage);
    col*=1.-.68*dot(uv-.5,uv-.5);
    vec3 rgb=grade(col);
    rgb=(rgb+vec3(.006,.009,.012)*(1.-rgb))*paperWhite;
    rgb+=(noise(gl_FragCoord.xy)-.5)*.008;
    color=vec4(rgb,1.);
}
