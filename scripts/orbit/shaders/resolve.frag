uniform sampler2D currentFrame,priorFrame;
uniform highp sampler2D sceneDepth;
uniform mat4 reproject;
uniform vec2 jitterUV;
uniform float historyWeight;
in vec2 uv;
out vec4 frag;

void main(){
    float z=textureLod(sceneDepth,uv,0.).r;
    vec2 p=uv-jitterUV;
    vec3 current=textureLod(currentFrame,p,0.).rgb;
    frag=vec4(current,depthKey(z));
    if(historyWeight<=0.)return;

    vec3 a=textureLodOffset(currentFrame,p,0.,ivec2(1,0)).rgb;
    vec3 b=textureLodOffset(currentFrame,p,0.,ivec2(-1,0)).rgb;
    vec3 c=textureLodOffset(currentFrame,p,0.,ivec2(0,1)).rgb;
    vec3 d=textureLodOffset(currentFrame,p,0.,ivec2(0,-1)).rgb;
    vec3 low=min(current,min(min(a,b),min(c,d)));
    vec3 high=max(current,max(max(a,b),max(c,d)));
    // Bilinear filtering adds f*(1-f) variance along each axis.
    vec2 f=abs(jitterUV)*vec2(textureSize(currentFrame,0));
    vec2 k=f*(1.-f);
    current=clamp(current+k.x*(current-.5*(a+b))+k.y*(current-.5*(c+d)),low,high);
    frag.rgb=current;

    vec4 prev=reproject*vec4(uv*2.-1.,2.*z-1.,1.);
    if(prev.w<=0.)return;
    vec3 q=prev.xyz/prev.w*.5+.5;
    if(any(lessThan(q,vec3(0.))) || any(greaterThan(q,vec3(1.))))return;
    vec4 last=textureLod(priorFrame,q.xy,0.);
    float same=sm(.008,.002,abs(last.a-depthKey(q.z)));
    // Foam, spray and glints can move without changing the underlying depth.
    float change=lum(abs(last.rgb-current))/(.022+lum(current+last.rgb));
    float weight=historyWeight*same*sm(.5,.06,change);
    if(weight<=0.)return;

    // Limit the history to colors the current surface can still produce.
    vec3 center=.5*(low+high);
    vec3 delta=last.rgb-center;
    vec3 distance=abs(delta)/(.5*(high-low)+.001);
    vec3 clipped=center+delta/max(1.,max(max(distance.r,distance.g),distance.b));
    frag.rgb=mix(current,clipped,weight);
}
