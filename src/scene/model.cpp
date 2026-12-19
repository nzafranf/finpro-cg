#define CGLTF_IMPLEMENTATION
#include <cgltf.h>
#include <stb_image.h>

#include "scene/model.hpp"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <functional>
#include <map>
#include <tuple>
#include <glm/gtc/matrix_transform.hpp>
#include <glm/gtc/type_ptr.hpp>

static GLuint makeTexture(const unsigned char* rgba, int w, int h) {
    GLuint t;
    int levels = 1 + int(std::floor(std::log2(float(std::max(w, h)))));
    glCreateTextures(GL_TEXTURE_2D, 1, &t);
    glTextureStorage2D(t, levels, GL_SRGB8_ALPHA8, w, h);
    glTextureSubImage2D(t, 0, 0, 0, w, h, GL_RGBA, GL_UNSIGNED_BYTE, rgba);
    glGenerateTextureMipmap(t);
    glTextureParameteri(t, GL_TEXTURE_MIN_FILTER, GL_LINEAR_MIPMAP_LINEAR);
    glTextureParameteri(t, GL_TEXTURE_MAG_FILTER, GL_LINEAR);
    glTextureParameteri(t, GL_TEXTURE_WRAP_S, GL_REPEAT);
    glTextureParameteri(t, GL_TEXTURE_WRAP_T, GL_REPEAT);
    return t;
}

