uniform vec4 spectrum[64];
in vec2 uv;
out vec4 frag;
void main(){
    vec2 slope=vec2(0.);
    float compression=0.;
    for(int i=0;i<64;i++){
        vec4 wave=spectrum[i];
        float k=length(wave.xy)*2.*PI/14.;
        float phase=dot(wave.xy,uv)*(2.*PI)+wave.z-sqrt(9.81*k)*swellTime;
        slope-=normalize(wave.xy)*wave.w*cos(phase);
        compression+=wave.w*sin(phase);
    }
    // Mips retain the unresolved slope variance for the sun and reflection filters.
    frag=vec4(.5+slope,4.*dot(slope,slope),.5+compression);
}
