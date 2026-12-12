in mat4 instanceMatrix;
in vec3 position;
in vec2 uv;
out vec3 point,tips;
out vec2 needle;
out float variety;

void main(){
    vec3 root=instanceMatrix[3].xyz;
    float phase=dot(root.xz,vec2(.43,.25));
    float gust=sin(phase+2.4*t)+.53*sin(3.7*t-phase*1.24);
    vec3 p=position;
    p.x+=.022*sq(p.y)*gust;
    p.y+=.037*length(p.xz)*sin(8.*t+phase+.61*p.y);
    point=(instanceMatrix*vec4(p,1.)).xyz;
    tips=(point-root)/length(instanceMatrix[1].xyz);
    needle=uv;
    variety=noise(root.xz*7.9);
    gl_Position=vp*vec4(point,1.);
}
