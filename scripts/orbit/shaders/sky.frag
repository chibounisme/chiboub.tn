uniform sampler2D bands,clouds,discharge;
uniform mat4 invVP;
in vec2 uv;
in float submersion;
out vec4 frag;

float ringDepth(float r) {
    float width=min(.08,.5*fwidth(r));
    float grain=.49+.48*(noise(vec2(88.*r,42.))-.5)*sm(.035,.004,width)
        +.37*(noise(vec2(331.*r,42.))-.5)*sm(.009,.001,width)
        +.21*(noise(vec2(718.*r,12.))-.5)*sm(.003,.0006,width);
    float a=sm(1.17,1.47,r)*sm(1.856,1.841,r)*(.36+.46*sm(1.52,1.79,r));
    a*=1.-.75*sm(1.43-width,1.436+width,r)*sm(1.461+width,1.45-width,r);
    a+=.58*sm(1.907-width,1.917+width,r)*sm(2.284+width,2.247-width,r);
    a*=1.-.91*sm(2.076-width,2.084+width,r)*sm(2.103+width,2.099-width,r);
    return a*(.34+1.22*grain)+.14*exp(-sq((r-2.36)*99.));
}

vec3 giant(vec3 sky,vec3 d,float clear){
    vec3 center=normalize(vec3(-.254+.0011*(t-10.),.579-.0014*(t-7.),-1.));
    float b=dot(center,d);
    float radius=.282;
    float disc=length(center-d*b)/radius;
    float aa=fwidth(disc);
    if(b<.64 || clear<=0.)return sky;
    vec3 axis=normalize(vec3(-.374,.895,.172));
    vec3 sun=normalize(lightDir-center*.54);
    float hit=b-radius*sqrt(max(0.,1.-disc*disc));
    vec3 c=sky;
    if(disc<1.+aa){
        vec3 n=normalize(d*hit-center);
        vec3 u=normalize(cross(axis,vec3(0,0,1)));
        float lat=asin(clamp(dot(n,axis),-1.,1.))/PI;
        float lon=atan(dot(n,u),dot(n,cross(u,axis)))/(2.*PI)+.214+t*.0019;
        vec2 p=vec2(lon,.5-lat);
        float flow=noise(p*vec2(124.,826.))-.5;
        vec3 detail=textureLod(bands,p+vec2(.00034*flow,.00021*flow),.08+1.41*sm(.86,1.,disc)).rgb;
        vec3 albedo=pow(max(vec3(.01),detail*1.34-.255),vec3(2.21));
        float level=dot(n,sun);
        float plane=-dot(n,axis)/dot(sun,axis);
        float shadow=plane>0.?ringDepth(length(n+sun*plane)):0.;
        float limb=pow(1.-sat(-dot(n,d)),3.26);
        vec3 gas=(albedo+.019*flow)*vec3(1.48,.954,.634)*(.078+sat(level+.04)*1.29)*(1.-.76*shadow);
        gas+=vec3(.006,.016,.031)+vec3(.057,.177,.28)*limb*sm(-.91,.41,level);
        gas+=vec3(.81,.58,.36)*limb*sm(.016,.64,level);
        c=mix(c,gas,sm(1.+aa,1.-aa,disc));
    }
    float plane=dot(axis,d);
    float z=dot(axis,center)/plane;
    if(z>0. && (z<hit || disc>1.)){
        vec3 p=(d*z-center)/radius;
        float r=length(p);
        if(r>1.16 && r<2.415){
            float depth=ringDepth(r);
            float shade=sm(.945,1.02,length(p+sun*max(0.,-dot(p,sun))));
            vec3 ice=mix(vec3(.61,.72,.84),vec3(1.13,.813,.522),sm(2.32,1.65,r));
            c=mix(c,ice*(.025+shade*(.17+.67*depth)),sat(depth*1.13));
        }
    }
    return mix(sky,c,clear);
}

