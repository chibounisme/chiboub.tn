uniform sampler2D currentFrame,priorFrame;
uniform highp sampler2D sceneDepth;
uniform mat4 reproject;
uniform float historyWeight;
in vec2 uv;
out vec4 frag;

void main(){
    float z=textureLod(sceneDepth,uv,0.).r;
    vec3 current=textureLod(currentFrame,uv,0.).rgb;
    frag=vec4(current,depthKey(z));
    if(historyWeight<=0.)return;
    vec4 prev=reproject*vec4(uv*2.-1.,2.*z-1.,1.);
    vec3 q=prev.xyz/prev.w*.5+.5;
    if(prev.w<=0. || any(lessThan(q,vec3(0.))) || any(greaterThan(q,vec3(1.))))return;
    vec4 last=textureLod(priorFrame,q.xy,0.);
    float same=sm(.012,.002,abs(last.a-depthKey(q.z)));
    if(same<=0.)return;

    // Limit the history to colors the current surface can still produce.
    vec3 a=textureLodOffset(currentFrame,uv,0.,ivec2(1,0)).rgb;
    vec3 b=textureLodOffset(currentFrame,uv,0.,ivec2(-1,0)).rgb;
    vec3 c=textureLodOffset(currentFrame,uv,0.,ivec2(0,1)).rgb;
    vec3 d=textureLodOffset(currentFrame,uv,0.,ivec2(0,-1)).rgb;
    vec3 low=min(current,min(min(a,b),min(c,d)));
    vec3 high=max(current,max(max(a,b),max(c,d)));
    vec3 center=.5*(low+high);
    vec3 delta=last.rgb-center;
    vec3 distance=abs(delta)/(.5*(high-low)+.001);
    vec3 clipped=center+delta/max(1.,max(max(distance.r,distance.g),distance.b));
    float change=abs(lum(clipped-current))/(.022+lum(current+clipped));
    float confidence=mix(1.,.36,sm(.125,.79,change));
    frag.rgb=mix(current,clipped,same*confidence*historyWeight);
}
