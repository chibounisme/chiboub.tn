uniform sampler2D diffuseMap,normalMap;
vec3 normalBasis(vec3 n,vec3 pos,vec2 st,vec3 normal){
    vec3 t=dFdx(pos),b=dFdy(pos);
    vec2 u=dFdx(st),v=dFdy(st);
    vec3 t1=cross(b,n),t2=cross(n,t);
    vec3 T=t1*u.x+t2*v.x;
    vec3 B=t1*u.y+t2*v.y;
    float k=inversesqrt(max(max(dot(T,T),dot(B,B)),1.e-15));
    return normalize((T*normal.x+B*normal.y)*k+n*max(normal.z,.001));
}
