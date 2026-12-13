in vec3 position;
out vec2 uv;
out float submersion;
out vec3 anchor;
uniform vec3 guide;
uniform vec4 lastBody, lastDrift;
uniform float focal, eclipse;
uniform vec2 viewSize;

void main() {
    uv=.5+.5*position.xy;
    gl_Position=vec4(position.xy,1.,1.);
    submersion=step(24.5,t);
    if(t>23.35 && t<=24.5 && mirrorPass==0)
        submersion=sm(.54,-.66,eye.y-surfaceHeight(eye.xz));

    anchor=vec3(0.);
    if(eclipse>0. && eclipse<1.){
        vec3 center=guide;
        float radius=0.;
        if(t>2.){
            float phase,pulse;
            vec3 axis;
            center=bellCenter(lastBody,lastDrift,phase,pulse,axis);
            radius=lastBody.w*(1.-.23*pulse);
        }
        vec4 clip=vp*vec4(center,1.);
        anchor=vec3(.5*clip.xy*viewSize,focal*radius)/(clip.w*min(viewSize.x,viewSize.y));
    }
}
