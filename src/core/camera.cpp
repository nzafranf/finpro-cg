#include "core/camera.hpp"

#include <imgui.h>

#include <algorithm>
#include <cmath>
#include <fstream>
#include <glm/gtc/matrix_transform.hpp>

glm::vec3 Camera::eye() const {
    if (override_) return ovEye_;
    float cp = std::cos(pitch);
    return target + distance * glm::vec3(cp * std::sin(yaw), std::sin(pitch), cp * std::cos(yaw));
}

glm::mat4 Camera::view() const { return glm::lookAt(eye(), lookTarget(), glm::vec3(0, 1, 0)); }

float Camera::nearPlane() const { return std::max(1e-4f, glm::length(eye() - lookTarget()) * 0.01f); }
float Camera::farPlane() const { return glm::length(eye() - lookTarget()) * 200.f; }

glm::mat4 Camera::proj(float aspect) const {
    return glm::perspective(glm::radians(fovy()), aspect, nearPlane(), farPlane());
}

void Camera::input(const ImGuiIO& io) {
    if (io.WantCaptureMouse) return;
    glm::vec2 d(io.MouseDelta.x, io.MouseDelta.y);
    if (io.MouseDown[0]) {
        yaw -= d.x * 0.005f;
        pitch = std::clamp(pitch + d.y * 0.005f, -1.5f, 1.5f);
    }
    if (io.MouseDown[1] || io.MouseDown[2]) {
        glm::vec3 f = glm::normalize(target - eye());
        glm::vec3 r = glm::normalize(glm::cross(f, glm::vec3(0, 1, 0)));
        glm::vec3 u = glm::cross(r, f);
        target += (-r * d.x + u * d.y) * distance * 0.0015f;
    }
    if (io.MouseWheel != 0.f) distance *= std::pow(0.9f, io.MouseWheel);
}

void Camera::addKey() { keys.push_back({eye(), lookTarget(), fovy()}); }

void Camera::startPlayback() {
    if (keys.size() < 2) return;
    playing = true;
    pathTime = 0.f;
    stepPlayback(0.f);
}

void Camera::stopPlayback() {
    playing = false;
    override_ = false;
}

static glm::vec3 catmull(const glm::vec3& p0, const glm::vec3& p1, const glm::vec3& p2, const glm::vec3& p3, float t) {
    float t2 = t * t, t3 = t2 * t;
    return 0.5f * ((2.f * p1) + (-p0 + p2) * t + (2.f * p0 - 5.f * p1 + 4.f * p2 - p3) * t2 + (-p0 + 3.f * p1 - 3.f * p2 + p3) * t3);
}

void Camera::stepPlayback(float dt) {
    if (!playing) return;
    pathTime += dt;
    float dur = pathDuration();
    if (pathTime >= dur) {
        stopPlayback();
        return;
    }
    float u = pathTime / secondsPerKey;
    int i = int(u);
    float f = u - float(i);
    int n = int(keys.size());
    auto K = [&](int k) { return keys[std::clamp(k, 0, n - 1)]; };
    ovEye_ = catmull(K(i - 1).eye, K(i).eye, K(i + 1).eye, K(i + 2).eye, f);
    ovTarget_ = catmull(K(i - 1).target, K(i).target, K(i + 1).target, K(i + 2).target, f);
    ovFov_ = K(i).fovyDeg + (K(i + 1).fovyDeg - K(i).fovyDeg) * f;
    override_ = true;
}

// Plain text: first line "secondsPerKey", then one key per line "ex ey ez tx ty tz fovy".
bool Camera::savePath(const std::string& file) const {
    std::ofstream o(file);
    if (!o) return false;
    o << secondsPerKey << "\n";
    for (const auto& k : keys)
        o << k.eye.x << " " << k.eye.y << " " << k.eye.z << " " << k.target.x << " " << k.target.y << " " << k.target.z << " " << k.fovyDeg << "\n";
    return true;
}

bool Camera::loadPath(const std::string& file) {
    std::ifstream in(file);
    if (!in) return false;
    keys.clear();
    in >> secondsPerKey;
    CameraKey k;
    while (in >> k.eye.x >> k.eye.y >> k.eye.z >> k.target.x >> k.target.y >> k.target.z >> k.fovyDeg) keys.push_back(k);
    return true;
}
