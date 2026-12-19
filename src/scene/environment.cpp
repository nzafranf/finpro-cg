#include "scene/environment.hpp"

#include <stb_image.h>

#include <algorithm>
#include <cmath>
#include <cstdio>

bool Environment::load(const std::string& p) {
    path = p;
    int w = 0, h = 0, c = 0;
    float* px = stbi_loadf(p.c_str(), &w, &h, &c, 3);
    float fallback[3] = {0.6f, 0.7f, 0.85f};
    bool ok = px != nullptr;
    if (!ok) {
        std::fprintf(stderr, "[env] cannot load %s, using flat sky\n", p.c_str());
        w = h = 1;
    }
    if (tex) glDeleteTextures(1, &tex);
    int levels = 1 + int(std::floor(std::log2(float(std::max(w, h)))));
    glCreateTextures(GL_TEXTURE_2D, 1, &tex);
    glTextureStorage2D(tex, levels, GL_RGB16F, w, h);
    glPixelStorei(GL_UNPACK_ALIGNMENT, 1);
    glTextureSubImage2D(tex, 0, 0, 0, w, h, GL_RGB, GL_FLOAT, ok ? px : fallback);
    glGenerateTextureMipmap(tex);
    glTextureParameteri(tex, GL_TEXTURE_MIN_FILTER, GL_LINEAR_MIPMAP_LINEAR);
    glTextureParameteri(tex, GL_TEXTURE_MAG_FILTER, GL_LINEAR);
    glTextureParameteri(tex, GL_TEXTURE_WRAP_S, GL_REPEAT);
    glTextureParameteri(tex, GL_TEXTURE_WRAP_T, GL_CLAMP_TO_EDGE);
    maxMip = float(levels - 1);
    if (px) stbi_image_free(px);
    if (ok) std::printf("[env] %s: %dx%d\n", p.c_str(), w, h);
    return ok;
}
