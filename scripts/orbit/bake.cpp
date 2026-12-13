#include <algorithm>
#include <array>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <limits>
#include <thread>
#include <vector>

using Vec = std::array<float, 3>;
using Pixel = std::array<uint8_t, 4>;
Vec operator+(Vec a, Vec b) { return {a[0]+b[0], a[1]+b[1], a[2]+b[2]}; }
Vec operator-(Vec a, Vec b) { return {a[0]-b[0], a[1]-b[1], a[2]-b[2]}; }
Vec operator*(Vec a, Vec b) { return {a[0]*b[0], a[1]*b[1], a[2]*b[2]}; }
Vec operator*(Vec v, float k) { return {v[0]*k, v[1]*k, v[2]*k}; }
float dot(Vec a, Vec b) { return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]; }
Vec cross(Vec a, Vec b) {
    return {a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]};
}
Vec unit(Vec v) { return v * (1.f / std::sqrt(std::max(1e-20f, dot(v,v)))); }

struct Triangle { Vec a, b, c; float material; };
struct Surface { Vec point, normal; };
struct Node {
    Vec lo{1e8f,1e8f,1e8f}, hi{-1e8f,-1e8f,-1e8f};
    int start, end, left = -1, right = -1, axis = 0;
};
std::vector<Triangle> mesh;
std::vector<Node> tree;
Vec sun;
std::array<uint8_t, 3> panorama[128][256];

Vec environment(Vec d) {
    float mu = std::max(0.f,dot(d,sun));
    if (d[1] < 0) return {.004f,.022f,.039f};
    int x = int(256.f*(std::atan2(d[0],-d[2])/6.2831853f+.565f)) & 255;
    int y = int(128.f*(.5f-.211f*std::asin(std::min(1.f,d[1]))));
    const auto& rgb = panorama[y][x];
    Vec c = Vec{float(rgb[0]),float(rgb[1]),float(rgb[2])}*(1.f/255.f);
    return c*c*c*c*12.f*(Vec{.31f,.41f,.49f}+Vec{.79f,.41f,.148f}*std::pow(mu,14.f));
}

int build(int start, int end) {
    int index = tree.size();
    tree.emplace_back();
    Node& node = tree.back();
    node.start = start;
    node.end = end;
    for (int i = start; i < end; i++) {
        for (Vec p : {mesh[i].a, mesh[i].b, mesh[i].c}) {
            for (int j = 0; j < 3; j++) {
                node.lo[j] = std::min(node.lo[j], p[j]);
                node.hi[j] = std::max(node.hi[j], p[j]);
            }
        }
    }
    if (end - start > 6) {
        Vec size = node.hi - node.lo;
        int axis = node.axis = std::max_element(size.begin(), size.end()) - size.begin();
        int mid = start + (end - start) / 2;
        auto center = [axis](const Triangle& t) { return t.a[axis] + t.b[axis] + t.c[axis]; };
        std::nth_element(mesh.begin()+start, mesh.begin()+mid, mesh.begin()+end,
            [&](const Triangle& a, const Triangle& b) { return center(a) < center(b); });
        node.left = build(start, mid);
        node.right = build(mid, end);
    }
    return index;
}

struct Ray {
    Vec p, d, inv;
    float limit;
    const Triangle* hit = nullptr;

    Ray(Vec from, Vec dir) : p(from), d(dir), inv{1/dir[0],1/dir[1],1/dir[2]},
        limit(dir[1] < 0 && p[1] > 0 ? -p[1]/d[1] : 1e6f) {}

    void trace(int index, bool shadow = false) {
        const Node& node = tree[index];
        Vec a = (node.lo-p)*inv, b = (node.hi-p)*inv;
        float near = 0, far = limit;
        for (int j = 0; j < 3; j++) {
            near = std::max(near, std::min(a[j],b[j]));
            far = std::min(far, std::max(a[j],b[j]));
        }
        if (near > far) return;
        if (node.left >= 0) {
            bool forward = d[node.axis] >= 0;
            trace(forward ? node.left : node.right, shadow);
            if (!shadow || !hit) trace(forward ? node.right : node.left, shadow);
            return;
        }
        for (int i = node.start; i < node.end; i++) {
            const Triangle& tri = mesh[i];
            Vec ab = tri.b-tri.a, ac = tri.c-tri.a;
            Vec h = cross(d,ac);
            float det = dot(ab,h);
            if (std::abs(det) < 1e-9f) continue;
            Vec s = p-tri.a;
            float u = dot(s,h)/det;
            if (u < 0 || u > 1) continue;
            Vec q = cross(s,ab);
            float v = dot(d,q)/det;
            if (v < 0 || u+v > 1) continue;
            float distance = dot(ac,q)/det;
            if (distance < .001f || distance >= limit) continue;
            limit = distance;
            hit = &tri;
            if (shadow) return;
        }
    }
};

