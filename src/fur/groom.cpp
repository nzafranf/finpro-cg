#include "fur/groom.hpp"

#include "core/shader.hpp"
#include "scene/model.hpp"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <random>

void Groom::release() {
    GLuint b[3] = {roots, points, infos};
    glDeleteBuffers(3, b);
    roots = points = infos = 0;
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
    std::printf("[groom] %d strands x %d segments (%.1f MB points)\n", count, segs,
                double(count) * (segs + 1) * 16.0 / 1e6);
}

void Groom::bind() const {
    glBindBufferBase(GL_SHADER_STORAGE_BUFFER, 2, roots);
    glBindBufferBase(GL_SHADER_STORAGE_BUFFER, 3, points);
    glBindBufferBase(GL_SHADER_STORAGE_BUFFER, 4, infos);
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
