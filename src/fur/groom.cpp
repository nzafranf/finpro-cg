#include "fur/groom.hpp"

#include "core/shader.hpp"
#include "scene/model.hpp"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <random>

void Groom::release() {
    GLuint b[4] = {roots, points, infos, normals};
    glDeleteBuffers(4, b);
    roots = points = infos = normals = 0;
    external = false;
}

void Groom::build(const Model& model, int count, int segs, uint32_t seed) {
    release();
    strandCount = count;
    segments = segs;

    // Area-weighted triangle selection on the rest pose (so density is uniform on the body).
    const auto& v = model.skinned();
    const auto& idx = model.indices();
    const size_t nt = idx.size() / 3;
    std::vector<double> cdf(nt);
    double acc = 0;
    for (size_t t = 0; t < nt; ++t) {
        glm::vec3 a(v[idx[3 * t]].pos), b(v[idx[3 * t + 1]].pos), c(v[idx[3 * t + 2]].pos);
        acc += 0.5 * glm::length(glm::cross(b - a, c - a));
        cdf[t] = acc;
    }

    std::mt19937 rng(seed);
    std::uniform_real_distribution<double> U(0.0, 1.0);
    std::vector<StrandRoot> r(count);
    for (int s = 0; s < count; ++s) {
        double x = U(rng) * acc;
        uint32_t tri = uint32_t(std::min<size_t>(std::lower_bound(cdf.begin(), cdf.end(), x) - cdf.begin(), nt - 1));
        float su = float(std::sqrt(U(rng))), r2 = float(U(rng));  // uniform point in triangle
        r[s] = {tri, su * (1.f - r2), su * r2, uint32_t(rng())};
    }

    glCreateBuffers(1, &roots);
    glNamedBufferStorage(roots, r.size() * sizeof(StrandRoot), r.data(), 0);
    glCreateBuffers(1, &points);
    glNamedBufferStorage(points, size_t(count) * (segs + 1) * sizeof(glm::vec4), nullptr, 0);
    glCreateBuffers(1, &infos);
    glNamedBufferStorage(infos, size_t(count) * sizeof(StrandInfo), nullptr, 0);
    glCreateBuffers(1, &normals);
    glNamedBufferStorage(normals, size_t(count) * sizeof(glm::vec4), nullptr, 0);
    std::printf("[groom] %d strands x %d segments (%.1f MB points)\n", count, segs,
                double(count) * (segs + 1) * 16.0 / 1e6);
}

void Groom::bind() const {
    glBindBufferBase(GL_SHADER_STORAGE_BUFFER, 2, roots);
    glBindBufferBase(GL_SHADER_STORAGE_BUFFER, 3, points);
    glBindBufferBase(GL_SHADER_STORAGE_BUFFER, 4, infos);
    glBindBufferBase(GL_SHADER_STORAGE_BUFFER, 5, normals);
}

void Groom::generate(Shader& gen) const {
    gen.use();
    bind();
    glDispatchCompute(GLuint((strandCount + 63) / 64), 1, 1);
    glMemoryBarrier(GL_SHADER_STORAGE_BARRIER_BIT);
}

std::vector<glm::vec4> Groom::readPoints() const {
    std::vector<glm::vec4> p(size_t(strandCount) * (segments + 1));
    glMemoryBarrier(GL_BUFFER_UPDATE_BARRIER_BIT);
    glGetNamedBufferSubData(points, 0, p.size() * sizeof(glm::vec4), p.data());
    return p;
}

