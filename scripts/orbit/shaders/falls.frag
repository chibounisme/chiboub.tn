in vec3 q,coord;
out vec4 frag;
void main(){
    float h=coord.z;
    float w=coord.y;
    float u=coord.x;
    vec2 turbulent=texture(noiseField,vec2(.068*u,.13*w)).ba-.5;
    float stream=u+turbulent.x*(.21+.47*h);
    vec2 ribbons=texture(noiseField,vec2(.31*stream,.022*w)).ba-.5;
    vec2 spray=texture(noiseField,vec2(2.38*mix(u,stream,.33)+.083*turbulent.y,.91*w)+.044*ribbons).ba-.5;
    float fringe=sm(1.,.32,abs(u)+.53*turbulent.y);
    float mask=.48-abs(stream)+.68*ribbons.x+.97*spray.y;
    float strands=sm(-.14,.4,mask)*sm(1.06,.49,h);
    float mist=sm(.2,.83,h)*(.32+turbulent.y+spray.x);
    float d=length(q-eye);
    float alpha=sat(strands+mist)*fringe*sm(1.,.91,h)*sm(1.,6.,d)*sm(23.8,23.51,t);
    vec3 foam=mix(vec3(.088,.182,.21),vec3(.82,1.18,1.32),strands);
    vec3 col=foam*(.54+1.38*ribbons.y+.84*spray.x)*(.62+sunlight(q)*.75);
    col+=vec3(.12,.46,.53)*exp(-h*6.)+vec3(.16,.2,.23)*mist;
    frag=vec4(air(col,q,normalize(q-eye),d),alpha);
}
