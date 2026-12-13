in vec3 param,pos,normal;
in float phase,coverage;
out vec4 frag;
void main(){
    float d=length(pos-eye);
    vec3 ray=normalize(pos-eye);
    float v=param.y;
    float pulse=.5+.5*sin(phase-3.*v);
    vec3 amber=vec3(1.33,.385,.189);
    vec3 ice=vec3(.22,.63,.97);
    vec3 key=waterSun();
    float lit=caustic(pos)*whaleLight(pos);
    vec3 light=irradiance(pos,normalize(normal)).rgb;
    vec3 scatter=light*vec3(.27,.63,.89)+vec3(.041,.13,.17)*lit;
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
        float forks=3.*channels+v*5.+.94*sin(8.*a+v*2.);
        float branches=exp(-sq(6.*sin(forks)))*sm(1.6,.17,fwidth(forks));
        float rim=exp(-sq((v-.959)*37.));
        float net=(.62*vein+.33*branches)*sm(.18,.54,v);
        vec2 lobe=abs(disc)-vec2(.118);
        vec2 sac=vec2(lobe.x+lobe.y,lobe.x-lobe.y);
        float gonad=length(sac*vec2(1.08,.87));
        float petals=exp(-sq((gonad-.132+.062*gel.y)*26.))*sm(-.105,.052,sac.x);
        float core=sm(.398,.0,v);
        float pearl=.39*net+.29*rim+.67*fresnel;
        float glow=(1.37*petals+core*.76+rim*.72+net)*(.46+.74*pulse);
        float side=sm(.37,.92,v);
        float radials=sin(32.*a+1.37*sin(13.*v+phase)+2.24*gel.y)*sm(1.97,.28,32.*fwidth(a));
        float tissue=sm(.24,.8,.43+gel.x+.36*gel.y+.09*radials);
        float glint=pow(sat(dot(reflect(ray,n),key)),47.);
        float translucency=.45+.55*abs(dot(key,n));
        vec3 gelColor=vec3(.038,.121,.21)+.49*scatter+.16*ice*tissue;
        hue=gelColor+ice*(1.76*pearl+.091*radials*side)+amber*glow;
        hue+=vec3(.23,.086,.24)*(.53+gel.x)*side;
        hue*=.53+translucency*(.57+1.51*lit);
        hue+=vec3(.96,1.21,1.38)*glint*(1.+2.3*lit);
        alpha=.14+.16*tissue+.44*pearl+.22*glow+.12*core+.29*glint;
    }else if(param.z>24.){
        float u=param.x*2.-1.;
        float lace=fbm(vec2(4.1*u,13.*v+phase*.29)+param.z);
        float fold=sin(34.*v+4.*u+phase+param.z*4.8+3.*lace);
        float edge=sm(.95,.54,abs(u)+.23*fold);
        float canal=exp(-sq((u+.25*fold)*5.));
        float hem=sm(.57,.94,abs(u)+.2*fold)*(.26+.74*lace);
        float veil=.37+.58*abs(dot(key,normalize(normal)));
        hue=(mix(ice,amber,.29+.17*fold+.28*pulse)+scatter)*(.29+lace+.49*canal+hem)*veil;
        alpha=(.31+.26*lace+.21*canal+.29*hem)*edge*sm(1.,.23,v);
    }else{
        float node=sm(.69,.998,cos(49.*v+phase+param.z));
        hue=mix(ice,amber,.28+.57*node)*(.51+.47*pulse+lit)+scatter*.45;
        alpha=(.49+.21*node)*sm(1.,.35,abs(2.*param.x-1.))*sm(1.,.37,v);
    }
    alpha*=sm(23.86,24.92,t)*sm(.46,2.,d)*sm(-.16,-.76,pos.y)*exp(-.029*d);
    frag=vec4(hue*exp(-vec3(.079,.042,.028)*d),sat(alpha*coverage));
}
