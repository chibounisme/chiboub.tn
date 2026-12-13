layout(location=0) out vec4 displacement;
layout(location=1) out vec4 chop;
layout(location=2) out vec4 ripples;

vec3 offsetAt(ivec2 cell,int size,int band){
    ivec2 index=(cell+size)%size+ivec2(0,band*size);
    return sampleField(index).xzy*vec3(1.36,1.,1.36);
}

vec4 gradients(ivec2 p,int size,int band){
    ivec2 x=ivec2(1,0);
    float scale=.5*float(size)/wavePeriods[band];
    vec3 dx=(offsetAt(p+x,size,band)-offsetAt(p-x,size,band))*scale;
    vec3 dz=(offsetAt(p+x.yx,size,band)-offsetAt(p-x.yx,size,band))*scale;
    vec3 normal=cross(vec3(0,0,1)+dz,vec3(1,0,0)+dx);
    vec2 slope=normal.xz/max(.43,normal.y);
    // Mipmaps retain the second moment of slopes and the horizontal Jacobian.
    return vec4(.5+slope,4.*dot(slope,slope),1.-.5*normal.y);
}

void main(){
    ivec2 p=ivec2(gl_FragCoord.xy);
    int size=textureSize(field,0).x;
    displacement=vec4(.5+offsetAt(p,size,0),1.);
    chop=gradients(p,size,0);
    ripples=gradients(p,size,1);
}