vec3 storm(vec3 c,vec3 ray){
    if(flash<.005 || ray.z>-.2 || ray.y<.01)return c;
    vec2 sky=ray.xy/-ray.z;
    vec2 coord=t<13.?(sky-vec2(.039,.035))/.53+vec2(.44,0.):(sky-vec2(-.224,.035))/.763+vec2(.44,0.);
    if(t>20.)coord=(sky-vec2(.388,.02))/.6+vec2(.54,0.);
    float bolt=textureLod(discharge,coord,.56).r;
    float glow=exp(-5.13*sq(coord.x-.53)-6.*sq(coord.y-.69));
    float mask=sm(.0,.09,coord.y)*sm(.94,.51,coord.y)*sm(.5,.31,abs(coord.x-.5));
    vec3 ice=vec3(.58,.75,1.);
    return c+ice*flash*(.49*glow+mask*bolt*bolt*14.);
}

void main(){
    vec3 d=normalize((invVP*vec4(uv*2.-1.,1.,1.)).xyz);
    if(mirrorPass==0 && t>23.35 && (submersion>=.999 || d.y<max(0.,-eye.y*.001))) {
        frag=vec4(seaFog(vec3(0.),d,200.),1.);
        return;
    }
    float h=max(d.y,0.);
    float az=atan(d.x,-d.z);
    float mu=sat(dot(d,lightDir));
    float stormFront=sm(4.,8.,t)*sm(21.,13.,t);
    float horizon=exp(-h*6.7);
    vec3 photo=skyLight(d,mirrorPass!=0?1.:0.);
    vec3 zenith=mix(vec3(.048,.109,.167),vec3(.003,.012,.038),sm(.083,.65,h));
    vec3 air=zenith+vec3(.125,.109,.092)*horizon;
    float cloud=sm(.115,.42,lum(photo)/(1.+2.1*pow(mu,13.)));
    float dusk=sm(.08,.61,h);
    float sunGlow=pow(mu,38.);
    vec3 sunset=vec3(1.,.36,.105)*(.129*pow(mu,8.)+.7*sunGlow);
    air+=sunset*(.41+.54*horizon);
    vec3 c=air*(1.-.39*dusk)+photo*mix(vec3(.22,.21,.19),vec3(.094,.128,.182),dusk);
    c*=1.-stormFront*.34;

    vec2 layer=d.xz/(.125+h)*.082+vec2(.343,.442)+t*vec2(.0013,-.00039);
    float vapor=textureLod(clouds,layer,1.5).r;
    float illuminated=textureLod(clouds,layer+lightDir.xz*.006,2.6).r;
    float billow=.69*vapor+.31*fbm(layer*181.);
    float opacity=sm(.27,.82,billow)*sm(.02,.193,h)*(.47+.36*stormFront);
    float trans=sm(.049,.57,h)*(1.-.7*cloud);
    vec3 space=vec3(.006,.021,.051);
    if(h>.075 && mirrorPass==0){
        vec2 cell=vec2(az,asin(min(.9999,h)))*73.;
        vec2 seed=textureLod(noiseField,(floor(cell)+.5)/256.,0.).rg;
        float r=length(fract(cell)-.12-.76*seed);
        space+=vec3(.79,.92,1.)*sm(.94,1.,seed.y)*exp(-sq(r*18.))*.48;
        float a=az+.019*t;
        float beam=h-.42+.093*sin(4.7*a)+.049*sin(9.8*a+.17*t);
        float curtain=sm(-.061,.029,beam)*exp(-max(beam,0.)*7.);
        float ray=noise(vec2(149.*a-1.78*t,h*3.));
        space+=vec3(.009,.139,.103)*curtain*(.18+.62*ray)*sm(3.,6.,t);
    }
    c=mix(c,giant(space,d,1.-.17*cloud),trans*.89);
    vec3 silver=warm*sunGlow*(.17+.91*sm(.89,.21,illuminated));
    vec3 cloudColor=mix(vec3(.027,.058,.092),vec3(.122,.17,.23),1.-illuminated);
    c=mix(c,cloudColor+silver,opacity);
    float disk=length(d-lightDir);
    c+=vec3(1.,.52,.186)*(.4*exp(-disk*11.)+2.8*exp(-disk*48.));
    // The ocean already integrates the solar disc in its specular lobe.
    if(mirrorPass==0)c+=warm*17.*sm(.014,.01,disk);
    c+=lightBlue*flash*(.065+.123*cloud+.12*opacity);
    c=mix(horizonLight(mu),c,sm(0.,.054,h));
    frag=vec4(storm(c,d),1.);
}