bool Model::load(const std::string& path) {
    cgltf_options opt{};
    cgltf_data* data = nullptr;
    if (cgltf_parse_file(&opt, path.c_str(), &data) != cgltf_result_success) {
        std::fprintf(stderr, "[model] cannot parse %s (run tools/fetch_assets.py?)\n", path.c_str());
        return false;
    }
    if (cgltf_load_buffers(&opt, data, path.c_str()) != cgltf_result_success) {
        std::fprintf(stderr, "[model] cannot load buffers of %s\n", path.c_str());
        cgltf_free(data);
        return false;
    }

    // ---- nodes
    nodes_.assign(data->nodes_count, {});
    for (size_t i = 0; i < data->nodes_count; ++i) {
        const cgltf_node& n = data->nodes[i];
        Node& N = nodes_[i];
        if (n.parent) N.parent = int(n.parent - data->nodes);
        if (n.has_matrix) { N.hasMatrix = true; N.matrix = glm::make_mat4(n.matrix); }
        if (n.has_translation) N.t = glm::make_vec3(n.translation);
        if (n.has_rotation) N.r = glm::quat(n.rotation[3], n.rotation[0], n.rotation[1], n.rotation[2]);
        if (n.has_scale) N.s = glm::make_vec3(n.scale);
        if (n.mesh && meshNode_ < 0) meshNode_ = int(i);
    }
    if (meshNode_ < 0) {
        std::fprintf(stderr, "[model] %s has no mesh\n", path.c_str());
        cgltf_free(data);
        return false;
    }

    // ---- geometry (all triangle primitives of the first mesh node)
    const cgltf_node& mn = data->nodes[meshNode_];
    for (size_t pi = 0; pi < mn.mesh->primitives_count; ++pi) {
        const cgltf_primitive& p = mn.mesh->primitives[pi];
        if (p.type != cgltf_primitive_type_triangles) continue;
        const cgltf_accessor *pos = nullptr, *nrm = nullptr, *tex = nullptr, *jnt = nullptr, *wgt = nullptr;
        for (size_t a = 0; a < p.attributes_count; ++a) {
            const cgltf_attribute& at = p.attributes[a];
            switch (at.type) {
                case cgltf_attribute_type_position: pos = at.data; break;
                case cgltf_attribute_type_normal: nrm = at.data; break;
                case cgltf_attribute_type_texcoord: if (at.index == 0) tex = at.data; break;
                case cgltf_attribute_type_joints: if (at.index == 0) jnt = at.data; break;
                case cgltf_attribute_type_weights: if (at.index == 0) wgt = at.data; break;
                default: break;
            }
        }
        if (!pos) continue;
        if (!nrm) hasNormals_ = false;
        uint32_t base = uint32_t(bindPos_.size());
        for (size_t k = 0; k < pos->count; ++k) {
            float v[4] = {0, 0, 0, 0};
            cgltf_accessor_read_float(pos, k, v, 3);
            bindPos_.emplace_back(v[0], v[1], v[2]);
            float n[3] = {0, 1, 0};
            if (nrm) cgltf_accessor_read_float(nrm, k, n, 3);
            bindNrm_.emplace_back(n[0], n[1], n[2]);
            float t[2] = {0, 0};
            if (tex) cgltf_accessor_read_float(tex, k, t, 2);
            uv_.emplace_back(t[0], t[1]);
            cgltf_uint j[4] = {0, 0, 0, 0};
            if (jnt) cgltf_accessor_read_uint(jnt, k, j, 4);
            jointIdx_.emplace_back(j[0], j[1], j[2], j[3]);
            float w[4] = {1, 0, 0, 0};
            if (wgt) cgltf_accessor_read_float(wgt, k, w, 4);
            jointW_.emplace_back(w[0], w[1], w[2], w[3]);
        }
        if (p.indices)
            for (size_t k = 0; k < p.indices->count; ++k) indices_.push_back(base + uint32_t(cgltf_accessor_read_index(p.indices, k)));
        else
            for (size_t k = 0; k < pos->count; ++k) indices_.push_back(base + uint32_t(k));

        // base colour texture of the first textured primitive
        if (!albedoTex && p.material && p.material->has_pbr_metallic_roughness) {
            const auto& pbr = p.material->pbr_metallic_roughness;
            baseColorFactor = glm::make_vec4(pbr.base_color_factor);
            const cgltf_texture* t = pbr.base_color_texture.texture;
            if (t && t->image) {
                const cgltf_image* img = t->image;
                int w = 0, h = 0, c = 0;
                unsigned char* px = nullptr;
                if (img->buffer_view) {
                    const auto* bv = img->buffer_view;
                    const unsigned char* d = static_cast<const unsigned char*>(bv->buffer->data) + bv->offset;
                    px = stbi_load_from_memory(d, int(bv->size), &w, &h, &c, 4);
                } else if (img->uri) {
                    std::string dir = path.substr(0, path.find_last_of("/\\") + 1);
                    px = stbi_load((dir + img->uri).c_str(), &w, &h, &c, 4);
                }
                if (px) {
                    albedoTex = makeTexture(px, w, h);
                    stbi_image_free(px);
                }
            }
        }
    }
    if (!albedoTex) {
        const unsigned char white[4] = {255, 255, 255, 255};
        albedoTex = makeTexture(white, 1, 1);
    }

    // ---- weld map for normals: vertices at the same rest position (split only by UV seams or
    // flat shading, like the Fox, which has 3 unique vertices per triangle) share one smooth
    // normal. Without this, computed normals are per-face and fur directions jump at edges.
    {
        glm::vec3 lo(1e30f), hi(-1e30f);
        for (const auto& p : bindPos_) { lo = glm::min(lo, p); hi = glm::max(hi, p); }
        const float q = 1e-4f * std::max(glm::length(hi - lo), 1e-6f);
        std::map<std::tuple<long long, long long, long long>, uint32_t> firstAt;
        weld_.resize(bindPos_.size());
        for (uint32_t v = 0; v < bindPos_.size(); ++v) {
            const glm::vec3 k = glm::round(bindPos_[v] / q);
            auto key = std::make_tuple((long long)k.x, (long long)k.y, (long long)k.z);
            weld_[v] = firstAt.emplace(key, v).first->second;
        }
        std::printf("[model] %zu vertices weld to %zu positions for normals\n", bindPos_.size(), firstAt.size());
    }

    // ---- skin
    if (mn.skin) {
        hasSkin_ = true;
        const cgltf_skin* s = mn.skin;
        for (size_t j = 0; j < s->joints_count; ++j) {
            joints_.push_back(int(s->joints[j] - data->nodes));
            glm::mat4 m(1.f);
            if (s->inverse_bind_matrices) cgltf_accessor_read_float(s->inverse_bind_matrices, j, glm::value_ptr(m), 16);
            invBind_.push_back(m);
        }
    }

    // ---- animations
    for (size_t ai = 0; ai < data->animations_count; ++ai) {
        const cgltf_animation& a = data->animations[ai];
        Clip c;
        c.name = a.name ? a.name : ("clip " + std::to_string(ai));
        for (size_t ci = 0; ci < a.channels_count; ++ci) {
            const cgltf_animation_channel& ch = a.channels[ci];
            if (!ch.target_node) continue;
            Channel C;
            C.node = int(ch.target_node - data->nodes);
            if (ch.target_path == cgltf_animation_path_type_translation) C.path = 0;
            else if (ch.target_path == cgltf_animation_path_type_rotation) C.path = 1;
            else if (ch.target_path == cgltf_animation_path_type_scale) C.path = 2;
            else continue;  // morph weights not supported
            C.interp = ch.sampler->interpolation == cgltf_interpolation_type_step ? 1
                     : ch.sampler->interpolation == cgltf_interpolation_type_cubic_spline ? 2 : 0;
            const cgltf_accessor* in = ch.sampler->input;
            const cgltf_accessor* out = ch.sampler->output;
            for (size_t k = 0; k < in->count; ++k) {
                float t = 0;
                cgltf_accessor_read_float(in, k, &t, 1);
                C.times.push_back(t);
                c.duration = std::max(c.duration, t);
            }
            int comps = C.path == 1 ? 4 : 3;
            for (size_t k = 0; k < out->count; ++k) {
                float v[4] = {0, 0, 0, 0};
                cgltf_accessor_read_float(out, k, v, comps);
                C.values.emplace_back(v[0], v[1], v[2], v[3]);
            }
            c.channels.push_back(std::move(C));
        }
        clips_.push_back(std::move(c));
    }
    cgltf_free(data);

    // ---- rest pose, bounds, GPU buffers
    update(0.f);
    bmin = glm::vec3(1e30f);
    bmax = glm::vec3(-1e30f);
    for (const auto& v : skinned_) {
        bmin = glm::min(bmin, glm::vec3(v.pos));
        bmax = glm::max(bmax, glm::vec3(v.pos));
    }
    glCreateBuffers(1, &vertexBuffer);
    glNamedBufferStorage(vertexBuffer, skinned_.size() * sizeof(SkinnedVertex), skinned_.data(), GL_DYNAMIC_STORAGE_BIT);
    glCreateBuffers(1, &indexBuffer);
    glNamedBufferStorage(indexBuffer, indices_.size() * sizeof(uint32_t), indices_.data(), 0);
    std::printf("[model] %s: %zu verts, %zu tris, %d joints, %d clips, diag %.3f\n", path.c_str(), bindPos_.size(),
                triangleCount(), int(joints_.size()), clipCount(), diag());
    return true;
}

