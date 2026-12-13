uniform sampler2D mirror,coast,chopMap,slopes,foamMap;
uniform mat4 mirrorVP;
in vec2 rippleUV,flowUV,shutterOffset;
in vec3 pos,surface,tangent;
in float compression,aeration,plunge,windScale;
in vec3 occlusion;
out vec4 frag;

float waterReflectance(float airCos,float waterCos) {
    vec2 a=vec2(ior,1.)*airCos;
    vec2 w=vec2(1.,ior)*waterCos;
    vec2 r=(a-w)/(a+w);
    return .5*dot(r,r);
}

float penumbra(vec3 p,float foam){
    vec3 q=(animalVP*vec4(p,1.)).xyz*.5+.5;
    if(any(lessThan(q,vec3(0.)))||any(greaterThan(q,vec3(1.))))return 1.;
    float radius=.0017+.008*foam+.013*max(0.,q.z-.45);
    vec2 tap=vec2(.24,.97)*radius;
    q.z-=.00079;
    float sun=texture(animalDepth,q);
    for(int i=0;i<12;i++){
        tap=mat2(-.7374,.6755,-.6755,-.7374)*tap;
        sun+=texture(animalDepth,q+vec3(tap*sqrt((float(i)+.5)/12.),0.));
    }
    return mix(sun/13.,1.,foam*.61);
}

vec4 ripples(vec2 p,vec2 dx,vec2 dy){
    vec4 low=textureGrad(chopMap,p/wavePeriods.x,dx/wavePeriods.x,dy/wavePeriods.x);
    vec4 high=textureGrad(slopes,(p+shutterOffset)/wavePeriods.y,dx/wavePeriods.y,dy/wavePeriods.y);
    if(dot(shutterOffset,shutterOffset)>0.)
        high=.5*(high+textureGrad(slopes,(p-shutterOffset)/wavePeriods.y,dx/wavePeriods.y,dy/wavePeriods.y));
    vec2 a=low.xy-.5,b=high.xy-.5;
    float variance=max(0.,low.z*.25-dot(a,a))+max(0.,high.z*.25-dot(b,b));
    return vec4(a+b,variance*windScale,2.*(low.w-.5)+.6*(high.w-.5))*windScale;
}

vec3 currents(vec2 st,vec2 dx,vec2 dy){
    vec2 eddy=textureGrad(noiseField,st*.018,dx*.018,dy*.018).ba-.5;
    vec2 vein=textureGrad(noiseField,st*.063+.039*eddy,dx*.063,dy*.063).ba-.5;
    vec2 detail=textureGrad(noiseField,st*.172+.026*vein,dx*.172,dy*.172).ba-.5;
    return vec3(.72*eddy.x+.39*vein.y+.18*detail.y,.48*eddy.y+.64*vein.x+.24*detail.x,detail.y);
}

vec4 froth(vec2 st,vec2 dx,vec2 dy){
    vec2 warp=textureGrad(noiseField,st*.038,dx*.038,dy*.038).ba-.5;
    vec2 p=st*.358+.194*warp;
    vec4 sheet=textureGrad(foamMap,p,dx*.358,dy*.358);
    vec4 fine=textureGrad(foamMap,2.93*p.yx+.43,dx.yx*1.049,dy.yx*1.049);
    return .68*sheet+.32*fine;
}

