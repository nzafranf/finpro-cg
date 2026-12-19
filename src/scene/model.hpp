#pragma once
#include "core/gl.hpp"

#include <glm/glm.hpp>
#include <glm/gtc/quaternion.hpp>
#include <string>
#include <vector>

// GPU layout of one skinned vertex. MUST match `SkinnedVertex` in shaders/common.glsl (std430).
struct SkinnedVertex {
    glm::vec4 pos;  // xyz world position (after skinning), w = 1
    glm::vec4 nrm;  // xyz world normal, w = 0
    glm::vec4 uv;   // xy texcoord, zw unused
};

// glTF 2.0 model (first mesh node, all triangle primitives) with skeletal animation.
// Skinning runs on the CPU (the test animals have a few thousand vertices) and the result is
// uploaded to an SSBO every frame, which the fur generation reads on the GPU.
// TODO(P1): move skinning to a compute shader if heavier characters are used.
class Model {
public:
    bool load(const std::string& path);
    void update(float timeSeconds);  // sample current clip, compute skinned vertices
    void upload() const;             // skinned vertices -> vertexBuffer
    void bind() const;               // SSBO 0 = vertices, SSBO 1 = indices

    int clip = 0;
    int clipCount() const { return int(clips_.size()); }
    const char* clipName(int i) const { return clips_[i].name.c_str(); }
    float clipDuration(int i) const { return clips_[i].duration; }

    const std::vector<SkinnedVertex>& skinned() const { return skinned_; }
    const std::vector<uint32_t>& indices() const { return indices_; }
    size_t triangleCount() const { return indices_.size() / 3; }

    glm::vec3 bmin{0.f}, bmax{0.f};  // bounds of the rest pose
    float diag() const { return glm::length(bmax - bmin); }
    glm::vec3 center() const { return 0.5f * (bmin + bmax); }

    GLuint albedoTex = 0;  // sRGB base colour (white if the model has none)
    glm::vec4 baseColorFactor{1.f};
    GLuint vertexBuffer = 0, indexBuffer = 0;

private:
    struct Node {
        int parent = -1;
        glm::vec3 t{0.f};
        glm::quat r{1.f, 0.f, 0.f, 0.f};
        glm::vec3 s{1.f};
        bool hasMatrix = false;
        glm::mat4 matrix{1.f};
    };
    struct Channel {
        int node = 0, path = 0, interp = 0;  // path: 0 T, 1 R, 2 S; interp: 0 linear, 1 step, 2 cubic
        std::vector<float> times;
        std::vector<glm::vec4> values;
    };
    struct Clip {
        std::string name;
        float duration = 0.f;
        std::vector<Channel> channels;
    };

    std::vector<Node> nodes_;
    std::vector<Clip> clips_;
    std::vector<int> joints_;
    std::vector<glm::mat4> invBind_;
    int meshNode_ = -1;
    bool hasNormals_ = true, hasSkin_ = false;

    std::vector<glm::vec3> bindPos_, bindNrm_;
    std::vector<glm::vec2> uv_;
    std::vector<glm::uvec4> jointIdx_;
    std::vector<glm::vec4> jointW_;
    std::vector<uint32_t> indices_;
    std::vector<uint32_t> weld_;  // vertex -> first vertex at the same rest position (smooth normals)
    std::vector<SkinnedVertex> skinned_;
};
