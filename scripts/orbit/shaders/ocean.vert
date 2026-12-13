in vec3 position;
in vec2 uv;
uniform vec4 pools[CASCADES];
out vec2 rippleUV,flowUV,shutterOffset;
out vec3 pos,surface,tangent;
out float compression,aeration,plunge,windScale;
out vec3 occlusion;

void main(){
    vec2 grid=position.xz;
    grid.y*=.57+.43*sm(46.,180.,abs(grid.y));
    vec2 rest=eye.xz+grid;
    if(shot==0||shot==2){
        // Keep the finest grid spacing at the contact line, even with a long lens.
        vec2 u=vec2(2.*uv.x-1.,1.-2.*uv.y);
        vec2 fourth=u*u*u*u;
        vec2 edge=fourth*fourth*fourth;
        vec2 center=shot==0?divePoint:vec2(3.8,0.);
        rest=center+u*(vec2(20.,17.)+32.*fourth+92.*edge+2180.*edge*edge*edge);
    }
    rippleUV=rest;
    flowUV=rest-vec2(.097,.034)*t;
    windScale=mix(1.,.5,shelter(rest));
    vec3 dx,dz;
    pos=sea(rest,dx,dz);
    shutterOffset=vec2(0.);
    if(shot==0){
        // Project the dominant 8 m/s swell onto the sightline during the opening drift.
        vec3 ray=normalize(pos-eye),n=normalize(cross(dz,dx));
        vec3 velocity=8.*(vec3(0.,0.,1.)-dz);
        vec2 travel=velocity.xz+ray.xz*dot(n,velocity)/max(.12,-dot(n,ray))+vec2(.4,.7);
        shutterOffset=travel*sm(42.,23.,length(pos-eye))/max(300.,100.*length(travel));
    }
    if(shot!=3&&abs(pos.x)<94.&&pos.z> -94.&&pos.z<286.)pos.y+=runup(pos,dx,dz);
    aeration=0.;
    occlusion=vec3(0.);
    if(shot==0){
        vec2 print=pos.xz-divePoint;
        print+=vec2(-.14,.13)*(t-8.);
        float slick=sm(7.76,8.93,t)*exp(-dot(print,print)*.17);
        windScale*=1.-.62*slick;
    }
    vec2 offset=pos.xz-(shot==0?divePoint:vec2(4.,0.));
    if(dot(offset,offset)<34.*34.&&t<landing+13.){
        vec4 s=punch(pos.xz);
        pos.y+=s.y;
        flowUV-=s.xz;
        aeration=max(0.,s.w);
        if(abs(s.y)>.0001||s.w>.001){
            vec2 h=vec2(.061,0.);
            vec2 slope=vec2(punch(pos.xz+h).y-punch(pos.xz-h).y,
                            punch(pos.xz+h.yx).y-punch(pos.xz-h.yx).y)/(2.*h.x);
            dx.y+=dot(slope,dx.xz);
            dz.y+=dot(slope,dz.xz);
        }
        if(shot==2&&t>emergence){
            occlusion.z=sm(.002,.154,abs(s.y)+.82*s.w);
            float near=punch(pos.xz+lightDir.xz*.91).y-.91*lightDir.y;
            float far=punch(pos.xz+lightDir.xz*2.29).y-2.29*lightDir.y;
            occlusion.x=sm(.01,.47,max(near,far)-s.y);
            if(t>landing){
                float age=t-landing;
                float extent=3.84+1.32*age;
                vec2 center=vec2(6.24+1.32*age,-.64);
                vec3 samplePoint=pos+lightDir*max(0.,(pos.z-center.y)/-lightDir.z);
                float height=(.22+age*(10.56-4.31*age))*sm(0.,.31,age);
                float shade=sm(1.,.27,abs(samplePoint.x-center.x)/extent)*sm(height+.86,.23*height,samplePoint.y);
                occlusion.x=max(occlusion.x,shade*sm(-1.,2.,pos.z)*sm(2.45,1.3,age));
            }
        }
        if(shot==0||shot==2){
            vec3 tail=(joints[6]*vec4(-4.9,0.,0.,1.)).xyz;
            vec3 axis=(joints[1]*vec4(4.53,0.,0.,1.)).xyz-tail;
            vec3 delta=pos-tail;
            delta-=axis*sat(dot(delta,axis)/max(.001,dot(axis,axis)));
            occlusion.y=exp(-.12*dot(delta,delta));
        }
    }
    plunge=0.;
    for(int i=0;i<CASCADES;i++){
        vec2 delta=pos.xz-pools[i].xy;
        if(dot(delta,delta)>64.)continue;
        vec2 flow=pools[i].zw;
        float reach=1.42+4.41*length(flow);
        vec2 churn=textureLod(noiseField,pos.xz*.013-.026*flow*t,1.).ba-.5;
        vec2 local=delta/reach-.27*flow;
        local-=.52*flow*dot(flow,local);
        float r=max(.035,length(local)+.49*churn.x);
        float pressure=sm(1.27,.24,r);
        float phase=17.2*r-4.73*t;
        float crest=exp(-sq((r-.38)*4.37));
        plunge+=pressure*(.58+.68*crest+1.36*churn.y)*(.46+.54*sm(.06,.31,r));
        pos.y+=pressure*(.27*crest-.24*sm(.4,.05,r)+.096*sin(phase)+.73*churn.x);
        vec2 slope=pressure*(.39*cos(phase)*local/max(.31,r)+1.47*churn);
        dx.y+=slope.x;
        dz.y+=slope.y;
    }
    tangent=dx;
    surface=cross(dz,dx);
    compression=clamp(1.-surface.y,-.5,1.);
    gl_Position=vp*vec4(pos,1.);
}
