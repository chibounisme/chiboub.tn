in vec3 position;
in vec2 uv;
uniform vec4 pools[CASCADES];
out float plunge;
out vec2 rippleUV;
out vec3 pos,surface,tangent;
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
        // Keep the dense part of the grid on the breaking lip.
        vec2 u=abs(uv*2.-1.);
        vec2 fourth=u*u*u*u;
        vec2 edge=fourth*fourth*fourth;
        vec2 wing=edge*edge;
        vec2 band=u*vec2(21.,25.)+edge*18.+wing*106.+wing*wing*wing*wing*2180.;
        vec2 center=vec2(4.,eye.z-mix(18.5,10.5,sm(9.,10.74,t)));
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
        vec2 h=vec2(.052,0.);
        dx+=(punch(rest+h)-punch(rest-h)).xyz/(2.*h.x);
        dz+=(punch(rest+h.yx)-punch(rest-h.yx)).xyz/(2.*h.x);
    }
    plunge=0.;
    if(t<23.8 && abs(pos.x)<72.){
        for(int i=0;i<CASCADES;i++){
            vec2 delta=pos.xz-pools[i].xy;
            if(dot(delta,delta)>64.)continue;
            vec2 flow=pools[i].zw;
            float reach=1.42+4.41*length(flow);
            vec2 churn=textureLod(noiseField,pos.xz*.013-.026*flow*swellTime,1.).ba-.5;
            vec2 local=delta/reach-.27*flow;
            local-=.52*flow*dot(flow,local);
            float r=max(.035,length(local)+.49*churn.x);
            float pressure=sm(1.27,.24,r)*sm(23.8,23.51,t);
            float phase=17.2*r-4.73*swellTime;
            float crest=exp(-sq((r-.38)*4.37));
            float foam=pressure*(.58+.68*crest+1.36*churn.y)*(.46+.54*sm(.06,.31,r));
            plunge+=foam;
            pos.y+=pressure*(.27*crest-.24*sm(.4,.05,r)+.096*sin(phase)+.73*churn.x);
            vec2 slope=pressure*(.39*cos(phase)*local/max(.31,r)+1.47*churn);
            dx.y+=slope.x;
            dz.y+=slope.y;
        }
    }
    tangent=dx;
    surface=cross(dz,dx);
    // The vertical component is the Jacobian of the horizontal displacement.
    compression=clamp(1.-surface.y,-.5,1.);
    occlusion=vec2(0.);
    if(t>12. && t<22.)occlusion=whaleShadow()*sm(12.,12.81,t)*sm(22.,21.3,t);
    gl_Position=vp*vec4(pos,1.);
}
