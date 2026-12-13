uniform highp sampler3D grain;
uniform vec3 sprayShutter;
in vec3 q;
in float sunlightFraction,level;
flat in vec3 source,impact;
out vec4 frag;

void main(){
    float d=length(q-eye);
    vec3 ray=(q-eye)/d;
    float h=sqrt(max(0.,1.-q.y/source.y));
    float flight=sqrt(source.y/4.905);
    vec2 path=impact.xz-source.xz-wind;
    vec2 forward=normalize(path);
    mat2 frame=mat2(forward.y,forward.x,-forward.x,forward.y);
    vec2 offset=q.xz-centerline(source,impact,h);
    vec2 direction=ray.xz+(path+2.*h*wind)*ray.y/(2.*source.y*max(.04,h));
    float chord=-2.*dot(offset,direction)/max(.16,dot(direction,direction));
    if(chord<=0.)discard;

    float glow=pow(sat(dot(ray,lightDir)),8.);
    vec3 ambient=irradiance(q,vec3(0,1,0)).rgb+vec3(.069,.078,.091)+flash*lightBlue;
    vec3 key=mix(warm,vec3(1.),.31)*(.31+.78*glow)*sunlightFraction;
    float stride=chord/14.;
    vec3 scattering=vec3(0.);
    float through=1.;
    // Interleave release times across the open shutter as the ray traverses the jet.
    for(int i=0;i<14;i++){
        vec3 p=q+ray*((float(i)+.5)*stride);
        float age=sqrt(max(0.,1.-p.y/source.y));
        vec2 local=frame*(p.xz-centerline(source,impact,age))/jetRadius(impact.y,age);
        float shutter=(float((i*5)%14)-6.5)/14.;
        float parcel=age*flight-swellTime+.91*source.z+shutter*sprayShutter.x;
        vec3 uvw=vec3(local*vec2(3.3,2.1),parcel*9.7);
        vec3 drift=textureLod(grain,uvw/32.,0.).rgb-.5;
        uvw+=drift*(.16+.86*age);
        vec3 fold=textureLod(grain,uvw*vec3(.13,.094,.226),0.).rgb-.5;
        vec2 st=vec2(local.x,parcel)+age*(.32*drift.xz+.119*fold.yz);
        vec2 threads=textureLod(noiseField,st*vec2(.09,.177),.38).ba-.5;
        vec2 detail=textureLod(noiseField,st*vec2(.37,.72)+.051*threads,0.).ba-.5;
        vec2 jet=local+(.16+.58*age)*drift.xy+age*(.37*fold.yz+.41*threads.xy);
        float speed=sqrt(sq(1.95)+sq(9.81*age*flight));
        jet.y*=mix(2.1,1.18,age);
        float r=length(jet);
        float churn=.38*drift.z+.31*fold.x+1.02*threads.x+.96*detail.x;
        float radius=.49*sqrt(1.95/speed)+.22*age;
        float core=sm(radius+.12,radius-.09,r-churn)*sm(.96,.67,length(local));
        float stream=length(local*vec2(1.,2.1)+drift.xy*.21);
        core=max(core,.68*sm(radius,.09,stream)*sm(.89,.29,age));
        float fringe=sm(.97,.21,r-.29*churn)*sm(-.19,.31,churn+.17*fold.z);
        float density=(core*(2.54-1.74*age)+fringe*.36)*sm(-.45,.62,p.y-level+.59*churn)*step(p.y,source.y);
        if(mirrorPass!=0)density*=step(0.,p.y);
        float opacity=1.-exp(-density*stride/impact.y);
        float depth=max(.0,radius-dot(jet,frame*lightDir.xz));
        float scatter=exp(-1.61*density*depth);
        float lit=sat(.43+.61*churn+.81*fold.y+1.37*threads.y+1.97*detail.y);
        vec3 light=ambient*(.13+1.26*lit)+key*(.061+scatter*(.14+1.49*lit*lit+.26*fringe));
        float white=sm(.043,.52,age+churn*.52);
        scattering+=through*opacity*light*mix(vec3(.28,.54,.63),vec3(.94,.99,1.),white);
        through*=1.-opacity;
        if(through<.015)break;
    }
    float alpha=1.-through;
    if(alpha<.003)discard;
    frag=vec4(air(scattering/alpha,q,ray,d),alpha*sm(23.8,23.51,t));
}
