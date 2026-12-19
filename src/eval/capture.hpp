#pragma once
#include "core/gl.hpp"
#include <string>

// Image output for figures, video frames and the FLIP comparison against pbrt.
//   PNG = tonemapped LDR (what you see), PFM = linear HDR before tonemapping (compare with pbrt).
bool savePNG(GLuint rgba8Tex, int w, int h, const std::string& path);
bool savePFM(GLuint rgba16fTex, int w, int h, const std::string& path);
std::string timestamp();  // YYYYmmdd_HHMMSS
void ensureDir(const std::string& path);
