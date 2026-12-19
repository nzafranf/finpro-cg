#pragma once
#include <glm/glm.hpp>
#include <string>
#include <vector>

struct ImGuiIO;

struct CameraKey {
    glm::vec3 eye, target;
    float fovyDeg;
};

// Orbit camera + keyframed camera paths (Catmull-Rom) for reproducible figures and video.
// Mouse: LMB orbit, RMB/MMB pan, wheel zoom.
class Camera {
public:
    glm::vec3 target{0.f};
    float distance = 3.f, yaw = 0.8f, pitch = 0.2f, fovyDeg = 40.f;

    glm::vec3 eye() const;
    glm::vec3 lookTarget() const { return override_ ? ovTarget_ : target; }
    float fovy() const { return override_ ? ovFov_ : fovyDeg; }
    glm::mat4 view() const;
    glm::mat4 proj(float aspect) const;
    float nearPlane() const;
    float farPlane() const;

    void input(const ImGuiIO& io);

    // --- paths
    std::vector<CameraKey> keys;
    float secondsPerKey = 3.f;
    bool playing = false;
    float pathTime = 0.f;
    void addKey();
    void startPlayback();
    void stopPlayback();
    void stepPlayback(float dt);
    float pathDuration() const { return keys.size() < 2 ? 0.f : secondsPerKey * float(keys.size() - 1); }
    bool savePath(const std::string& file) const;
    bool loadPath(const std::string& file);

private:
    bool override_ = false;
    glm::vec3 ovEye_{0.f}, ovTarget_{0.f};
    float ovFov_ = 40.f;
    float sceneScale_ = 1.f;
};