void main(){
    vec3 delta=pos-eye;
    float d=length(delta);
    vec3 rd=delta/d;
    vec3 geom=normalize(surface);
    float wall=sm(.89,.48,abs(geom.y));
    vec2 du=dFdx(rippleUV),dv=dFdy(rippleUV);
    vec4 water=ripples(rippleUV,du,dv);
    vec2 flowX=dFdx(flowUV),flowY=dFdy(flowUV);
    vec3 turbulence=currents(flowUV,flowX,flowY);
    float tear=turbulence.x+.67*turbulence.y+.1*water.w;
    float crest=sm(.23,1.74,pos.y+1.39*tear);
    float breaks=sm(.27,.53,compression+.34*water.w+.41*tear+.08*crest);
    float foam=.67*breaks*sq(1.-wall)*windScale;
    float lace=0.;

    vec2 shore=(pos.xz+96.)/vec2(192.,384.);
    float boundary=sm(.5,.47,max(abs(shore.x-.5),abs(shore.y-.5)));
    // Shore distances at -1, 0 and +1 m, each covering the nearest 5 m of water.
    vec3 banks=texture(coast,shore).rgb;
    float rock=mix(1.,mix(banks.g,pos.y<0.?banks.r:banks.b,sat(abs(pos.y))),boundary);
    float contact=sm(.192,.025,rock+.36*turbulence.x+.21*water.x+.12*turbulence.y);
    float reef=sm(.61,.071,rock+.032*sin(rock*26.-t*1.7)+.73*tear);
    foam+=contact*(.27+.29*crest+.21*breaks)+reef*(.04+.53*sm(-.066,.14,turbulence.y-turbulence.x));
    foam+=plunge*(1.14+1.86*tear+.63*turbulence.z);
    foam+=aeration*max(.13,1.+1.73*tear+1.14*turbulence.z);
    if(foam>.005){
        vec4 film=froth(flowUV,flowX,flowY);
        lace=.72*film.x+.56*film.y;
        float voids=film.w+.84*turbulence.y+.72*turbulence.z+.37*(film.z-.43);
        float coverage=1.-exp(-1.51*foam);
        float holes=sm(.59,1.34,coverage+voids*.71+.28*lace);
        float edges=sm(.06,.48,coverage)*(.29+.71*lace);
        foam=sat(holes+.59*edges)*sat(.63+.39*film.w+.43*lace);
        foam=mix(foam,.94,.87*sm(.58,2.03,aeration+.61*tear));
    }
    vec3 tx=normalize(tangent);
    vec3 slope=tx*water.x+cross(tx,geom)*water.y;
    vec3 N=normalize(geom+slope*(1.+.39*wall));
    vec3 nx=dFdx(N),ny=dFdy(N);
    float variance=water.z+min(.041,.085*(dot(nx,nx)+dot(ny,ny)));
    if(shot==3){
        frag=vec4(underside(pos,rd,N,variance,foam),1.);
        return;
    }
    float facing=abs(dot(-rd,N));
    vec3 ref=reflect(rd,N);
    float haze=sm(15.,170.,d);
    vec4 projected=mirrorVP*vec4(pos+ref*max(6.,35.-pos.y),1.);
    vec2 uv=projected.xy/max(projected.w,.0001)*.5+.5;
    float blur=sqrt(variance);
    vec3 reflected=textureLod(mirror,uv,.33+blur*14.+haze*1.4).rgb;
    float edge=sm(.50,.42,max(abs(uv.x-.5),abs(uv.y-.5)))*step(0.,projected.w)*sm(-.29,.0,ref.y);
    if(edge<1.) {
        vec3 horizon=vec3(.006,.033,.047);
        if(ref.y>-.13)horizon=mix(horizon,skyLight(ref,2.3),sm(-.13,.31,ref.y));
        reflected=mix(horizon,reflected,edge);
    }
    float fresnel=waterReflectance(facing,sqrt(1.-(1.-sq(facing))/sq(ior)));
    float direct=softSun(pos)*(1.-.81*occlusion.x);
    if(shot==0||shot==2)direct*=penumbra(pos,foam);
    float backlit=pow(sat(dot(rd,lightDir)),9.);
    vec4 bounce=irradiance(pos+geom*.37,N);
    float shade=(.6+.4*sm(.02,.43,rock))*(.56+.44*bounce.a);
    float sky=.5+.5*N.y;
    vec3 depth=vec3(.0017,.013,.024)+vec3(.003,.018,.02)*sky;
    vec3 skylight=vec3(.59)+min(vec3(.81),bounce.rgb*vec3(1.29,1.06,.84));
    float scatter=crest*sat(.45+.47*tear+.36*water.x)*(.38+.62*sky);
    depth+=vec3(.003,.049,.061)*scatter*(.49+direct*backlit);
    depth+=vec3(.005,.058,.062)*(reef+plunge);
    depth*=skylight;
    float ridge=sm(.01,.56,aeration)*sm(.02,.91,pos.y+.37*wall);
    if(ridge>0.){
        float thickness=mix(2.61,.33,crest)+.41*tear;
        float path=max(.16,thickness)/max(.28,abs(dot(geom,waterSun())));
        vec3 beam=exp(-vec3(1.13,.236,.209)*path)*backlit*direct;
        depth+=ridge*vec3(.117,.294,.281)*beam*(.74+tear);
    }
    vec3 color=mix(depth,reflected,fresnel)*shade;
    vec3 halfRay=normalize(lightDir-rd);
    float sunAngle=sat(dot(lightDir,N));
    float sunRough=pow(.00029+.24*variance+.001*haze,.25);
    float sunF=.0204+.9796*pow(1.-sat(dot(lightDir,halfRay)),5.);
    float spec=ggx(max(.02,facing),sunAngle,sat(dot(N,halfRay)),sunRough)*sunAngle*sunF;

    vec3 clear=color;
    color=throughSurface(color,pos,rd,N,reflected,fresnel,shade,foam);
    color=mix(color,clear,occlusion.z);
    color+=warm*min(12.,spec*2.3)*shade*direct*sq(1.-foam)*sm(468.,116.,d);
    vec3 bubbles=bounce.rgb*(.38+.43*sky)+warm*direct*(.18+.66*mix(sunAngle,.24,.54*foam));
    bubbles+=vec3(.044,.086,.113)*sat(.34+aeration+.62*contact+plunge);
    bubbles+=vec3(.16,.174,.18)*sm(.21,.97,aeration)*(.73+.65*sky+1.15*tear);
    bubbles*=.74+.76*tear+.41*lace;
    bubbles*=1.-.23*occlusion.x;
    color=mix(color,bubbles,foam*(.94-.041*ridge));
    color*=1.-.37*occlusion.y*(1.-.67*foam);
    color=mix(color,vec3(.018,.044,.063)+.34*reflected,sm(155.,421.,d));
    color=air(color,pos,rd,d);
    frag=vec4(color,1.);
}
