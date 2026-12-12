in vec3 position,seed;
uniform float focal;
out vec4 light;
out float vapor;
void main() {
    gl_PointSize=1.;
    gl_Position=vec4(2.,2.,2.,1.);
    light=vec4(0.);
    vapor=0.;
    float a=position.x*2.*PI;
    vec2 dir=vec2(sin(a),cos(a));
    float h=position.y;
    float u=position.z;
    float r=seed.x;
    vec3 p;
    float fade=1.;
    float size=.017+.042*r*r;
    vec3 tint=vec3(.62,.86,1.);
    if (t>=23.5) {
        if(u>.41) return;
        p=vec3(12.*dir.x+7.,-16.*h,12.*dir.y-6.);
        p+=vec3(.71*cos(a+t),.32*(t-25.),.31*sin(3.*a+t));
        float drift=sm(23.45,24.02,t);
        float bubbles=sm(25.8,24.1,t);
        p=mix(p,vec3(4.+4.*dir.x,-6.*h,1.+7.*dir.y)+vec3(0.,(t-24.)*2.1,0.),bubbles);
        fade=drift*(.23+.48*bubbles)*sm(.1,1.5,-p.y);
        size*=.57+.78*bubbles;
    } else if (t>7. && t<11.55) {
        float z=9.+47.*h;
        float side=seed.y<.5?-1.:1.;
        vec2 base=vec2(side*(ridgeX(z)+1.2*(r-.5))-sin(z*.22)*1.59,z);
        vec3 crest=punch(base);
        if(crest.y<1.5) return;
        float age=fract(u+slow*(.84+.4*seed.z));
        p=vec3(base.x,0.,base.y)+crest;
        p+=age*vec3(-side*(1.1+1.6*seed.z)+dir.x,5.1+3.8*r-4.905*age,dir.y*2.);
        fade=sm(1.5,6.,crest.y)*sm(.0,.17,age)*sm(1.,.38,age);
        tint=mix(vec3(.07,.45,.56),vec3(.68,1.,1.2),r);
        size*=1.6;
        fade*=.74;
    } else if (t<12.2) {
        if(u>.18) return;
        float life=fract(r+.089*t);
        p=vec3(50.*dir.x+1.,h*36.-1.+5.*life,146.+125.*dir.y);
        tint=mix(vec3(1.,.41,.061),vec3(.06,.73,1.),seed.z);
        fade=sm(10.,6.,t)*sin(life*PI);
        size*=2.;
    } else {
        bool landing=t>19.;
        bool fin=landing&&seed.x<.09;
        bool nose=landing&&seed.x>=.09&&seed.x<.24;
        bool contact=fin||nose;
        float birth=landing?20.36+1.1*h:12.068+1.42*h;
        if(contact) birth=(fin?19.66:20.19)+.39*h;
        float age=landing?t-birth:slow-birth;
        if(age<0.||age>3.4) return;
        float energy=contact?(fin?.53:.72):(landing?1.27:1.);
        float shape=.84+.16*sin(8.*a+2.7*h)+.09*cos(21.*a+u);
        float speed=(4.9+7.1*u)*shape*energy;
        float reach=(1.04+h+(.57+3.91*seed.z)*age)*energy;
        vec2 impact=dir*reach*vec2(1.51,.87)+vec2(landing?4.82:-2.57,0.);
        if(contact)impact=(fin?vec2(3.54,-.3):vec2(9.58,-.29))+dir*reach*.96;
        float y=(landing?.46:.16)+speed*age-4.905*age*age;
        if(y<-.2) return;
        p=vec3(impact.x+.54*age,y,impact.y);
        size*=1.1+2.4*pow(seed.y,4.);
        tint=mix(vec3(.086,.24,.36),vec3(.78,.91,1.),.18+.76*seed.y)+flash*.28;
        fade=sm(-.16,1.34,y)*sm(3.27,1.06,age)*(.61+.32*seed.x)*sm(0.,.043,age);
    }
    if(t>7.&&t<23.5&&seed.z<.067) {
        vapor=1.+r*81.;
        size=.36+seed.y*.83;
        fade*=.12;
    }
    vec4 clip=vp*vec4(p,1.);
    if(clip.w<.27) return;
    gl_Position=clip;
    float width=focal*size/clip.w;
    gl_PointSize=clamp(width,1.,48.);
    light=vec4(tint,fade*sm(.27,1.29,clip.w)*sat(width*width));
}
