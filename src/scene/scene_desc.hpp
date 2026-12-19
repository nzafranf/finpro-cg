#pragma once
#include <glm/glm.hpp>
#include <string>

// A benchmark scene: what to load and how to light and frame it. Read from scenes/<name>.scene,
// a plain text file of "key value..." lines ('#' starts a comment). Paths are relative to the
// repo root. Every key is optional; see scenes/fox.scene for the full list. Owner: P1 / P4.
struct SceneDesc {
    std::string name = "fox";
    std::string model = "assets/Fox.glb";  // glTF body (skinned or static); "none" = hair only
    std::string hair;                      // Cem Yuksel .hair groom; empty = grow fur on the model
    std::string env = "assets/snowy_forest_path_01_2k.hdr";
    bool upZ = false;                      // hair file is Z-up
    bool ground = true;                    // ground shadow catcher under the model
    int clip = 1;                          // animation clip (-1 = rest pose)
    float animTime = -1.f;                 // >= 0: freeze the animation at this time (benchmarks)

    bool hasCamera = false;                // else an automatic three-quarter view
    glm::vec3 camEye{0.f}, camTarget{0.f};
    float fovy = 40.f;

    float sunAzimuth = 40.f, sunElevation = 35.f, sunIntensity = 2.5f, envIntensity = 1.f, exposure = 1.f;

    int strands = 0, segments = 0;         // 0 = default
    bool hasHairColor = false;             // external grooms: fibre colour (else white * tint)
    glm::vec3 hairColor{1.f};
    float rootWidth = 0.f, tipWidth = 0.f; // world units; 0 = default from the scene size
    float eumelanin = -1.f;                // < 0 = default
};

// Loads scenes/<name>.scene (or a path ending in .scene). Returns false if the file is missing.
bool loadSceneDesc(const std::string& nameOrPath, SceneDesc& out);
