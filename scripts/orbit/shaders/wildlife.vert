in vec3 position,normal;
in vec4 start,flight,_plume;
out vec3 pos, local, N, base;
flat out float kind;

mat2 rotateWing(float a) {
    float c=cos(a), s=sin(a);
    return mat2(c,-s,s,c);
}

void main() {
    float part=_plume.w;
    vec3 p=position, n=normal;
    vec4 origin=start;
    float dt=t-flight.w;
    float u=t-23.8-start.x*.37;
    float phase=flight.x+dt*18.;
    vec3 velocity=flight.xyz;
    float amplitude;
    if(part>2.5) {
        float split=sm(.02,1.92,u);
        float closing=sm(2.5,5.2,u);
        float spread=start.y>0.? 2.19*split-1.42*closing:-1.91*split-1.31*sm(24.72,26.41,t-start.x*.12)+1.19*closing;
        float turn=1.26*u+.4;
        origin.xyz=vec3(14.16-2.47*u+.22*sin(turn),-4.01+start.y+spread+.26*sin(turn),-6.75+start.z+1.24*sin(.66*u+.04));
        velocity=vec3(-2.47,.36*cos(turn),.818*cos(.66*u+.04));
        phase=18.81*t+flight.x;
        amplitude=.032;
    }else{
        origin.xyz+=dt*velocity+vec3(.46*sin(phase*.115),.38*cos(phase*.19),.81*cos(phase*.11));
        amplitude=.024+.49*sm(-.14,.80,sin(phase*.17));
    }
    vec3 ahead=normalize(velocity);
    vec3 side=normalize(cross(ahead,vec3(0,1,0)));
    float bank=.33*sin(phase*.21);
    vec3 up=cross(side,ahead)*cos(bank)+side*sin(bank);

    if (part>0.5 && part<1.5) {
        float hand=smoothstep(.32,.52,abs(p.z));
        float tip=smoothstep(.52,.73,abs(p.z));
        float side=sign(p.z);
        vec2 wrist=vec2(.076,side*.406), shoulder=vec2(.026,side*.055);
        float lag=-.18+amplitude*.54*sin(phase-1.53)+.038*tip*cos(phase*2.+side);
        mat2 bend=rotateWing(side*lag*hand);
        mat2 beat=rotateWing(side*(.074+amplitude*sin(phase)));
        p.yz=beat*(bend*(p.yz-wrist)+wrist-shoulder)+shoulder;
        n.yz=beat*bend*n.yz;
    } else if (part>2.5) {
        float u=clamp((.052-p.x)/.163,0.,1.);
        float swing=phase-2.36*u;
        p.z+=amplitude*u*u*sin(swing);
        float slope=-amplitude*u*(2.*sin(swing)-2.36*u*cos(swing))/.163;
        n.x-=slope*n.z;
    }
    mat3 body=mat3(ahead,up,cross(ahead,up));
    pos=origin.xyz+body*(p*origin.w);
    local=position;
    N=body*n;
    base=_plume.rgb;
    kind=part;
    gl_Position=vp*vec4(pos,1.);
}
