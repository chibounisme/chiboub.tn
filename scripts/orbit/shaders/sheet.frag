uniform sampler2D foamMap;
in vec3 pos,coord;
in float age;
out vec4 frag;

void main(){
    vec3 n=normalize(cross(dFdx(pos),dFdy(pos)));
    vec2 uv=vec2(atan(coord.x,coord.y)/PI,coord.z);
    vec2 roll=texture(noiseField,uv*vec2(.73,.21)).ba-.5;
    vec2 turbulent=uv*vec2(3.96,1.14)+roll*.067;
    vec2 tear=texture(noiseField,turbulent*.17).ba-.5;
    vec4 foam=texture(foamMap,turbulent+tear*.057);
    float time=age+tear.x*.91+.53*roll.y;
    float body=sm(.96,.13,time)*sm(0.,.139,age)*sm(.04,.18,coord.z)*sm(.99,.63,coord.z);
    float cover=sm(.37,1.04,body+.9*roll.x+1.81*tear.y+.52*foam.g+1.18*(foam.a-.5));
    float alpha=cover*sm(-.3,.28,pos.y)*sm(0.,.11,body);
    if(alpha<.003)discard;
    vec3 rd=normalize(pos-eye);
    float light=sunlight(pos)*(.24+.56*abs(dot(n,lightDir)));
    float through=pow(sat(dot(rd,lightDir)),12.);
    vec3 sea=vec3(.026,.127,.151)+vec3(.16,.37,.36)*through;
    vec3 froth=vec3(.112,.241,.31)+warm*(.083+light*.49+.19*through);
    vec3 col=mix(sea,froth,sat(.41+.28*foam.r+.4*foam.a+.94*tear.y+.46*roll.x));
    float film=sm(.04,.68,abs(dot(n,rd)));
    frag=vec4(col,alpha*film*(.09+.29*body)*(.59+1.13*foam.g));
}
