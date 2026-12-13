uniform sampler2D foamMap;
in vec3 pos;
in vec2 coord;
in float density;
out vec4 frag;

void main(){
    vec3 normal=cross(dFdx(pos),dFdy(pos));
    float area=max(1.e-10,length(normal));
    vec3 n=normal/area;
    vec2 dx=dFdx(coord),dy=dFdy(coord);
    float thickness=abs(dx.x*dy.y-dx.y*dy.x)/area;
    vec2 st=coord*vec2(1.,.64);
    vec2 roll=texture(noiseField,st*.092).ba-.5;
    vec2 fold=texture(noiseField,st*.31+.023*roll).ba-.5;
    vec4 froth=texture(foamMap,st+.19*roll+.046*fold);
    float holes=1.86*roll.x+2.31*fold.y+.61*froth.g+.82*(froth.a-.5);
    float base=sm(2.28,.42,pos.y)*sm(.04,.57,density);
    float cover=sm(.57,1.09,density+.36*base+holes)*sm(.0,.22,density);
    if(cover<.003)discard;
    vec3 delta=pos-eye;
    vec3 rd=normalize(delta);
    float facing=abs(dot(n,rd));
    float back=pow(sat(dot(rd,lightDir)),9.);
    float sun=sunlight(pos)*whaleLight(pos);
    float depth=thickness*(9.47+6.31*base)/max(.22,facing);
    float scattered=1.-exp(-depth);
    float shadow=exp(-.37*base*depth);
    vec3 sky=irradiance(pos,vec3(0,1,0)).rgb;
    vec3 direct=warm*sun*(.12+.36*abs(dot(n,lightDir))+.41*back)*(.29+.71*shadow);
    vec3 water=vec3(.016,.076,.098)+sky*(.13+.32*sq(1.-facing));
    vec3 foam=vec3(.061,.098,.137)+sky*.59+direct;
    float bubbles=sat(.45+.37*froth.r+.74*fold.x+.83*roll.y+.28*density+.19*scattered);
    vec3 color=mix(water,foam,bubbles);
    frag=vec4(air(color,pos,rd,length(delta)),cover*scattered);
}