Vec hemisphere(Vec n, float u, float v) {
    Vec x = unit(cross(n, std::abs(n[1]) < .9f ? Vec{0,1,0} : Vec{1,0,0}));
    float phi = 6.2831853f*v;
    return n*std::sqrt(1-u)+(x*std::cos(phi)+cross(n,x)*std::sin(phi))*std::sqrt(u);
}

Pixel integrate(Surface surface, uint32_t seed) {
    constexpr int samples = 1024;
    auto random = [&]() {
        seed ^= seed << 13;
        seed ^= seed >> 17;
        seed ^= seed << 5;
        return float(seed >> 8) / 16777216.f;
    };
    Vec light{};
    float open = 0;
    float spin = random();
    for (int i = 0; i < samples; i++) {
        Vec p = surface.point + surface.normal*.012f;
        Vec d = hemisphere(surface.normal, (i+.5f)/samples, spin+i*.618034f);
        Vec weight{1,1,1};
        for (int bounce = 0; bounce <= 5; bounce++) {
            Ray ray(p,d);
            ray.trace(0);
            if (!ray.hit && d[1] < 0 && p[1] > 0) {
                // Split the sea boundary into subsurface return and a reflected path.
                constexpr float ior = 1.333f;
                float air = -d[1], water = std::sqrt(1-(1-air*air)/(ior*ior));
                float s = (air-ior*water)/(air+ior*water);
                float r = (ior*air-water)/(ior*air+water);
                float reflectance = .5f*(s*s+r*r);
                light = light + weight*Vec{.007f,.037f,.052f}*(1-reflectance);
                weight = weight*reflectance;
                p = p + d*ray.limit;
                p[1] = .008f;
                d[1] = air;
                ray = Ray(p,d);
                ray.trace(0);
                if (!ray.hit) {
                    float glint = 4.f*std::pow(std::max(0.f,dot(d,sun)),48.f);
                    light = light + weight*Vec{2.92f,1.8f,.82f}*glint;
                }
            }
            if (!ray.hit) {
                if (!bounce) open++;
                light = light + weight*environment(d);
                break;
            }
            const Triangle& tri = *ray.hit;
            Vec n = unit(cross(tri.b-tri.a,tri.c-tri.a));
            if (dot(n,d) > 0) n = n*-1;
            p = p + d*ray.limit + n*.008f;
            int id = int(tri.material);
            if (id == 4 || id == 10) light = light + weight*Vec{.83f,.34f,.08f};
            if (bounce == 5) break;
            Vec albedo = id < 0 ? Vec{.14f,.17f,.18f} : Vec{.18f,.105f,.056f};
            if (id == 3 || id == 8) albedo = {.28f,.25f,.2f};
            if (id == 1 || id == 2 || id == 11) albedo = {.025f,.05f,.064f};
            weight = weight*albedo;
            float cosine = dot(n,sun);
            if (cosine > 0) {
                Ray shadow(p,sun);
                shadow.trace(0,true);
                if (!shadow.hit) light = light + weight*Vec{2.92f,1.8f,.82f}*cosine;
            }
            if (dot(weight,weight) < 1e-7f) break;
            float u = random();
            d = hemisphere(n,u,random());
        }
    }
    auto encode = [](float x) { return uint8_t(255*std::sqrt(std::clamp(x/samples,0.f,1.f))+.5f); };
    return {encode(light[0]),encode(light[1]),encode(light[2]),encode(open)};
}

template<typename T> bool readRecords(std::vector<T>& records, size_t count) {
    while (records.size() < count) {
        size_t start = records.size(), block = std::min(count-start, size_t(65536));
        records.resize(start+block);
        if (std::fread(records.data()+start,sizeof(T),block,stdin) != block) return false;
    }
    return true;
}

int main() {
    uint32_t sizes[2];
    if (!std::fread(&sun,sizeof(Vec),1,stdin) || !std::fread(sizes,sizeof(sizes),1,stdin)) return 1;
    if (!sizes[0] || !sizes[1] || sizes[0] > std::numeric_limits<int>::max()) return 1;
    if (std::fread(panorama,sizeof(panorama),1,stdin) != 1) return 1;
    std::vector<Surface> surfaces;
    if (!readRecords(mesh,sizes[0]) || !readRecords(surfaces,sizes[1])) return 1;

    tree.reserve(mesh.size()*2);
    build(0,mesh.size());
    std::vector<Pixel> output(surfaces.size());
    std::atomic<size_t> next{0};
    std::vector<std::thread> workers;
    for (unsigned i = 0; i < std::max(1u,std::thread::hardware_concurrency()); i++) {
        workers.emplace_back([&] {
            for (size_t j; (j = next++) < surfaces.size();) output[j] = integrate(surfaces[j],(j+1)*2654435769u);
        });
    }
    for (auto& worker : workers) worker.join();
    return std::fwrite(output.data(),sizeof(Pixel),output.size(),stdout) != output.size();
}
