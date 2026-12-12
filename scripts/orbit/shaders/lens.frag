in vec2 uv;
out vec4 color;
uniform sampler2D sceneMap,scattering;
uniform highp sampler2D sceneDepth;
uniform mat4 shutterVP;
uniform vec2 sunUV;

vec3 imageAt(vec2 p) {
    vec2 pixel=1./viewSize;
    vec3 c=textureLod(sceneMap,p,0.).rgb;
    if(t<8.3 && !reduced){
        float z=textureLod(sceneDepth,p,0.).r;
        vec4 before=shutterVP*vec4(p*2.-1.,2.*z-1.,1.);
        vec2 offset=(before.xy/before.w*.5+.5-p)*sm(8.3,6.9,t);
        float span=length(offset*viewSize);
        if(span>1.){
            offset*=min(1.,min(10.,viewSize.y*.011)/span);
            vec3 blur=textureLod(sceneMap,p+.4*offset,.35).rgb+textureLod(sceneMap,p-.4*offset,.35).rgb;
            blur+=textureLod(sceneMap,p+.2*offset,.35).rgb+textureLod(sceneMap,p-.2*offset,.35).rgb;
            return mix(c,(blur+c)*.2,sm(1.,2.,span));
        }
    }
    if(t>14.7 && t<19.){
        float z=textureLod(sceneDepth,p,0.).r;
        float focus=textureLod(sceneDepth,vec2(.5),0.).r;
        float falloff=abs(z-focus)/max(1.-focus,.0001);
        float blur=sm(.014,.27,falloff)*sm(14.7,16.68,t)*sm(19.,17.72,t);
        if(blur>.03)return textureLod(sceneMap,p,2.77*blur).rgb;
    }
    vec3 a=textureLodOffset(sceneMap,p,0.,ivec2(-1,0)).rgb;
    vec3 b=textureLodOffset(sceneMap,p,0.,ivec2( 1,0)).rgb;
    vec3 d=textureLodOffset(sceneMap,p,0.,ivec2(0,-1)).rgb;
    vec3 e=textureLodOffset(sceneMap,p,0.,ivec2(0, 1)).rgb;
    vec2 gradient=vec2(lum(b-a),lum(e-d));
    float contrast=length(gradient);
    float threshold=.031+lum(c)*.43;
    if(contrast>threshold){
        vec2 dir=vec2(-gradient.y,gradient.x)/contrast*pixel*.69;
        vec3 line=textureLod(sceneMap,p-dir,0.).rgb+textureLod(sceneMap,p+dir,0.).rgb;
        return mix(c,.5*line,.74*sm(threshold,threshold*2.4,contrast));
    }
    vec3 avg=.25*(a+b+d+e);
    float edge=sm(threshold,threshold*2.1,abs(lum(avg-c)));
    return max(vec3(0.),mix(c,avg,mix(-.19,.34,edge)));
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
    vec3 glow=textureLod(sceneMap,at,2.1).rgb*.32+
              textureLod(sceneMap,at,3.7).rgb*.41+
              textureLod(sceneMap,at,5.6).rgb*.46;
    col+=max(vec3(0.),glow-.17)*.116+glow*.032;
    col+=vec3(.082,.145,.16)*veil*(.23+.67*fbm(coord*12.+t));
    col+=textureLod(scattering,at,.96).rgb;
    if(t>23.66) {
        col*=mix(vec3(1.),vec3(.84,.95,1.03),sm(23.66,24.4,t));
    } else {
        vec2 dst=(at-sunUV)*viewSize/viewSize.y;
        float sun=sm(.52,.38,max(abs(sunUV.x-.5),abs(sunUV.y-.5)));
        float flare=sm(.48,2.,lum(textureLod(sceneMap,sunUV,4.8).rgb))*sun;
        col+=warm*flare*(.076*exp(-349.*abs(dst.y)-4.*abs(dst.x))+.132*exp(-8.*length(dst)));
    }
    return col;
}

vec3 grade(vec3 c){
    c=max(vec3(0.),c);
    float y=lum(c);
    c=mix(vec3(y),c,1.025-.26*sm(.65,4.,y));
    c=clamp(c*.91,vec3(0.),vec3(45.));
    c=clamp(c*(2.51*c+.03)/(c*(2.43*c+.59)+.14),0.,1.);
    return pow(c,vec3(.465));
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
    rgb+=vec3(.006,.009,.012)*(1.-rgb);
    rgb+=(noise(gl_FragCoord.xy)-.5)*.008;
    color=vec4(rgb,1.);
}
