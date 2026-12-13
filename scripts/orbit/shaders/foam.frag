in vec2 uv;
out vec4 frag;

vec2 bubbles(vec2 st,float count) {
    vec2 p=st*count;
    vec2 cell=floor(p);
    vec2 nearest=vec2(4.);
    for(int y=-1;y<=1;y++){
        for(int x=-1;x<=1;x++){
            vec2 offset=vec2(x,y);
            vec2 seed=textureLod(noiseField,(mod(cell+offset,count)+.5)/256.,0.).rg;
            vec2 delta=offset+.08+.84*seed-fract(p);
            float r=dot(delta,delta);
            nearest=vec2(min(r,nearest.x),min(nearest.y,max(nearest.x,r)));
        }
    }
    vec2 radius=sqrt(nearest);
    return vec2(sm(.162,.012,radius.y-radius.x),radius.x);
}

void main(){
    vec2 eddy=textureLod(noiseField,uv,1.).ba-.5;
    vec2 st=uv+.014*eddy+.0029*(textureLod(noiseField,uv*4.,0.).ba-.5);
    vec2 a=bubbles(st,26.);
    vec2 b=bubbles(st.yx+.32,64.);
    vec2 c=bubbles(st,157.);
    frag=vec4(a.x,.6*b.x+.4*c.x,.51*a.y+.31*b.y+.18*c.y,sat(.5+2.6*eddy.x));
}
