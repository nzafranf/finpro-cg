#include "eval/capture.hpp"

#include <stb_image_write.h>

#include <cstdio>
#include <ctime>
#include <filesystem>
#include <vector>

void ensureDir(const std::string& path) {
    std::error_code ec;
    std::filesystem::create_directories(path, ec);
}

std::string timestamp() {
    std::time_t t = std::time(nullptr);
    char buf[32];
    std::strftime(buf, sizeof buf, "%Y%m%d_%H%M%S", std::localtime(&t));
    return buf;
}

bool savePNG(GLuint tex, int w, int h, const std::string& path) {
    std::vector<unsigned char> px(size_t(w) * h * 4);
    glPixelStorei(GL_PACK_ALIGNMENT, 1);
    glGetTextureImage(tex, 0, GL_RGBA, GL_UNSIGNED_BYTE, GLsizei(px.size()), px.data());
    stbi_flip_vertically_on_write(1);  // GL rows are bottom-up
    bool ok = stbi_write_png(path.c_str(), w, h, 4, px.data(), w * 4) != 0;
    if (!ok) std::fprintf(stderr, "[capture] failed to write %s\n", path.c_str());
    return ok;
}

// Portable float map: little-endian RGB float32, rows stored bottom-to-top (= GL order).
bool savePFM(GLuint tex, int w, int h, const std::string& path) {
    std::vector<float> px(size_t(w) * h * 3);
    glPixelStorei(GL_PACK_ALIGNMENT, 1);
    glGetTextureImage(tex, 0, GL_RGB, GL_FLOAT, GLsizei(px.size() * sizeof(float)), px.data());
    FILE* f = std::fopen(path.c_str(), "wb");
    if (!f) return false;
    std::fprintf(f, "PF\n%d %d\n-1.0\n", w, h);
    std::fwrite(px.data(), sizeof(float), px.size(), f);
    std::fclose(f);
    return true;
}