// ---------------------------------------------------------------------------------------------
// Cem Yuksel's HAIR format (www.cemyuksel.com/research/hairmodels): 128-byte header, then
// optional per-strand segment counts (uint16), points (float3), and optional per-point
// thickness / transparency / colour arrays, which we skip.
bool Groom::loadHair(const std::string& path, int segs, bool upZ, uint32_t seed) {
    FILE* f = std::fopen(path.c_str(), "rb");
    if (!f) { std::fprintf(stderr, "[groom] cannot open %s\n", path.c_str()); return false; }
    struct Header {
        char sig[4];
        uint32_t hairCount, pointCount, flags, defSegments;
        float defThickness, defTransparency, defColor[3];
        char info[88];
    } h{};
    static_assert(sizeof(Header) == 128, "HAIR header is 128 bytes");
    bool ok = std::fread(&h, sizeof h, 1, f) == 1 && std::memcmp(h.sig, "HAIR", 4) == 0 && (h.flags & 2u);
    std::vector<uint16_t> segCount;
    std::vector<float> pts;
    if (ok) {
        if (h.flags & 1u) {
            segCount.resize(h.hairCount);
            ok = std::fread(segCount.data(), 2, h.hairCount, f) == h.hairCount;
        } else {
            segCount.assign(h.hairCount, uint16_t(h.defSegments));
        }
    }
    if (ok) {
        pts.resize(size_t(h.pointCount) * 3);
        ok = std::fread(pts.data(), 4, pts.size(), f) == pts.size();
    }
    std::fclose(f);
    if (!ok) { std::fprintf(stderr, "[groom] %s is not a valid HAIR file\n", path.c_str()); return false; }

    auto P = [&](size_t i) {
        glm::vec3 p(pts[3 * i], pts[3 * i + 1], pts[3 * i + 2]);
        return upZ ? glm::vec3(p.x, p.z, -p.y) : p;
    };

    // Resample every strand to segs+1 points evenly spaced by arc length.
    std::vector<glm::vec4> out;
    std::vector<StrandInfo> info;
    std::vector<glm::vec3> roots3, first;
    out.reserve(size_t(h.hairCount) * (segs + 1));
    std::mt19937 rng(seed);
    std::uniform_real_distribution<float> U(0.f, 1.f);
    size_t base = 0;
    glm::vec3 lo(1e30f), hi(-1e30f);
    double lenSum = 0;
    std::vector<float> cum;
    for (uint32_t s = 0; s < h.hairCount; ++s) {
        const size_t n = size_t(segCount[s]) + 1;
        const size_t b = base;
        base += n;
        if (n < 2 || b + n > h.pointCount) continue;
        cum.assign(n, 0.f);
        for (size_t k = 1; k < n; ++k) cum[k] = cum[k - 1] + glm::length(P(b + k) - P(b + k - 1));
        const float L = cum[n - 1];
        if (L <= 0.f) continue;
        size_t j = 0;
        for (int k = 0; k <= segs; ++k) {
            const float target = L * float(k) / float(segs);
            while (j + 2 < n && cum[j + 1] < target) ++j;
            const float a = (target - cum[j]) / std::max(cum[j + 1] - cum[j], 1e-12f);
            const glm::vec3 p = glm::mix(P(b + j), P(b + j + 1), glm::clamp(a, 0.f, 1.f));
            out.emplace_back(p, float(k) / float(segs));
            lo = glm::min(lo, p);
            hi = glm::max(hi, p);
        }
        roots3.push_back(P(b));
        first.push_back(glm::normalize(P(b + 1) - P(b)));
        info.push_back({glm::vec2(0.f), L, U(rng)});
        lenSum += L;
    }
    if (info.empty()) { std::fprintf(stderr, "[groom] %s has no usable strands\n", path.c_str()); return false; }

    // Root "surface normal" for shading: no scalp/skin mesh is available, so blend the
    // outward direction from the root centroid with the strand's initial growth direction.
    glm::vec3 centroid(0.f);
    for (const auto& r : roots3) centroid += r;
    centroid /= float(roots3.size());
    std::vector<glm::vec4> nrm(roots3.size());
    for (size_t i = 0; i < roots3.size(); ++i) {
        glm::vec3 out1 = roots3[i] - centroid;
        out1 = glm::length(out1) > 1e-6f ? glm::normalize(out1) : glm::vec3(0, 1, 0);
        nrm[i] = glm::vec4(glm::normalize(out1 + first[i]), 0.f);
    }

    release();
    external = true;
    strandCount = int(info.size());
    segments = segs;
    bmin = lo;
    bmax = hi;
    meanLength = float(lenSum / double(info.size()));
    std::vector<StrandRoot> dummy(strandCount, StrandRoot{0u, 0.f, 0.f, 0u});
    glCreateBuffers(1, &roots);
    glNamedBufferStorage(roots, dummy.size() * sizeof(StrandRoot), dummy.data(), 0);
    glCreateBuffers(1, &points);
    glNamedBufferStorage(points, out.size() * sizeof(glm::vec4), out.data(), 0);
    glCreateBuffers(1, &infos);
    glNamedBufferStorage(infos, info.size() * sizeof(StrandInfo), info.data(), 0);
    glCreateBuffers(1, &normals);
    glNamedBufferStorage(normals, nrm.size() * sizeof(glm::vec4), nrm.data(), 0);
    std::printf("[groom] %s: %d strands (of %u), %u points -> %d segments each, mean length %.4g, %.1f MB\n",
                path.c_str(), strandCount, h.hairCount, h.pointCount, segs, meanLength,
                double(out.size()) * 16.0 / 1e6);
    return true;
}