in vec3 q,coord;
out vec4 frag;
void main(){
    if(mirrorPass!=0 && q.y<0.)discard;
    float h=coord.z;
    vec2 st=coord.xy;
    vec2 eddy=texture(noiseField,st*vec2(.024,.029)).ba-.5;
    st+=eddy*vec2(.41+.52*h,.13);
    vec2 ribbons=texture(noiseField,st*vec2(.079,.052)).ba-.5;
    vec2 spray=texture(noiseField,st*vec2(.52,.38)+.024*ribbons).ba-.5;
    vec2 fleck=texture(noiseField,st*vec2(1.09,1.42)+.046*spray).ba-.5;
    float mass=.44-abs(st.x)+1.77*ribbons.x+1.32*spray.y+1.3*fleck.x;
    float strands=sm(-.23,.31,mass);
    float froth=sm(.03,.58,h+.67*eddy.x+.77*ribbons.y);
    float fringe=sm(1.,.57,abs(coord.x));
    float d=length(q-eye);
    vec3 ray=(q-eye)/d;
    float cloud=sm(.38,.92,h)*sm(-.19,.24,spray.x+eddy.y)*.36;
    float alpha=fringe*(.93-.33*h)*sat(strands+cloud)*sm(1.032,.92,h)*sm(1.,6.,d)*sm(23.8,23.51,t);
    vec3 sky=irradiance(q,vec3(0,1,0)).rgb;
    float light=(.28+.72*softSun(q))*(.14+.29*pow(sat(dot(ray,lightDir)),6.));
    vec3 water=mix(vec3(.054,.19,.23),vec3(.89,1.,1.),.24+.71*froth);
    vec3 col=water*(sky*.79+warm*light+vec3(.037,.07,.12)+flash*lightBlue);
    col*=max(.18,.81+2.21*ribbons.y+1.74*spray.x+1.18*fleck.y+2.8*eddy.x+.56*cloud);
    frag=vec4(air(col,q,ray,d),alpha);
}
