#pragma once
#include "core/gl.hpp"
#include <string>
#include <vector>

// Per-pass GPU timings with GL_TIME_ELAPSED queries. Results are read back a few frames
// later (ring buffer) so the CPU never stalls, and smoothed with an EMA.
// Passes must not nest (GL limitation): begin("a"); ...; end(); begin("b"); ...
class GpuTimers {
public:
    void begin(const char* name);
    void end();
    void newFrame() { ++frame_; }

    struct Entry { std::string name; float ms; };
    std::vector<Entry> results() const;  // passes used within the last few frames, in first-use order
    float totalMs() const;

private:
    static constexpr int kRing = 4;
    struct Pass {
        std::string name;
        GLuint q[kRing] = {};
        bool issued[kRing] = {};
        float ms = 0.f;
        bool init = false;
        long long lastFrame = -100;
    };
    std::vector<Pass> passes_;
    long long frame_ = 0;
    Pass& get(const char* name);
};
