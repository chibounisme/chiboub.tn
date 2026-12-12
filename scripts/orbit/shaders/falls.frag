in vec3 q,coord;
out vec4 frag;
void main(){
    float h=coord.z;
    float u=coord.x;
    float w=coord.y;
    float textureA=fbm(vec2(3.13*u,.78*w));
    float textureB=fbm(vec2(13.3*u+w*.41,w*1.8));
    float strands=.47*textureA+.38*textureB+.15*fbm(vec2(46.*u,w*3.4));
    float edge=sm(1.,.21,abs(u)+.47*(textureA-.5));
    float core=sm(.11,.77,strands)*edge;
    float mist=sm(.31,.84,h)*edge;
    float alpha=(.97*core+.19*mist)*sm(1.,.41,h);
    vec3 col=mix(vec3(.079,.309,.419),vec3(.81,1.46,1.53),core)*(.53+.58*textureA);
    col+=vec3(.38,.93,.86)*exp(-h*6.);
    frag=vec4(air(col,q,normalize(q-eye),length(q-eye)),alpha);
}
