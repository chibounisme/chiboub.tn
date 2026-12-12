uniform highp sampler2D sceneDepth;
uniform mat4 invVP;
in vec2 uv;
out vec4 frag;

void main(){
    float z=texture(sceneDepth,uv).r;
    vec4 v=invVP*vec4(uv*2.-1.,2.*z-1.,1.);
    vec3 dir=normalize(v.xyz);
    float range=length(v.xyz)/max(.0001,v.w);
    float below=sm(23.78,24.04,t);
    float span=min(range,mix(164.,21.,below));
    float stride=span/12.;
    float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    vec2 energy=vec2(0.);
    for(int i=0;i<12;i++){
        float d=(float(i)+jitter)*stride;
        vec3 p=eye+d*dir;
        if(below<1.){
            float moisture=fbm(p.xz*.079+vec2(.091,-.023)*t);
            float fog=(.16+exp(-.117*max(0.,p.y)))*(.31+1.16*moisture);
            energy.x+=sunlight(p)*fog*sm(-.47,1.13,p.y)*exp(-.009*d);
        }
        if(below>0.){
            vec2 source=p.xz-p.y*vec2(.19,-.7);
            vec2 sheet=textureLod(noiseField,source*.008-vec2(.006,.001)*t,1.1).ba;
            float light=sm(.43,.65,sheet.x*.73+sheet.y*.27);
            energy.y+=light*exp(-.11*d+.082*min(0.,p.y));
        }
    }
    float sun=pow(sat(dot(dir,lightDir)),14.);
    vec3 air=vec3(1.,.58,.29)*energy.x*stride*(.00044+.0053*sun);
    vec3 beam=normalize(vec3(.19,1.,-.7));
    vec3 sea=vec3(.016,.078,.092)*energy.y*stride*(.105+.67*pow(sat(dot(dir,beam)),5.));
    frag=vec4(mix(air,sea,below),1.);
}
