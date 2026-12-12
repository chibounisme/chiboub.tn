uniform sampler2D environment;
uniform sampler2D bands;

float intersects(vec3 d, vec3 o, float radius){
    float b=dot(o,d);
    float h=radius*radius-dot(o,o)+b*b;
    if(h<0.)return -2.;
    return b-sqrt(h);
}
float bandsAt(float r){
    float edge=sm(1.24,1.42,r)*sm(2.26,2.21,r);
    edge*=1.-.97*sm(1.782,1.79,r)*sm(1.85,1.842,r);
    edge*=1.-.64*sm(2.03,2.035,r)*sm(2.05,2.04,r);
    edge*=1.-.81*sm(1.43,1.435,r)*sm(1.45,1.445,r);
    float g=.12+.25*sm(1.3,1.63,r)+.22*sm(1.5,1.78,r)+.24*sm(2.25,1.72,r);
    float a=.45*noise(vec2(r*88.,42.))+.35*noise(vec2(r*331.,42.))+.20*noise(vec2(r*832.,274.));
    return edge*(g+.72*a-.27);
}
vec3 titan(vec3 c,vec3 d,float cloud){
    vec3 C=normalize(vec3(-.258+.0024*(t-10.),.584-.0031*(t-7.),-1.));
    float R=.294;
    vec3 axis=normalize(vec3(-.38,.9,.21));
    vec3 u=normalize(cross(axis,vec3(0,0,1)));
    vec3 z=cross(u,axis);
    vec3 solar=normalize(lightDir-C*1.104);
    float dp=dot(C,d);
    float radial=sqrt(max(0.,1.-dp*dp))/R;
    float visible=sm(.038,.27,d.y)*sm(.5,.82,dp);
    if(visible<.0001)return c;
    float hit=intersects(d,C,R);
    vec3 outColor=c;
    if(hit>0.){
        vec3 n=normalize(d*hit-C);
        float lat=asin(clamp(dot(n,axis),-1.,1.))/PI;
        float lon=atan(dot(n,u),dot(n,z))/(2.*PI)+.47+t*.0052;
        vec3 detail=textureLod(bands,vec2(lon,.5-lat),.4).rgb;
        vec3 col=pow(max(vec3(.01),detail*1.23-.183),vec3(2.36))*vec3(.68,.715,1.12);
        float level=dot(n,solar);
        float lit=sm(-.14,.42,level);
        float plane=-dot(n,axis)/dot(solar,axis);
        float shade=plane>0.?bandsAt(length(n+solar*plane)):0.;
        float limb=pow(1.-sat(-dot(n,d)),3.4);
        vec3 planet=(col*(max(0.,level)*2.+.12)*warm+vec3(.008,.038,.144))*lit*(1.-.74*shade);
        planet+=vec3(.006,.017,.065)+vec3(.071,.37,.84)*limb*(.21+.87*lit);
        planet+=vec3(1.25,.82,.43)*pow(limb,3.)*lit;
        outColor=mix(planet+c*.065,c,.084+.133*(1.-d.y));
    }
    float nd=dot(axis,d);
    if(abs(nd)>.001){
        float xp=dot(axis,C)/nd;
        if(xp>0. && (hit<0.||xp<hit)){
            vec3 ring=(xp*d-C)/R;
            float r=length(ring);
            if(r>1.23&&r<2.28){
                float den=bandsAt(r);
                float day=intersects(solar,-ring,1.)>0.?.095:1.;
                vec3 lit=mix(vec3(.29,.41,.59),vec3(1.12,.65,.24),sm(2.34,1.71,r))*day;
                outColor=mix(outColor,lit*den*1.03+vec3(.015,.045,.09),sat(den*1.018));
            }
        }
    }
    outColor+=vec3(.14,.56,1.38)*exp(-abs(radial-1.)*54.)*sm(.09,.65,d.x+.52);
    return mix(c,outColor,visible*(1.-cloud*.48));
}
vec3 stars(vec3 d,float density){
    vec2 p=vec2(atan(d.x,-d.z),asin(d.y))*density;
    vec3 seed=textureLod(noiseField,(floor(p)+.5)/256.,0.).rgb;
    vec2 u=fract(p)-.2-.6*seed.xy;
    float bright=sm(.76,.954,seed.z);
    float r=length(u);
    float core=exp(-sq(r/(.032+.042*bright)));
    float rays=exp(-36.*min(abs(u.x),abs(u.y))-9.*r);
    return mix(vec3(.38,.74,1.24),vec3(1.,.69,.382),seed.x)*
        sm(.55,.79,seed.z)*(core*(.87+6.*bright)+bright*(.6*rays+.083*exp(-11.*r)));
}

