#pragma once
#include "core/gl.hpp"

#include <glm/glm.hpp>
#include <string>
#include <vector>

class Model;
class Shader;

// ============================================================================================
//  SHARED GPU LAYOUTS: the contract between geometry (P2), shading (P3), dynamics and
//  evaluation (P4). Mirrors shaders/common.glsl (std430). Change both files together.
//
//  SSBO 0  SkinnedVertex verts[]           (Model)        skinned mesh, rewritten every frame
//  SSBO 1  uint indices[]                  (Model)        triangle list
//  SSBO 2  StrandRoot roots[strandCount]   (Groom)        static: where each strand grows
//  SSBO 3  vec4 points[strandCount*(segments+1)]          strand polylines, root first;
//                                                         xyz = world pos, w = t in [0,1]
//  SSBO 4  StrandInfo infos[strandCount]   (Groom)        per-strand data written with points
//  SSBO 5  vec4 rootNormals[strandCount]   (Groom)        xyz = surface normal at the root (shading),
//                                                         w unused; written with points
//
//  Producers of `points`: shaders/strand_gen.comp (static groom following the skin), or
//  Groom::loadHair (external benchmark grooms: static, uploaded once, no mesh needed).
//  Dynamics (stretch goal) replaces/extends that pass but must keep this layout, so the
//  renderer and the pbrt exporter keep working unchanged.
// ============================================================================================
struct StrandRoot {
    uint32_t tri;  // triangle index (into indices / 3)
    float b1, b2;  // barycentric coordinates of vertices 1 and 2 (b0 = 1 - b1 - b2)
    uint32_t seed; // per-strand random seed (length, direction jitter, LOD rank)
};
struct StrandInfo {
    glm::vec2 rootUV;  // texcoord at the root (fur colour comes from the albedo texture)
    float length;      // world length of this strand
    float lodRank;     // uniform random in [0,1): strand is drawn if lodRank < keep fraction
};
static_assert(sizeof(StrandRoot) == 16 && sizeof(StrandInfo) == 16, "std430 layout");

class Groom {
public:
    // Area-weighted random roots on the rest-pose mesh. Deterministic for a given seed.
    void build(const Model& model, int strandCount, int segments, uint32_t seed = 1234u);
    // External groom from a Cem Yuksel .hair file, resampled to segments per strand by arc
    // length. Static (no strand_gen pass). upZ rotates Z-up files to our Y-up.
    bool loadHair(const std::string& path, int segments, bool upZ, uint32_t seed = 1234u);
    void generate(Shader& genShader) const;  // dispatch strand_gen.comp (Model must be bound)
    void bind() const;                       // SSBO 2, 3, 4, 5
    std::vector<glm::vec4> readPoints() const;
    void release();
    ~Groom() { release(); }

    int strandCount = 0, segments = 0;
    GLuint roots = 0, points = 0, infos = 0, normals = 0;
    bool external = false;                    // loaded from a file: skip strand_gen
    glm::vec3 bmin{0.f}, bmax{0.f};           // bounds (external grooms only)
    float meanLength = 0.f;                   // external grooms only
};
