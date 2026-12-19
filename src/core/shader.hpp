#pragma once
#include "core/gl.hpp"
#include <glm/glm.hpp>
#include <string>
#include <unordered_map>
#include <vector>

// Absolute path of a file inside the project root (shaders/, assets/, results/ ...).
std::string furPath(const std::string& rel);

// GLSL program built from files in shaders/. Stage is taken from the extension
// (.vert .frag .comp .geom). Supports `#include "file.glsl"` (resolved inside shaders/).
// reload() keeps the old program if the new one fails to compile, so F5 hot reload is safe.
class Shader {
public:
    bool load(std::vector<std::string> files);
    bool reload();
    void use() const { glUseProgram(prog_); }
    GLuint id() const { return prog_; }

    GLint loc(const char* name);
    void set(const char* n, int v) { glProgramUniform1i(prog_, loc(n), v); }
    void set(const char* n, float v) { glProgramUniform1f(prog_, loc(n), v); }
    void set(const char* n, const glm::vec2& v) { glProgramUniform2f(prog_, loc(n), v.x, v.y); }
    void set(const char* n, const glm::vec3& v) { glProgramUniform3f(prog_, loc(n), v.x, v.y, v.z); }
    void set(const char* n, const glm::vec4& v) { glProgramUniform4f(prog_, loc(n), v.x, v.y, v.z, v.w); }
    void set(const char* n, const glm::mat4& m) { glProgramUniformMatrix4fv(prog_, loc(n), 1, GL_FALSE, &m[0][0]); }

    ~Shader() { if (prog_) glDeleteProgram(prog_); }

private:
    std::vector<std::string> files_;
    GLuint prog_ = 0;
    std::unordered_map<std::string, GLint> locs_;
};
