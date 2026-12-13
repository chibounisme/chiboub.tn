uniform sampler2D field;

vec4 sampleField(ivec2 p){
    vec4 value=texelFetch(field,p,0);
#ifdef PACKED
    // Keep small Fourier coefficients above the RGBA8 quantization floor.
    value=(value*255.-128.)/127.;
    value*=abs(value);
    value*=abs(value);
#endif
    return value;
}
