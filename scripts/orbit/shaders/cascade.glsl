const vec2 wind=vec2(1.06,.32);

vec2 centerline(vec3 source,vec3 pool,float h){
    return mix(source.xz,pool.xz,h)+wind*h*(h-1.);
}

float jetRadius(float width,float h){
    return width*(1.18+.38*exp(-8.*h))+(1.55*width+.46)*h*h;
}
