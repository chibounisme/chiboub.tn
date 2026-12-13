uniform sampler2D spectrum;
uniform int span;
out vec4 frag;

vec2 multiply(vec2 a,vec2 b){
    return a.x*b+a.y*vec2(-b.y,b.x);
}

vec4 rotatePair(vec2 w,vec4 z){
    return w.x*z+w.y*z.yxwz*vec4(-1.,1.,-1.,1.);
}

vec4 evolve(ivec2 cell,int band,int size){
    ivec2 offset=ivec2(0,band*size);
    vec4 a=texelFetch(spectrum,cell+offset,0);
    vec4 b=texelFetch(spectrum,(size-cell)%size+offset,0);
    float angle=a.z*swellTime;
    vec2 phase=vec2(cos(angle),-sin(angle));
    vec2 h=.5*(multiply(a.xy,phase)+multiply(b.xy,phase)*vec2(1.,-1.));
    vec2 dir=vec2((cell+size/2)%size-size/2)*(2.*PI/wavePeriods[band])*a.w;
    // Pack horizontal displacement into one complex transform and height into the other.
    vec2 lateral=multiply(vec2(-dir.y,dir.x),h);
    return vec4(lateral,h);
}

void main(){
    int size=textureSize(spectrum,0).x;
    ivec2 p=ivec2(gl_FragCoord.xy);
    int band=p.y/size;
    ivec2 cell=ivec2(p.x,p.y%size);
    if(span==0){
        frag=evolve(cell,band,size);
    }else{
        // A radix-4 Stockham butterfly. The sign selects rows or columns.
        int width=abs(span);
        int i=span>0?cell.x:cell.y;
        ivec2 axis=span>0?ivec2(1,0):ivec2(0,1);
        ivec2 source=p+axis*((i/width)*(width/4)+i%(width/4)-i);
        ivec2 stride=axis*(size/4);
        float angle=2.*PI*float(i%width)/float(width);
        vec2 w=vec2(cos(angle),sin(angle));
        vec2 w2=multiply(w,w);
        vec4 even=sampleField(source)+rotatePair(w2,sampleField(source+2*stride));
        vec4 odd=sampleField(source+stride)+rotatePair(w2,sampleField(source+3*stride));
        frag=even+rotatePair(w,odd);
    }
#ifdef PACKED
    frag=(128.+127.*sign(frag)*sqrt(sqrt(abs(frag))))/255.;
#endif
}