vec3 curtains(vec3 ray,float az,float el,float haze){
    float x=az*1.71+.019*t;
    float mask=sm(.06,.38,el)*sm(2.33,.62,abs(az));
    vec3 light=vec3(0.);
    for(int i=0;i<3;i++){
        float k=float(i);
        float bend=sin(1.98*x-.76*k+.56)+.36*sin(5.4*x+.99*k-.09*t)+.19*sin(8.6*x+.23*t);
        float base=.34+.113*k+.084*bend+.076*sin(3.75*x+.19*t);
        float h=el-base;
        float edge=sm(-.034,.018,h)*exp(-max(0.,h)*(7.2-1.4*k));
        float u=az+.102*h*sin(az*3.-t*.09)+k;
        float lines=noise(vec2(128.*u-1.46*t,12.*k))*.58+.42*noise(vec2(361.*u+t*1.5,42.*k));
        float fold=fbm(vec2(12.4*u+.26*t,1.86*k+t*.17));
        vec3 colour=mix(vec3(.013,.58,.53),vec3(.12,.036,.54),sm(.0,.24,h+.035*k));
        light+=colour*edge*(.21+fold*fold*1.05)*mix(.17+1.26*lines,.75,haze);
    }
    return mask*light*(.82+.18*sin(az*6.24-t*.17));
}

vec3 heaven(vec3 d,float roughness){
    float az=atan(d.x,-d.z);
    float el=asin(clamp(d.y,-.99999,.99999));
    vec2 coord=vec2(az/(2.*PI)+.5662,.5-max(0.,el)*.211);
    vec2 wind=t*vec2(.00032,.00023)*sm(0.,.3,el);
    vec3 sky=textureLod(environment,coord+wind,roughness).rgb;
    sky=sky*sky*7.2;
    float l=lum(sky);
    float amount=sat(dot(d,lightDir));
    float scatter=pow(amount,14.);
    float afterglow=sm(.58,.028,el);
    float night=sm(3.71,6.06,t);
    float streak=sm(.35,1.26,l);
    vec3 base=mix(vec3(.044,.093,.24),vec3(.002,.007,.04),sm(.027,.88,el));
    base*=.61+.84*sm(.01,1.27,l);
    base+=vec3(.034,.017,.09)*exp(-sq((el-.29)/.19));
    float cloud=sat((l-.28)*1.42+1.08*(sky.r-sky.b));
    base+=vec3(.39,.075,.06)*afterglow*scatter*(.15+.93*cloud);
    base+=sky*vec3(.51,.19,.068)*pow(amount,38.)*(.95-.54*night);
    base+=(.22-.12*night)*vec3(1.,.27,.13)*pow(amount,140.);
    base+=sky*vec3(.037,.069,.156)*sm(.95,.14,el)*(.92-.61*night);
    if(d.y>.05){
        float haze=sm(0.,4.,roughness);
        if(roughness<.25)base+=(stars(d,48.)+.47*stars(d,128.))*sm(.14,.53,el)*(.89-.67*streak);
        base+=curtains(d,az,el,haze)*(.31+.69*night);
    }
    base=titan(base,d,cloud*.43);
    base=mix(vec3(.072,.118,.216)+vec3(.18,.047,.028)*scatter,base,sm(-.029,.13,el));
    base+=lightBlue*flash*(.031+.119*sm(.18,.85,l));
    return min(base,vec3(65.));
}


uniform sampler2D discharge;
vec3 storm(vec3 c,vec3 ray){
    if(flash<.015||ray.z>-.2||ray.y<.025)return c;
    vec2 sky=ray.xy/-ray.z;
    bool earlier=t<13.;
    float focus=earlier?.039:-.224;
    float height=earlier?.53:.763;
    vec2 coord=(sky-vec2(focus,.035))/height+vec2(.44,0.);
    if(t>20.)coord=(sky-vec2(.388,.02))/.6+vec2(.54,0.);
    vec2 sparks=textureLod(discharge,coord,1.14).rg;
    float glow=exp(-5.13*sq(coord.x-.53)-6.*sq(coord.y-.69));
    float falloff=sm(.0,.09,coord.y)*sm(.99,.625,coord.y);
    float visible=earlier?.53:1.;
    float stroke=sparks.x*sparks.x*7.35;
    vec3 ice=vec3(.54,.78,1.);
    return c+ice*flash*visible*(.276*glow+falloff*stroke*3.32);
}

uniform mat4 invVP;
in vec2 uv;
out vec4 frag;
void main() {
    vec3 d=normalize((invVP*vec4(uv*2.-1.,1.,1.)).xyz);
    if(t>24.5||(t>23.35&&d.y<0.)) {
        frag=vec4(seaFog(vec3(0.),d,200.),1.);
        return;
    }
    vec3 col=heaven(d,0.);
    vec2 cloud=d.xz/(d.y+.38)*2.7;
    float wisps=fbm(cloud+t*.07)*.64+.36*fbm(cloud*2.92-t*.08);
    float stormLight=sm(.48,.91,wisps)*sm(.04,.29,d.y);
    float sun=pow(sat(dot(d,lightDir)),22.);
    col=mix(col,vec3(.08,.114,.245)+warm*(.161+sun*.71)+flash*lightBlue,stormLight*.39);
    frag=vec4(storm(col,d),1.);
}
