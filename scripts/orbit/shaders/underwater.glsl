uniform sampler2D transmission;
uniform highp sampler2D transmissionDepth;
uniform mat4 windowVP;
uniform float focal;

vec3 underside(vec3 pos,vec3 rd,vec3 N,float variance,float foam){
    float waterCos=sat(dot(N,rd));
    float k=1.-sq(ior)*(1.-sq(waterCos));
    float width=clamp(max(.5*fwidth(k),1.7*sqrt(variance)),.001,.24);
    vec3 inside=seaFog(vec3(0.),reflect(rd,N),80.);
    float sun=sunlight(pos);
    if(k> -width){
        // Filter the fraction of transmitting facets without bending the ray away from critical incidence.
        vec3 ray=normalize(ior*(rd-waterCos*N)+sqrt(max(0.,k))*N);
        float airCos=sqrt(.5*(max(0.,k-width)+k+width));
        vec2 a=airCos*vec2(ior,1.);
        vec2 b=waterCos*vec2(1.,ior);
        vec2 r=(a-b)/(a+b);
        float window=sm(-width,width,k)*(1.-.5*dot(r,r));
        float lod=.65+min(3.6,32.*sqrt(variance));
        vec3 sky=skyLight(ray,lod);
        vec4 skyDir=windowVP*vec4(ray,0.);
        if(all(lessThan(abs(skyDir.xy),vec2(skyDir.w)))){
            vec2 uv=.5*skyDir.xy/skyDir.w;
            vec4 origin=windowVP*vec4(pos,1.);
            float depth=viewDepth(textureLod(transmissionDepth,.5+uv,0.).r);
            vec4 coast=origin+skyDir*((depth-origin.w)/skyDir.w);
            vec2 at=.5*coast.xy/depth;
            vec2 edge=max(abs(uv),abs(at));
            sky=mix(sky,textureLod(transmission,.5+at,lod).rgb,sm(.5,.43,max(edge.x,edge.y)));
        }
        vec3 miss=rd+refract(-lightDir,N,1./ior);
        float cone=sq(.0035)+.48*variance;
        float disk=exp(-dot(miss,miss)/cone)*(.0018/cone)*sm(0.,.09,dot(N,lightDir));
        sky=.73*sky+warm*sun*disk;
        inside=mix(inside,sky,window);
    }
    vec3 froth=vec3(.14,.23,.25)+.21*warm*sun;
    return seaFog(mix(inside,froth,sat(foam)),rd,length(pos-eye));
}

float submergedGap(vec4 q){
    return viewDepth(textureLod(transmissionDepth,.5+.5*q.xy/q.w,0.).r)-q.w;
}

vec3 throughSurface(vec3 color,vec3 pos,vec3 rd,vec3 N,vec3 reflected,float fresnel,float shade,inout float foam){
    if(dot(rd,N)>=0. || foam>=1.)return color;
    vec3 ray=refract(rd,N,1./ior);
    vec4 start=windowVP*vec4(pos,1.);
    vec4 stepClip=windowVP*vec4(ray,0.);
    if(ray.y>=0. || stepClip.w<=0.)return color;
    float reach=shot==1?28.:22.;
    vec2 a=(animalVP*vec4(pos,1.)).xy;
    vec2 b=a+(animalVP*vec4(ray,0.)).xy*reach;
    if(any(greaterThan(min(a,b),vec2(1.))) || any(lessThan(max(a,b),vec2(-1.))))return color;

    // Bracket the first crossing in view depth, then refine the distance along the refracted ray.
    float previous=0., lastGap=1.;
    for(int i=1;i<=32;i++){
        float u=float(i)/32.;
        float d=reach*u*(.25+.75*u);
        vec4 q=start+stepClip*d;
        if(any(greaterThan(abs(q.xy),vec2(q.w))))break;
        float gap=submergedGap(q);
        if(gap<=0. && lastGap>0.){
            float path=d;
            for(int j=0;j<5;j++){
                float mid=.5*(previous+path);
                float test=submergedGap(start+stepClip*mid);
                if(test>0.)previous=mid;
                else{path=mid;gap=test;}
            }
            float error=-gap/stepClip.w;
            if(error<min(.24,path)){
                vec4 hit=start+stepClip*path;
                vec2 at=.5+.5*hit.xy/hit.w;
                float spread=.006*sqrt(path)+.039*sq(1.+dot(rd,N));
                float footprint=spread*path*focal/hit.w;
                vec4 skin=textureLod(transmission,at,log2(max(1.,footprint)));
                vec3 fog=seaFog(vec3(0.),ray,path);
                vec3 direct=skin.rgb*seaTransmission(path)/sq(ior);
                vec3 scatter=fog/seaFog(vec3(0.),ray,200.);
                vec3 water=color-reflected*fresnel*shade;
                float edge=sm(.5,.47,max(abs(at.x-.5),abs(at.y-.5)));
                float weight=edge*sm(reach,shot==1?13.:8.,path)*sm(.24,.07,error);
                return color+weight*((1.-fresnel)*shade*direct-skin.a*water*(1.-scatter));
            }
        }
        previous=d;
        lastGap=gap;
    }
    return color;
}
