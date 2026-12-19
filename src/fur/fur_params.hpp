#pragma once
#include <cmath>
#include <glm/glm.hpp>

enum class FurMode : int { MeshOnly = 0, Shells = 1, Strands = 2, Hybrid = 3 };
enum class ShadingModel : int { KajiyaKay = 0, Scheuermann = 1, MarschnerKaris = 2, PbrtHair = 3 };

// GPU mirror of the `FurParams` uniform block in shaders/common.glsl (std140, binding 1).
// Only vec4/ivec4 members so the C++ and GLSL layouts trivially agree. Change both together.
struct FurParamsGPU {
    glm::vec4 base;    // rgb tint, a = root darkening
    glm::vec4 geom;    // x length, y root width, z tip width, w droop (gravity bend)
    glm::vec4 geom2;   // x lie-down, y length variation, z shell density, w shell thickness
    glm::vec4 shade;   // x spec shift, y spec exponent 1, z spec exponent 2, w spec strength
    glm::vec4 hair;    // x beta_m, y beta_n, z alpha (rad), w eta     (Marschner / pbrt hair)
    glm::vec4 light;   // xyz direction TO the sun, w intensity
    glm::vec4 light2;  // rgb sun colour, w environment intensity
    glm::ivec4 mode;   // x shading model, y segments per strand, z shell count, w strand count
    glm::vec4 lod;     // x near, y far (world), z shell opacity, w strand keep fraction
    glm::vec4 misc;    // x env max mip, y exposure, z time, w eumelanin
    glm::vec4 occl;    // x fur self-shadow density, y ambient occlusion at the root, zw unused
};

// Everything the UI edits. Lengths are absolute (world units); scaleTo() sets sensible
// defaults relative to the model size.
struct FurSettings {
    FurMode mode = FurMode::Strands;
    ShadingModel shading = ShadingModel::Scheuermann;

    int strandCount = 120000;
    int segments = 6;
    int shellCount = 32;

    float length = 0.f, rootWidth = 0.f, tipWidth = 0.f;
    float droop = 0.6f, lieDown = 1.2f, lengthVar = 0.4f;
    float shellDensity = 350.f, shellThickness = 0.8f;
    glm::vec3 tint{1.f};
    float rootDarken = 0.75f;  // albedo darkening at the root (pigment); occlusion is separate below

    // Cheap fur self-shadowing until deep opacity maps exist (see furTransmittance in hair_shading.glsl)
    float furDensity = 1.6f;  // Beer-Lambert density through the coat, per coat thickness
    float rootAO = 0.25f;     // ambient light reaching the root, relative to the tip

    // Sun shadow map (body + strands) and the ground shadow catcher
    bool shadows = true;
    int shadowRes = 2048;
    float shadowFurBias = 0.5f;  // in fur lengths: neighbours within this distance do not shadow
    float shadowSoftness = 1.5f; // PCF radius in texels
    bool ground = true;
    float groundShadow = 0.55f, groundAO = 0.45f;

    float specShift = 0.08f, specExp1 = 80.f, specExp2 = 20.f, specStrength = 0.25f;
    float betaM = 0.3f, betaN = 0.3f, alphaDeg = 2.f, eta = 1.55f, eumelanin = 1.3f;

    float sunAzimuthDeg = 40.f, sunElevationDeg = 35.f, sunIntensity = 2.5f;
    glm::vec3 sunColor{1.f, 0.96f, 0.9f};
    float envIntensity = 1.f;

    float lodNear = 1.5f, lodFar = 5.f;  // in model diagonals
    float minKeep = 0.08f;               // fraction of strands kept at lodFar in hybrid mode

    void scaleTo(float diag) {
        length = 0.035f * diag;
        rootWidth = 0.0012f * diag;
        tipWidth = 0.0002f * diag;
    }

    glm::vec3 sunDir() const {
        float az = glm::radians(sunAzimuthDeg), el = glm::radians(sunElevationDeg);
        return glm::vec3(std::cos(el) * std::sin(az), std::sin(el), std::cos(el) * std::cos(az));
    }
};
