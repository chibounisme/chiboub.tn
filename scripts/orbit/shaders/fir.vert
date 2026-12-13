in mat4 instanceMatrix;
in vec3 position;
in vec2 uv;
out vec3 point,tips;
out vec2 needle;
flat out float variety;

void main(){
    vec3 root=instanceMatrix[3].xyz;
    float height=length(instanceMatrix[1].xyz);
    variety=noise(root.xz*7.9);
    vec2 wind=vec2(.38,.925);
    float phase=.32*dot(root.xz,wind)-1.54*t;
    float gust=.41+.58*sin(phase)+.29*sin(2.31*phase+variety*4.);
    point=(instanceMatrix*vec4(position,1.)).xyz;
    point.xz+=wind*(.012*height*sq(max(0.,position.y))*gust);
    point.y+=.013*height*length(position.xz)*sin(3.7*t+phase+2.1*position.y);
    tips=(point-root)/height;
    needle=uv;
    gl_Position=vp*vec4(point,1.);
}
