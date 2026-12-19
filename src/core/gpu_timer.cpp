#include "core/gpu_timer.hpp"

GpuTimers::Pass& GpuTimers::get(const char* name) {
    for (auto& p : passes_)
        if (p.name == name) return p;
    passes_.push_back({});
    Pass& p = passes_.back();
    p.name = name;
    glCreateQueries(GL_TIME_ELAPSED, kRing, p.q);
    return p;
}

void GpuTimers::begin(const char* name) {
    Pass& p = get(name);
    int slot = int(frame_ % kRing);
    if (p.issued[slot]) {  // issued kRing frames ago: almost always available, read it now
        GLuint64 ns = 0;
        glGetQueryObjectui64v(p.q[slot], GL_QUERY_RESULT, &ns);
        float ms = float(ns) * 1e-6f;
        p.ms = p.init ? p.ms * 0.9f + ms * 0.1f : ms;
        p.init = true;
    }
    glBeginQuery(GL_TIME_ELAPSED, p.q[slot]);
    p.issued[slot] = true;
    p.lastFrame = frame_;
}

void GpuTimers::end() { glEndQuery(GL_TIME_ELAPSED); }

std::vector<GpuTimers::Entry> GpuTimers::results() const {
    std::vector<Entry> r;
    for (const auto& p : passes_)
        if (p.init && frame_ - p.lastFrame <= kRing) r.push_back({p.name, p.ms});
    return r;
}

float GpuTimers::totalMs() const {
    float t = 0;
    for (const auto& e : results()) t += e.ms;
    return t;
}
