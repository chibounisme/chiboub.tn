in vec3 position;
in vec2 uv;
out vec2 rippleUV;
out vec3 pos,surface;
out float compression,aeration;
out vec2 occlusion;

vec2 whaleShadow(){
    vec3 tail=(joints[6]*vec4(-4.9,0.,0.,1.)).xyz;
    vec3 axis=(joints[1]*vec4(4.53,0.,0.,1.)).xyz-tail;
    vec3 toTail=tail-pos;
    vec3 plane=axis-lightDir*dot(axis,lightDir);
    float along=sat(-dot(toTail,plane)/max(.001,dot(plane,plane)));
    vec3 shadow=toTail+axis*along;
    float distanceToLight=dot(shadow,lightDir);
    float radius=.56+.94*along;
    float edge=length(shadow-lightDir*distanceToLight)-radius;
    float sun=sm(.63+.07*max(0.,distanceToLight),-.42,edge)*sm(0.,1.6,distanceToLight);
    vec3 delta=toTail+axis*sat(-dot(toTail,axis)/dot(axis,axis));
    return vec2(sun,exp(-.088*dot(delta,delta)));
}

void main(){
    vec2 grid=position.xz;
    grid.y*=.57+.43*sm(46.,180.,abs(grid.y));
    vec2 rest=eye.xz+grid;
    if(t>7. && t<11.62){
        // Move the dense part of the grid ahead of the camera and across both lips.
        vec2 u=abs(uv*2.-1.);
        vec2 fourth=u*u*u*u;
        vec2 edge=fourth*fourth*fourth;
        vec2 wing=edge*edge;
        vec2 band=u*vec2(21.,25.)+edge*18.+wing*106.+wing*wing*wing*wing*2180.;
        band.x+=3.12*sm(0.,.34,u.x);
        vec2 center=vec2(0.,eye.z-mix(18.5,10.5,sm(9.,10.74,t)));
        rest=mix(rest,center+sign(grid)*band,sm(7.,8.37,t)*sm(11.62,10.89,t));
    }
    rippleUV=rest;
    vec3 dx,dz;
    pos=sea(rest,dx,dz);
    if(t<8. && pos.z>62. && pos.z<280. && abs(grid.x)<66.)pos.y+=runup(pos,dx,dz);
    aeration=0.;
    if(t>7. && t<24. && abs(rest.x)<46. && rest.y>-41. && rest.y<(t<11.62?61.:31.)){
        vec4 s=punch(rest);
        pos+=s.xyz;
        aeration=s.w;
        dx+=(punch(rest+vec2(.14,0.))-s).xyz/.14;
        dz+=(punch(rest+vec2(0.,.14))-s).xyz/.14;
        rippleUV+=s.xz;
    }
    surface=cross(dz,dx);
    // The vertical component is the Jacobian of the horizontal displacement.
    compression=clamp(1.-surface.y,-.5,1.);
    occlusion=vec2(0.);
    if(t>12. && t<22.)occlusion=whaleShadow()*sm(12.,12.81,t)*sm(22.,21.3,t);
    gl_Position=vp*vec4(pos,1.);
}
