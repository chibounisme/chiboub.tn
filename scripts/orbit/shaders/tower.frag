in vec3 q,N,local;
flat in int matID;
uniform vec3 guide;
uniform sampler2D strata;
out vec4 frag;

float joint(vec2 cell){
    vec2 w=clamp(fwidth(cell),.001,1.);
    vec2 edge=abs(fract(cell+.5)-.5);
    vec2 line=1.-smoothstep(vec2(.018)-w*.5,vec2(.018)+w*.5,edge);
    return max(line.x*min(1.,.1/w.x),line.y*min(1.,.1/w.y));
}

void main(){
    if(mirrorPass==1 && q.y<0.)discard;
    vec3 v=normalize(eye-q);
    vec3 n=normalize(N);
    float d=length(q-eye);
    bool bell=local.y<1.8 && dot(local.xz,local.xz)<1.;
    vec2 tile=bell?local.xz*5.:local.xy+local.z*vec2(.74,.39);
    vec4 grain=texture(noiseField,tile*.259);
    vec4 scale=texture(noiseField,tile*.039);
    float mineral=lum(texture(strata,tile*.28).rgb);
    float streak=texture(noiseField,tile*vec2(.13,.008)).b;
    float weather=sm(.437,.643,.38*scale.b+.17*grain.b+.29*streak+.16*mineral);
    float pitting=sm(.14,.62,grain.g);
    vec3 normal=normalize(n+(.126+.24*weather)*(grain.bab+.47*scale.aba+.29*grain.grg-.88));
    float scatter=dot(fwidth(n),fwidth(n));
    vec3 reflection=reflect(-v,normal);
    float facing=sat(dot(normal,v));
    float rim=pow(1.-facing,5.);
    vec3 sun=warm*sunlight(q+n*.077)*(2.7+flash);
    float height=.52+.48*normal.y;
    vec3 sky=mix(vec3(.078,.128,.154),vec3(.426,.55,.72),height*height)*(1.+1.8*flash);
    vec3 irradiance=sky+sun*sat(dot(lightDir,normal));
    vec3 metal=vec3(.914,.548,.23);
    vec3 paint=mix(vec3(.266,.113,.034),vec3(.033,.108,.093),weather)*(.73+.69*mineral);
    float polish=(1.-weather)*(.54+.37*pitting);
    float rough=.59-.39*polish;
    vec3 emission=vec3(0.);
    vec2 arc=q.xy-vec2(0.,2.95);
    float r=length(arc);
    bool bridge=q.z>177. && r<14.5;
    if(matID==1 || matID==2 || matID==11){
        paint=mix(vec3(.021,.041,.059),vec3(.042,.096,.103),weather);
        polish=.09;
        rough=.29+.21*weather;
        if(bridge){
            float seam=abs(fract(atan(arc.x,arc.y)*(32./PI))-.5);
            float edge=abs(r-12.);
            float gilt=sm(.032,.006,abs(edge-.568))*sm(.49,.411,seam);
            polish+=.76*gilt;
            paint*=.56+.67*sm(.49,.32,seam)*sm(.72,.44,edge);
        }
    }else if(matID==8 || (matID==3 && !bell)){
        vec2 block=tile*vec2(1.09,2.28);
        if(bridge)block=vec2(atan(arc.x,arc.y)*(32./PI),(q.z-180.)*1.84+.5);
        else block.x+=floor(block.y)*.5;
        float mortar=joint(block);
        float grainStone=.53+1.3*mineral+.37*grain.b-.32*weather;
        paint=vec3(.237,.224,.199)*grainStone*(1.-.61*mortar);
        polish=0.;
        rough=.79;
    }else if(matID==10){
        float light=.48+scale.b*scale.b*1.12;
        emission=vec3(1.,.397,.085)*light;
        if(bridge){
            float bead=min(abs(r-11.03),abs(r-14.12));
            float lamp=sm(.183,.058,abs(r-12.));
            float amber=exp(-sq(bead*26.));
            emission*=.023+.81*amber+1.42*lamp;
            polish=.81-.44*weather;
        }
    }else if(matID==4 && !bell){
        float theta=atan(local.x,local.z)*(5./PI);
        float x=(fract(theta+.5)-.5)*length(local.xz)*(.2*PI);
        float y=mod(local.y-10.22,2.84)-1.72;
        vec2 pane=vec2(x/.148+y/.263,x/.148-y/.263);
        float border=sm(.91,.65,abs(y))*sm(.2,.12,abs(x));
        float glass=(.22+.78*border)*(.67+.61*grain.b);
        float tint=noise(floor(pane)+17.*vec2(floor(theta+.5),floor((local.y-10.22)/2.84))+.5);
        emission=mix(vec3(.48,.114,.025),vec3(1.,.535,.14),tint)*
            (1.-.94*joint(pane))*glass*(.61+1.18*scale.b);
        polish=0.;
        rough=.22;
    }else if(bell){
        metal=vec3(.974,.761,.318);
        polish=.9-.47*weather;
        rough=.17+.23*weather;
        float radial=length(local.xz);
        float rose=abs(radial-.355+.114*cos(12.*atan(local.z,local.x)));
        float chase=min(rose,abs(abs(radial-.36)-.148));
        float width=clamp(.5*fwidth(chase),.005,.06);
        float groove=sm(.012+width,.012-width,chase)*sm(-.32,-.26,local.y);
        emission=vec3(.244,.083,.022)*(.18+.91*scale.b)*(1.-.72*weather)*(1.-.85*groove);
        polish*=1.-.81*groove;
        paint*=1.-.93*groove;
    }

    vec3 delta=q-vec3(17.,26.8,82.);
    float rise=sm(4.23,5.38,t);
    if(dot(delta,delta)<25.){
        // Project onto the fixed dial before locating its twelve lamps.
        vec2 dial=vec2(dot(delta,vec3(.966,0.,-.260)),dot(delta,vec3(.128,.870,.477)));
        float angle=atan(dial.x,dial.y)*(6./PI);
        float spoke=fract(angle+.5)-.5;
        float radius=length(dial);
        float light=sm(0.,.27,1.27*rise-(.5+.142*dial.y));
        vec2 plate=vec2(spoke*radius*(PI/6.),radius-3.5);
        float socket=exp(-11.*dot(plate,plate));
        vec3 flame=vec3(1.,.327,.063)*(.063+light*1.83);
        irradiance+=flame*(.08+.62*socket);
        if(matID==7){
            float core=sq(sq(facing));
            float rimGlass=sm(.094,.025,abs(facing-.48));
            emission=flame*(.021+.39*rimGlass+core)*(.16+scale.b);
            emission+=vec3(1.,.731,.41)*light*core*core*5.7;
            polish=.064;
            rough=.16;
        }else if(matID==5){
            float sweep=exp(-sq(dial.y-8.*(t-5.59)));
            emission=flame*rise*(.015+.38*rim+.087*scale.b+sweep*(.067+.32*sq(sq(facing))));
            polish=.92-.34*weather;
        }else{
            float mark=abs(fract(angle*6.+.5)-.5);
            float tick=sm(.083,.037,mark)*sm(.102,.089,abs(radius-3.37))*sm(.077,.137,abs(spoke));
            float bevel=min(.145-abs(plate.x),.664-abs(plate.y-.034));
            float screw=length(vec2(plate.x,abs(plate.y-.034)-.55));
            float cut=max(sm(.012,.003,abs(bevel-.035)),sm(.048,.029,screw));
            float lip=sm(.009,.0,abs(bevel-.023))+sm(.034,.008,screw);
            float age=(1.-.67*cut)*sat(.34+.51*grain.b+.58*mineral);
            polish*=age;
            paint*=age;
            emission+=flame*(socket*(.142+.24*rim)*age+.141*tick+.116*lip);
        }
    }
    if(t<5.35){
        vec3 light=guide-q;
        float spill=(.1+sat(dot(normal,normalize(light))))/(1.+dot(light,light));
        irradiance+=warm*spill*12.;
        emission+=warm*spill*1.55;
    }
    vec3 water=mix(vec3(.028,.065,.082),vec3(.152,.173,.19),sat(reflection.y+1.));
    vec3 env=mix(water,skyLight(reflection,1.32+rough*5.8),sm(-.09,.44,reflection.y));
    float a2=sq(rough*rough)+min(.15,.24*scatter);
    float nh=sat(dot(normal,normalize(v+lightDir)));
    float lobe=a2/sq(1.+(a2-1.)*nh*nh);
    vec3 spec=env*(1.-.57*rough)+sun*min(7.,lobe*.137)*sat(dot(normal,lightDir));
    vec3 fresnel=mix(mix(vec3(.041),metal,polish),vec3(1.),rim*(1.-rough));
    vec3 col=irradiance*paint*(1.-polish)+spec*fresnel+emission;
    frag=vec4(air(col,q,-v,d),1.);
}
