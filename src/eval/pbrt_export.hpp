#pragma once
#include "scene/model.hpp"

#include <glm/glm.hpp>
#include <string>
#include <vector>

// Writes a pbrt-v4 scene with EXACTLY the strands currently on screen (read back from the GPU),
// the skinned body mesh, the camera and the sun, so the real-time frame and the path-traced
// reference can be compared pixel-by-pixel with tools/eval/flip_eval.py.  Owner: P4.
struct PbrtExport {
    // camera
    glm::vec3 eye, target;
    float fovyDeg;
    int width, height;
    // geometry
    const std::vector<SkinnedVertex>* verts = nullptr;
    const std::vector<uint32_t>* indices = nullptr;
    std::vector<glm::vec4> points;  // strandCount * (segments+1)
    std::vector<glm::vec3> strandColors;  // linear RGB reflectance per strand (empty = hairColor for all)
    glm::vec3 hairColor{0.5f};
    int segments = 0;
    float rootWidth = 0, tipWidth = 0;
    glm::vec3 skinColor{0.3f};
    // material (pbrt "hair": Chiang et al. 2016 model)
    float eumelanin = 1.3f, betaM = 0.3f, betaN = 0.3f, alphaDeg = 2.f, eta = 1.55f;
    // lights
    glm::vec3 sunDir{0, 1, 0}, sunColor{1.f};
    float sunIntensity = 3.f, envIntensity = 1.f;
    std::string envName;    // HDRI file name; the Kaggle job converts it to env.pfm (equal-area, our orientation)
    float exposure = 1.f;   // tonemap exposure of the real-time frame (flip_eval uses the same)
    std::string sceneName;
    // render settings
    int spp = 1024, maxDepth = 64;
};

bool exportPbrt(const std::string& dir, const PbrtExport& e);
