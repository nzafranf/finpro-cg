#include "core/shader.hpp"

#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <sstream>

std::string furPath(const std::string& rel) { return std::string(FUR_ROOT) + "/" + rel; }

static bool readFile(const std::string& path, std::string& out) {
    std::ifstream f(path, std::ios::binary);
    if (!f) return false;
    std::stringstream ss;
    ss << f.rdbuf();
    out = ss.str();
    return true;
}

// Inline `#include "x"` lines (recursively). Line numbers in compiler errors refer to the
// expanded source; set FUR_DUMP_SHADERS=1 to write expanded sources to results/shader_dump/.
static std::string preprocess(const std::string& file, int depth = 0) {
    std::string src;
    if (!readFile(furPath("shaders/" + file), src)) {
        std::fprintf(stderr, "[shader] cannot read shaders/%s\n", file.c_str());
        return "";
    }
    if (depth > 8) return src;
    std::stringstream in(src), out;
    std::string line;
    while (std::getline(in, line)) {
        size_t p = line.find("#include");
        if (p != std::string::npos && line.find_first_not_of(" \t") == p) {
            size_t a = line.find('"', p), b = line.find('"', a + 1);
            if (a != std::string::npos && b != std::string::npos) {
                out << preprocess(line.substr(a + 1, b - a - 1), depth + 1) << "\n";
                continue;
            }
        }
        out << line << "\n";
    }
    return out.str();
}

static GLenum stageOf(const std::string& f) {
    auto ends = [&](const char* e) { return f.size() >= std::strlen(e) && f.compare(f.size() - std::strlen(e), std::string::npos, e) == 0; };
    if (ends(".vert")) return GL_VERTEX_SHADER;
    if (ends(".frag")) return GL_FRAGMENT_SHADER;
    if (ends(".comp")) return GL_COMPUTE_SHADER;
    if (ends(".geom")) return GL_GEOMETRY_SHADER;
    return 0;
}

bool Shader::load(std::vector<std::string> files) {
    files_ = std::move(files);
    return reload();
}

bool Shader::reload() {
    GLuint prog = glCreateProgram();
    std::vector<GLuint> shaders;
    bool ok = true;
    for (const auto& f : files_) {
        GLenum stage = stageOf(f);
        std::string src = preprocess(f);
        if (!stage || src.empty()) { ok = false; break; }
        if (std::getenv("FUR_DUMP_SHADERS")) {
            std::ofstream(furPath("results/shader_dump_" + f)) << src;
        }
        GLuint s = glCreateShader(stage);
        const char* c = src.c_str();
        glShaderSource(s, 1, &c, nullptr);
        glCompileShader(s);
        GLint status = 0;
        glGetShaderiv(s, GL_COMPILE_STATUS, &status);
        if (!status) {
            char log[8192];
            glGetShaderInfoLog(s, sizeof log, nullptr, log);
            std::fprintf(stderr, "[shader] compile error in %s:\n%s\n", f.c_str(), log);
            glDeleteShader(s);
            ok = false;
            break;
        }
        glAttachShader(prog, s);
        shaders.push_back(s);
    }
    if (ok) {
        glLinkProgram(prog);
        GLint status = 0;
        glGetProgramiv(prog, GL_LINK_STATUS, &status);
        if (!status) {
            char log[8192];
            glGetProgramInfoLog(prog, sizeof log, nullptr, log);
            std::fprintf(stderr, "[shader] link error (%s ...):\n%s\n", files_.empty() ? "" : files_[0].c_str(), log);
            ok = false;
        }
    }
    for (GLuint s : shaders) glDeleteShader(s);
    if (!ok) {
        glDeleteProgram(prog);
        return false;
    }
    if (prog_) glDeleteProgram(prog_);
    prog_ = prog;
    locs_.clear();
    return true;
}

GLint Shader::loc(const char* name) {
    auto it = locs_.find(name);
    if (it != locs_.end()) return it->second;
    GLint l = glGetUniformLocation(prog_, name);
    locs_[name] = l;
    return l;
}
