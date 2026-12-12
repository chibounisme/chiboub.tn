in vec3 pos, local, N, base;
flat in float kind;

out vec4 color;

vec3 gull(vec3 n, vec3 v, float depth) {
    float facing=dot(n,lightDir);
    float noV=sat(dot(n,v));
    vec3 direct=warm*(.49+1.66*sunlight(pos));
    vec3 ambient=mix(vec3(.045,.074,.109),vec3(.49,.56,.657),n.y*.5+.5);
    vec3 result=base*(ambient+direct*max(facing,0.));
    float span=abs(local.z);
    if(kind<.5) {
        float underwing=exp(-sq(local.x*7.4)-sq((local.y-.018)*19.));
        vec2 down=vec2(local.x+.26*span,local.y+.67*span);
        float barb=texture(noiseField,down*vec2(.43,1.17)).b;
        result*=.84+.49*barb-.43*underwing;
        result+=vec3(.052,.061,.069)*sm(.063,.239,local.x)*sat(-n.y);
    } else if(kind<1.5) {
        float hand=sm(.31,.62,span);
        float feather=sm(.077,-.092,local.x)+.53*hand;
        float stalk=173.*(span+local.x*(.19+.69*hand))+.82*sin(18.*span+11.*local.x);
        float contrast=sm(3.14,.79,fwidth(stalk));
        float vane=.5+.5*cos(stalk);
        float shaft=exp(-sq(6.*(vane-.06)));
        float fringe=sm(-.055,-.137,local.x+.009*vane);
        float backlight=.62*sat(-facing)+.31*pow(sat(dot(-v,lightDir)),3.);
        result+=base*direct*(.09+.42*feather+.34*fringe)*backlight;
        result+=vec3(.029,.047,.068)*hand*(.34+fringe)*(.59+.24*vane*contrast);
        result*=1.-sat(feather)*(.045+(.147*shaft-.072*vane)*contrast);
        result*=.47+.53*sm(.044,.21,span);
    } else if(base.g<.01) {
        result+=pow(sat(dot(n,normalize(v+lightDir))),12.)*warm;
    }
    float edge=pow(1.-noV,3.);
    result+=direct*edge*(.041+.23*max(facing,0.))*smoothstep(.02,.23,base.g);
    return air(result,pos,-v,depth);
}

vec3 sardine(vec3 n, vec3 v, float depth) {
    vec3 reflected=reflect(-v,n);
    vec3 sunlit=normalize(vec3(.19,1.,-.7));
    float sky=sm(.02,.92,reflected.y);
    vec3 ocean=mix(vec3(.014,.073,.118),vec3(.44,.82,.94),sky);
    float shine=sat(dot(sunlit,reflected));
    vec3 result=base*(ocean+vec3(.028,.083,.109));
    if (kind<3.5) {
        float band=sm(.0037,.0005,abs(local.y-.002));
        float glimmer=pow(sat(1.-abs(reflected.y-.54)),5.);
        float spot=length(vec2(fract((local.x-.004)*74.)-.5,(local.y-.007)*81.));
        result*=1.-.55*sm(.226,.098,spot)*sm(.063,.042,local.x);
        result+=vec3(.21,.46,.54)*band*(.29+.71*sky);
        result+=vec3(.27,.59,.72)*glimmer+vec3(.069,.11,.14)*sm(.15,.66,-n.y);
        result+=vec3(.96,1.,.89)*(pow(shine,18.)+.84*pow(shine,127.));
    }
    return seaFog(result,-v,depth*.78);
}

void main() {
    vec3 n=normalize(N), v=normalize(eye-pos);
    float depth=length(eye-pos);
    vec3 rgb=kind<2.5 ? gull(n,v,depth) : sardine(n,v,depth);
    color=vec4(rgb,1.);
}
