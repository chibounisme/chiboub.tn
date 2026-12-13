in vec3 q,N,local;
in vec4 indirect;
flat in int matID;
uniform vec3 guide;
in vec2 tile;
uniform sampler2D corrosion,brick,brickNormal,brickWeather;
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
    vec4 grain=texture(noiseField,tile*.259);
    vec4 scale=texture(noiseField,tile*.039);
    bool stone=matID==8 || matID==3;
    vec2 uv=tile*(stone?.32:.66);
    vec3 tint=stone?texture(brick,uv).rgb:texture(diffuseMap,uv).rgb;
    vec2 wear=stone?texture(brickWeather,uv).rg:texture(corrosion,uv).rg;
    vec3 detail=stone?texture(brickNormal,uv).xyz:texture(normalMap,uv).xyz;
    float mineral=lum(tint);
    float streak=texture(noiseField,tile*vec2(.13,.008)).b;
    float weather=sm(.39,.618,.13*scale.b+.18*grain.b+.21*streak+.48*(1.-tint.g));
    float pitting=sm(.59,.97,wear.x);
    detail=detail*2.-1.;
    detail.xy*=stone?.85:1.97;
    vec3 normal=normalBasis(n,q,uv,detail);
    normal=normalize(normal+(.092+.17*weather)*(grain.bab+.47*scale.aba+.29*grain.grg-.88));
    float scatter=dot(fwidth(normal),fwidth(normal));
    vec3 reflection=reflect(-v,normal);
    float facing=sat(dot(normal,v));
    float rim=pow(1.-facing,5.);
    vec3 sun=warm*softSun(q+n*.077)*(2.7+flash);
    float nl=sat(dot(lightDir,normal));
    vec3 diffuse=indirect.rgb*wear.x+lightBlue*flash*indirect.a+sun*nl;
    vec3 metal=vec3(.914,.548,.23)*(.52+.88*tint.r);
    vec3 paint=mix(vec3(.266,.113,.034),vec3(.033,.108,.093),weather)*(.73+.69*mineral);
    float polish=(1.-weather)*(.54+.37*pitting);
    float rough=clamp(.75*wear.y-.437*polish,.15,.74);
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
    }else if(stone){
        float mortar=0.;
        if(bridge)mortar=joint(vec2(atan(arc.x,arc.y)*(32./PI),(q.z-180.)*1.84+.5));
        float rain=sm(1.4,.2,local.y*.14)*(.61+.69*streak);
        paint=tint*tint*vec3(.88,1.01,1.14)*(.57+.54*wear.x-.51*mortar-.23*rain);
        polish=0.;
        rough=max(.29,wear.y-.36*rain);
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
    }else if(matID==4){
        float theta=atan(local.x,local.z)*(5./PI);
        float x=(fract(theta+.5)-.5)*length(local.xz)*(.2*PI);
        float y=mod(local.y-10.22,2.84)-1.72;
        vec2 pane=vec2(x/.148+y/.263,x/.148-y/.263);
        float border=sm(.91,.65,abs(y))*sm(.2,.12,abs(x));
        float glass=(.22+.78*border)*(.67+.61*grain.b);
        float amber=noise(floor(pane)+17.*vec2(floor(theta+.5),floor((local.y-10.22)/2.84))+.5);
        emission=mix(vec3(.48,.114,.025),vec3(1.,.535,.14),amber)*
            (1.-.94*joint(pane))*glass*(.61+1.18*scale.b);
        polish=0.;
        rough=.22;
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
        diffuse+=flame*(.08+.62*socket);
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
            float aa=clamp(fwidth(angle)*3.,.009,.36);
            float tick=sm(.065+aa,.065-aa,mark)*sm(.102,.089,abs(radius-3.37))*sm(.077,.137,abs(spoke));
            float bevel=min(.145-abs(plate.x),.664-abs(plate.y-.034));
            vec2 stud=vec2(plate.x,abs(plate.y-.034)-.55);
            float screw=length(stud);
            float w=max(.003,fwidth(screw)*.49);
            float head=sm(.043+w,.043-w,screw);
            float slot=sm(.006+w,.006-w,abs(dot(stud,vec2(.76,.65))))*head;
            float cut=max(sm(.011+w,.011-w,abs(bevel-.035)),head);
            float lip=sm(.007+w,.007-w,abs(bevel-.023))+head*sm(.041,.017,screw)*(1.-slot);
            float age=(1.-.67*cut)*sat(.29+.45*grain.b+.99*mineral);
            polish*=age;
            paint*=age;
            emission+=flame*(socket*(.142+.24*rim)*age+.19*tick+.27*lip);
        }
    }
    if(guideLight()>0.){
        vec3 light=guide-q;
        float spill=guideLight()*(.1+sat(dot(normal,normalize(light))))/(1.+dot(light,light));
        diffuse+=warm*spill*12.;
        emission+=warm*spill*1.55;
    }
    vec3 water=mix(vec3(.028,.065,.082),vec3(.152,.173,.19),sat(reflection.y+1.));
    vec3 env=mix(water,skyLight(reflection,1.32+rough*5.8),sm(-.09,.44,reflection.y));
    rough=sqrt(rough*rough+min(.13,.21*scatter));
    float nh=sat(dot(normal,normalize(v+lightDir)));
    float lobe=ggx(max(.02,facing),nl,nh,rough);
    vec3 spec=env*(1.-.57*rough)*(.32+.68*indirect.a)+sun*min(7.,lobe*nl);
    vec3 fresnel=mix(mix(vec3(.041),metal,polish),vec3(1.),rim*(1.-rough));
    vec3 col=diffuse*paint*(1.-polish)+spec*fresnel+emission;
    frag=vec4(air(col,q,-v,d),1.);
}
