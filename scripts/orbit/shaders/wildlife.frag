in vec3 pos, local, N, base;
flat in float kind;

out vec4 color;

vec3 gull(vec3 n, vec3 v, float depth) {
    float facing=dot(n,lightDir);
    float noV=max(0.,dot(n,v));
    vec3 direct=vec3(1.27,.844,.48);
    vec3 ambient=mix(vec3(.086,.129,.157),vec3(.452,.554,.654),n.y*.5+.5);
    vec3 result=base*(ambient+direct*max(facing,0.));
    if (kind>.5 && kind<1.5) {
        float feather=smoothstep(.18,.66,abs(local.z))*.6+.4*(1.-smoothstep(-.125,.07,local.x));
        float rib=1.+.034*cos(164.*(abs(local.z)-.58*local.x));
        result*=mix(1.,rib,feather);
        result+=base*direct*(.18+.46*feather)*max(-facing,0.);
        result*=.82+.18*smoothstep(.052,.147,abs(local.z));
    }
    float edge=pow(1.-noV,3.);
    result+=direct*edge*(.041+.23*max(facing,0.))*smoothstep(.02,.23,base.g);
    return mix(vec3(.29,.382,.47),result,exp(-.0038*depth));
}

vec3 sardine(vec3 n, vec3 v, float depth) {
    vec3 R=reflect(-v,n);
    vec3 sunlit=normalize(vec3(lightDir.x*.72,.73,lightDir.z*.69));
    float sky=smoothstep(.1,.85,R.y);
    vec3 ocean=mix(vec3(.008,.059,.097),vec3(.27,.66,.72),sky);
    float shine=pow(max(dot(sunlit,R),0.),27.);
    vec3 horizon=normalize(vec3(.23,.79,-.45));
    float caustic=smoothstep(-.22,.64,dot(n,horizon));
    float flare=pow(max(dot(sunlit,R),0.),150.);
    vec3 result=base*(ocean*1.57+vec3(.016,.093,.114));
    if (kind<3.5) {
        float band=1.-smoothstep(.0005,.0037,abs(local.y-.002));
        float glimmer=pow(max(0.,1.-abs(R.y-.51)),3.);
        float ventral=smoothstep(.15,.66,-n.y);
        float spot=length(vec2(fract((local.x-.004)*74.)-.5,(local.y-.007)*81.));
        result*=1.-.55*(1.-smoothstep(.098,.226,spot))*(1.-smoothstep(.042,.063,local.x));
        float scales=pow(1.-abs(n.y),2.);
        float flash=pow(max(dot(v,n),0.),5.)*(.48+.52*caustic);
        result+=vec3(.32,.65,.72)*band;
        result+=vec3(.52,.87,.93)*glimmer*(.48+.47*caustic);
        result+=vec3(.16,.28,.31)*ventral;
        result+=vec3(.91,1.18,1.27)*(scales*caustic*.85+flash);
        result+=vec3(.91,1.,.82)*(shine*.84+flare*1.8);
    }
    vec3 fog=vec3(.008,.117,.158);
    return mix(fog,result,exp(-depth*vec3(.177,.076,.06)));
}

void main() {
    vec3 n=normalize(N), v=normalize(eye-pos);
    float depth=length(eye-pos);
    vec3 rgb=kind<2.5 ? gull(n,v,depth) : sardine(n,v,depth);
    color=vec4(rgb,1.);
}
