in vec2 uv;
out vec3 pos;
out vec2 coord;
out float density;

void main(){
    if(t<11.){
        float z=10.+43.*uv.x;
        float phase=breakerPhase(z,swellTime);
        vec2 base=vec2(ridgeX(z,swellTime)+.42,z);
        vec3 dx,dz;
        pos=sea(base,dx,dz)+breaker(base,swellTime).xyz;
        coord=vec2(.28*z,uv.y*.52-1.38*swellTime);
        vec2 strands=textureLod(noiseField,coord*.17,1.).ba-.5;
        float fall=uv.y*(1.38+1.21*strands.x);
        pos.x-=.012+fall*(.62+.46*strands.y);
        pos.y+=.79-fall*(1.+uv.y*.66);
        pos.z+=.21*strands.x;
        density=sm(-.47,-.16,phase)*sm(.41,.23,phase)*sm(10.96,10.08,t);
        density*=sm(.0,.37,uv.y)*sm(1.,.39,uv.y)*sm(.12,.86,pos.y);
    }else{
        float a=uv.x*(2.*PI);
        vec2 dir=vec2(sin(a),cos(a));
        vec3 velocity;
        float age;
        pos=eject(dir,uv.y,1.,age,velocity);
        coord=vec2(uv.x*(t>18.6?8.:4.),uv.y*1.54);
        float drain=age*(t>18.6?1.2:1.65);
        density=sm(0.,.049,age)*sm(1.47,.35,drain)*sm(0.,.17,uv.y)*sm(1.,.61,uv.y);
        if(t<18.6)density*=1.-.89*sm(-.03,.97,dir.y);
    }
    gl_Position=vp*vec4(pos,1.);
}
