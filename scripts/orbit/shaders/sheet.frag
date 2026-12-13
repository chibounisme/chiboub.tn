uniform sampler2D foamMap;
in vec3 pos;
in vec2 coord;
in float density;
out vec4 frag;

void main(){
    vec3 normal=cross(dFdx(pos),dFdy(pos));
    vec3 n=normalize(normal);
    vec2 dx=dFdx(coord),dy=dFdy(coord);
    float materialArea=abs(dx.x*dy.y-dx.y*dy.x);
    vec2 st=coord*vec2(1.,.57);
    vec2 roll=texture(noiseField,st*.092).ba-.5;
    vec2 fold=texture(noiseField,st*.31+.023*roll).ba-.5;
    vec4 froth=texture(foamMap,st+.19*roll+.046*fold);
    float holes=1.61*roll.x+1.38*fold.y+.58*froth.g+.83*(froth.a-.5);
    float cover=sm(.36,1.36,density+holes)*sm(.0,.22,density)*sm(-.31,.21,pos.y);
    if(cover<.003)discard;
    vec3 rd=normalize(pos-eye);
    float facing=abs(dot(n,rd));
    float back=pow(sat(dot(rd,lightDir)),9.);
    float sun=sunlight(pos);
    if(t>12.)sun*=whaleLight(pos);
    vec3 sky=irradiance(pos,vec3(0,1,0)).rgb;
    vec3 direct=warm*sun*(.09+.46*abs(dot(n,lightDir))+.21*back);
    vec3 water=vec3(.016,.076,.098)+sky*(.13+.32*sq(1.-facing));
    vec3 foam=vec3(.054,.087,.131)+sky*.45+direct+flash*lightBlue;
    float air=sat(.48+.46*froth.r+.74*fold.x+.83*roll.y+.36*density);
    // A stretched sheet has less water per unit area.
    float thickness=materialArea/max(1e-9,length(normal));
    float opacity=cover*(1.-exp(-thickness*(t<11.?5.7:7.3)))*sm(.02,.43,facing);
    frag=vec4(mix(water,foam,air),opacity);
}
