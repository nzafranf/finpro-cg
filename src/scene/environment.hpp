#pragma once
#include "core/gl.hpp"
#include <string>

// Equirectangular HDRI (Poly Haven .hdr). Mip levels are used as a cheap blurred
// irradiance lookup for ambient light. TODO(P3): proper prefiltered irradiance / SH.
class Environment {
public:
    bool load(const std::string& path);
    GLuint tex = 0;
    float maxMip = 0.f;
    std::string path;
};
