in vec3 param,pos,normal;
in float phase,coverage;
out vec4 frag;
void main(){
    float d=length(pos-eye);
    vec3 ray=normalize(pos-eye);
    float v=param.y;
    float pulse=.5+.5*sin(phase-3.*v);
    vec3 amber=vec3(2.04,.44,.13);
    vec3 ice=vec3(.254,.706,1.07);
    float alpha;
    vec3 hue;
    if(param.z<.5){
        float a=param.x*2.*PI;
        vec2 disc=vec2(cos(a),sin(a))*v;
        vec2 gel=texture(noiseField,disc*.18+vec2(.019*phase,.0)).ba-.5;
        vec3 n=normalize(normal+vec3(gel*.22,.024*sin(8.*a)*v));
        float fresnel=pow(1.-sat(abs(dot(n,ray))),2.41);
        float channels=a*4.+.34*sin(9.*v+phase+4.*a)+.46*gel.x;
        float vein=exp(-sq(9.*sin(channels)));
        float branches=exp(-sq(6.*sin(3.*channels+v*5.+.94*sin(8.*a+v*2.))));
        float rim=exp(-sq((v-.959)*37.));
        float net=(.62*vein+.33*branches)*sm(.18,.54,v);
        vec2 lobe=abs(disc)-vec2(.118);
        vec2 sac=vec2(lobe.x+lobe.y,lobe.x-lobe.y);
        float gonad=length(sac*vec2(1.08,.87));
        float petals=exp(-sq((gonad-.132+.062*gel.y)*26.))*sm(-.105,.052,sac.x);
        float core=sm(.398,.0,v);
        float pearl=.49*net+.29*rim+.64*fresnel;
        float glow=(1.18*petals+core*1.07+rim*.79+net)*(.55+.69*pulse);
        hue=ice*(.21+.47*gel.y+2.17*pearl)+amber*glow;
        hue+=vec3(.273,.108,.31)*(.63+gel.x)*sm(.12,.81,v);
        alpha=.12+.21*gel.x+.44*pearl+.24*glow+.15*core;
    }else if(param.z>24.){
        float u=param.x*2.-1.;
        float lace=fbm(vec2(4.1*u,13.*v+phase*.29)+param.z);
        float fold=sin(34.*v+4.*u+phase+param.z*4.8+3.*lace);
        float edge=sm(.95,.54,abs(u)+.23*fold);
        float canal=exp(-sq((u+.25*fold)*5.));
        hue=mix(ice,amber,.23+.21*fold+.24*pulse)*(.28+lace+.49*canal);
        alpha=(.19+.21*lace+.21*canal)*edge*sm(1.,.23,v);
    }else{
        float node=sm(.69,.998,cos(49.*v+phase+param.z));
        hue=mix(ice,amber,.28+.57*node)*(.75+.41*pulse);
        alpha=(.49+.21*node)*sm(1.,.35,abs(2.*param.x-1.))*sm(1.,.37,v);
    }
    alpha*=sm(23.86,24.92,t)*sm(.46,2.,d)*sm(-.16,-.76,pos.y)*exp(-.029*d);
    frag=vec4(hue*exp(-vec3(.079,.042,.028)*d),sat(alpha*coverage));
}