void Model::update(float time) {
    const size_t nn = nodes_.size();
    std::vector<glm::vec3> T(nn), S(nn);
    std::vector<glm::quat> R(nn);
    for (size_t i = 0; i < nn; ++i) { T[i] = nodes_[i].t; R[i] = nodes_[i].r; S[i] = nodes_[i].s; }
    std::vector<char> animated(nn, 0);

    if (clip >= 0 && clip < clipCount()) {
        const Clip& c = clips_[clip];
        float t = c.duration > 0.f ? std::fmod(time, c.duration) : 0.f;
        for (const auto& ch : c.channels) {
            const size_t n = ch.times.size();
            if (n == 0) continue;
            size_t k = 0;
            float f = 0.f;
            if (t >= ch.times.back()) { k = n - 1; }
            else if (t > ch.times.front()) {
                k = size_t(std::upper_bound(ch.times.begin(), ch.times.end(), t) - ch.times.begin()) - 1;
                f = (t - ch.times[k]) / std::max(1e-6f, ch.times[k + 1] - ch.times[k]);
            }
            size_t k1 = std::min(k + 1, n - 1);
            if (ch.interp == 1) f = 0.f;
            // cubic spline stores (in-tangent, value, out-tangent); we use the values with linear interpolation
            auto val = [&](size_t i) { return ch.interp == 2 ? ch.values[3 * i + 1] : ch.values[i]; };
            glm::vec4 a = val(k), b = val(k1);
            animated[ch.node] = 1;
            if (ch.path == 1) {
                glm::quat qa(a.w, a.x, a.y, a.z), qb(b.w, b.x, b.y, b.z);
                R[ch.node] = glm::normalize(glm::slerp(qa, qb, f));
            } else {
                glm::vec3 v = glm::mix(glm::vec3(a), glm::vec3(b), f);
                (ch.path == 0 ? T : S)[ch.node] = v;
            }
        }
    }

    std::vector<glm::mat4> G(nn);
    std::vector<char> done(nn, 0);
    std::function<void(int)> calc = [&](int i) {
        if (done[i]) return;
        const Node& N = nodes_[i];
        glm::mat4 L = (N.hasMatrix && !animated[i])
                          ? N.matrix
                          : glm::translate(glm::mat4(1.f), T[i]) * glm::mat4_cast(R[i]) * glm::scale(glm::mat4(1.f), S[i]);
        if (N.parent >= 0) { calc(N.parent); G[i] = G[N.parent] * L; }
        else G[i] = L;
        done[i] = 1;
    };
    for (size_t i = 0; i < nn; ++i) calc(int(i));

    const size_t nv = bindPos_.size();
    skinned_.resize(nv);
    std::vector<glm::mat4> J;
    if (hasSkin_) {
        J.resize(joints_.size());
        for (size_t j = 0; j < joints_.size(); ++j) J[j] = G[joints_[j]] * invBind_[j];
    }
    const glm::mat4 meshM = G[meshNode_];
    const uint32_t jmax = J.empty() ? 0 : uint32_t(J.size() - 1);
    for (size_t v = 0; v < nv; ++v) {
        glm::mat4 M = meshM;  // glTF: skinned meshes ignore the mesh node transform
        if (hasSkin_) {
            const glm::uvec4& ji = jointIdx_[v];
            const glm::vec4& w = jointW_[v];
            M = w.x * J[std::min(ji.x, jmax)] + w.y * J[std::min(ji.y, jmax)] + w.z * J[std::min(ji.z, jmax)] + w.w * J[std::min(ji.w, jmax)];
        }
        skinned_[v].pos = M * glm::vec4(bindPos_[v], 1.f);
        skinned_[v].nrm = glm::vec4(glm::normalize(glm::mat3(M) * bindNrm_[v]), 0.f);
        skinned_[v].uv = glm::vec4(uv_[v], 0.f, 0.f);
    }

    if (!hasNormals_) {  // area-weighted smooth normals from the skinned positions, shared across welded vertices
        std::vector<glm::vec3> acc(nv, glm::vec3(0.f));
        for (size_t i = 0; i + 2 < indices_.size(); i += 3) {
            uint32_t a = indices_[i], b = indices_[i + 1], c = indices_[i + 2];
            glm::vec3 n = glm::cross(glm::vec3(skinned_[b].pos - skinned_[a].pos), glm::vec3(skinned_[c].pos - skinned_[a].pos));
            acc[weld_[a]] += n; acc[weld_[b]] += n; acc[weld_[c]] += n;
        }
        for (size_t v = 0; v < nv; ++v) {
            const glm::vec3 n = acc[weld_[v]];
            float l = glm::length(n);
            skinned_[v].nrm = glm::vec4(l > 0 ? n / l : glm::vec3(0, 1, 0), 0.f);
        }
    }
}

void Model::upload() const {
    glNamedBufferSubData(vertexBuffer, 0, skinned_.size() * sizeof(SkinnedVertex), skinned_.data());
}

void Model::bind() const {
    glBindBufferBase(GL_SHADER_STORAGE_BUFFER, 0, vertexBuffer);
    glBindBufferBase(GL_SHADER_STORAGE_BUFFER, 1, indexBuffer);
}
