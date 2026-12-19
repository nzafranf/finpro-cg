// fur_app: real-time fur on animated animals. Shells / strands / hybrid, with GPU timing,
// captures, camera paths and pbrt export for evaluation. See README.md and PLAN.md.
//
// Usage: fur_app [--model file.glb] [--env file.hdr] [--mode mesh|shells|strands|hybrid]
//                [--size WxH] [--frames N --shot out.png]     (headless capture, then exit)
#include "core/camera.hpp"
#include "core/gl.hpp"
#include "core/gpu_timer.hpp"
#include "core/shader.hpp"
#include "eval/capture.hpp"
#include "eval/pbrt_export.hpp"
#include "fur/fur_params.hpp"
#include "fur/groom.hpp"
#include "scene/environment.hpp"
#include "scene/model.hpp"

#include <imgui.h>
#include <imgui_impl_glfw.h>
#include <imgui_impl_opengl3.h>

#include <algorithm>
#include <cstdio>
#include <cstring>
#include <filesystem>
#include <fstream>
#include <string>

// GPU mirror of the `Frame` uniform block (std140, binding 0).
struct FrameUBO {
    glm::mat4 view, proj, viewProj, invViewProj;
    glm::vec4 camPos, viewport;
    glm::mat4 lightViewProj;
    glm::vec4 shadow;  // x enabled, y fur bias (world), z PCF radius (texels), w ground height
};

// Sun shadow map: depth texture with hardware comparison (sampler2DShadow at binding 3).
struct ShadowMap {
    int res = 0;
    GLuint tex = 0, fbo = 0;
    void ensure(int R) {
        if (R == res) return;
        glDeleteFramebuffers(1, &fbo);
        glDeleteTextures(1, &tex);
        res = R;
        glCreateTextures(GL_TEXTURE_2D, 1, &tex);
        glTextureStorage2D(tex, 1, GL_DEPTH_COMPONENT32F, R, R);
        glTextureParameteri(tex, GL_TEXTURE_MIN_FILTER, GL_LINEAR);
        glTextureParameteri(tex, GL_TEXTURE_MAG_FILTER, GL_LINEAR);
        glTextureParameteri(tex, GL_TEXTURE_WRAP_S, GL_CLAMP_TO_BORDER);
        glTextureParameteri(tex, GL_TEXTURE_WRAP_T, GL_CLAMP_TO_BORDER);
        const float one[4] = {1.f, 1.f, 1.f, 1.f};
        glTextureParameterfv(tex, GL_TEXTURE_BORDER_COLOR, one);
        glTextureParameteri(tex, GL_TEXTURE_COMPARE_MODE, GL_COMPARE_REF_TO_TEXTURE);
        glTextureParameteri(tex, GL_TEXTURE_COMPARE_FUNC, GL_LEQUAL);
        glCreateFramebuffers(1, &fbo);
        glNamedFramebufferTexture(fbo, GL_DEPTH_ATTACHMENT, tex, 0);
        glNamedFramebufferDrawBuffer(fbo, GL_NONE);
        glNamedFramebufferReadBuffer(fbo, GL_NONE);
    }
};

// Offscreen targets: MSAA HDR scene -> resolved HDR -> tonemapped LDR (captured) -> window.
struct Targets {
    int w = 0, h = 0, samples = 0;
    GLuint msFbo = 0, msColor = 0, msDepth = 0, resFbo = 0, resTex = 0, ldrFbo = 0, ldrTex = 0;
    void release() {
        GLuint fb[3] = {msFbo, resFbo, ldrFbo}, rb[2] = {msColor, msDepth}, tx[2] = {resTex, ldrTex};
        glDeleteFramebuffers(3, fb);
        glDeleteRenderbuffers(2, rb);
        glDeleteTextures(2, tx);
    }
    void ensure(int W, int H, int S) {
        if (W == w && H == h && S == samples) return;
        release();
        w = W; h = H; samples = S;
        glCreateRenderbuffers(1, &msColor);
        glNamedRenderbufferStorageMultisample(msColor, S, GL_RGBA16F, W, H);
        glCreateRenderbuffers(1, &msDepth);
        glNamedRenderbufferStorageMultisample(msDepth, S, GL_DEPTH_COMPONENT32F, W, H);
        glCreateFramebuffers(1, &msFbo);
        glNamedFramebufferRenderbuffer(msFbo, GL_COLOR_ATTACHMENT0, GL_RENDERBUFFER, msColor);
        glNamedFramebufferRenderbuffer(msFbo, GL_DEPTH_ATTACHMENT, GL_RENDERBUFFER, msDepth);
        auto tex = [&](GLenum fmt) {
            GLuint t;
            glCreateTextures(GL_TEXTURE_2D, 1, &t);
            glTextureStorage2D(t, 1, fmt, W, H);
            glTextureParameteri(t, GL_TEXTURE_MIN_FILTER, GL_LINEAR);
            glTextureParameteri(t, GL_TEXTURE_MAG_FILTER, GL_LINEAR);
            glTextureParameteri(t, GL_TEXTURE_WRAP_S, GL_CLAMP_TO_EDGE);
            glTextureParameteri(t, GL_TEXTURE_WRAP_T, GL_CLAMP_TO_EDGE);
            return t;
        };
        resTex = tex(GL_RGBA16F);
        glCreateFramebuffers(1, &resFbo);
        glNamedFramebufferTexture(resFbo, GL_COLOR_ATTACHMENT0, resTex, 0);
        ldrTex = tex(GL_RGBA8);
        glCreateFramebuffers(1, &ldrFbo);
        glNamedFramebufferTexture(ldrFbo, GL_COLOR_ATTACHMENT0, ldrTex, 0);
    }
};

static void GLAPIENTRY glDebugCb(GLenum, GLenum, GLuint, GLenum sev, GLsizei, const GLchar* msg, const void*) {
    if (sev == GL_DEBUG_SEVERITY_NOTIFICATION) return;
    std::fprintf(stderr, "[gl] %s\n", msg);
}

static const char* kModeNames[] = {"Mesh only", "Shells", "Strands", "Hybrid"};
static const char* kShadingNames[] = {"B1 Kajiya-Kay", "B2 Scheuermann", "B3 Marschner (Karis) TODO", "B4 pbrt hair TODO"};

int main(int argc, char** argv) {
    std::string modelPath = furPath("assets/Fox.glb");
    std::string envPath = furPath("assets/snowy_forest_path_01_2k.hdr");
    std::string shotPath;
    int headlessFrames = 0, fixedW = 0, fixedH = 0;
    FurSettings fs;
    for (int i = 1; i < argc; ++i) {
        std::string a = argv[i];
        auto next = [&]() -> std::string { return i + 1 < argc ? argv[++i] : ""; };
        if (a == "--model") modelPath = next();
        else if (a == "--env") envPath = next();
        else if (a == "--shot") shotPath = next();
        else if (a == "--frames") headlessFrames = std::atoi(next().c_str());
        else if (a == "--size") { std::string s = next(); std::sscanf(s.c_str(), "%dx%d", &fixedW, &fixedH); }
        else if (a == "--mode") {
            std::string m = next();
            fs.mode = m == "mesh" ? FurMode::MeshOnly : m == "shells" ? FurMode::Shells : m == "hybrid" ? FurMode::Hybrid : FurMode::Strands;
        }
    }
    const bool headless = !shotPath.empty() && headlessFrames > 0;

    // ------------------------------------------------------------------ window + GL
    if (!glfwInit()) return 1;
    glfwWindowHint(GLFW_CONTEXT_VERSION_MAJOR, 4);
    glfwWindowHint(GLFW_CONTEXT_VERSION_MINOR, 6);
    glfwWindowHint(GLFW_OPENGL_PROFILE, GLFW_OPENGL_CORE_PROFILE);
#ifndef NDEBUG
    glfwWindowHint(GLFW_OPENGL_DEBUG_CONTEXT, GLFW_TRUE);
#endif
    if (headless) glfwWindowHint(GLFW_VISIBLE, GLFW_FALSE);
    GLFWwindow* win = glfwCreateWindow(1600, 900, "Fur Across Scales", nullptr, nullptr);
    if (!win) {
        std::fprintf(stderr, "Could not create an OpenGL 4.6 core window (update GPU drivers?)\n");
        return 1;
    }
    glfwMakeContextCurrent(win);
    glfwSwapInterval(1);
    if (!gladLoadGL(glfwGetProcAddress)) {
        std::fprintf(stderr, "gladLoadGL failed\n");
        return 1;
    }
    const std::string glRenderer = reinterpret_cast<const char*>(glGetString(GL_RENDERER));
    std::printf("OpenGL %s | %s\n", glGetString(GL_VERSION), glRenderer.c_str());
    glEnable(GL_DEBUG_OUTPUT);
    glDebugMessageCallback(glDebugCb, nullptr);

    IMGUI_CHECKVERSION();
    ImGui::CreateContext();
    ImGui::GetIO().IniFilename = nullptr;
    ImGui::StyleColorsDark();
    ImGui_ImplGlfw_InitForOpenGL(win, true);
    ImGui_ImplOpenGL3_Init("#version 460");

    // ------------------------------------------------------------------ resources
    Shader sEnv, sMesh, sShell, sStrand, sGen, sTonemap, sShadowMesh, sShadowStrand, sGround;
    struct Prog { Shader* s; std::vector<std::string> files; };
    std::vector<Prog> progs = {{&sEnv, {"fullscreen.vert", "env.frag"}},  {&sMesh, {"mesh.vert", "mesh.frag"}},
                               {&sShell, {"shell.vert", "shell.frag"}},   {&sStrand, {"strand.vert", "strand.frag"}},
                               {&sGen, {"strand_gen.comp"}},              {&sTonemap, {"fullscreen.vert", "tonemap.frag"}},
                               {&sShadowMesh, {"mesh.vert", "depth.frag"}}, {&sShadowStrand, {"strand.vert", "depth.frag"}},
                               {&sGround, {"ground.vert", "ground.frag"}}};
    for (auto& p : progs)
        if (!p.s->load(p.files)) { std::fprintf(stderr, "shader load failed\n"); return 1; }

    Model model;
    if (!model.load(modelPath)) return 1;
    Environment env;
    env.load(envPath);
    fs.scaleTo(model.diag());
    Groom groom;
    groom.build(model, fs.strandCount, fs.segments);

    Camera cam;
    cam.target = model.center();
    cam.distance = model.diag() * 1.1f;
    cam.pitch = 0.08f;  // near eye level: low cameras make animals look grounded and large

    GLuint vao;
    glCreateVertexArrays(1, &vao);
    glVertexArrayElementBuffer(vao, model.indexBuffer);
    GLuint frameUBO, lightFrameUBO, furUBO;
    glCreateBuffers(1, &frameUBO);
    glNamedBufferStorage(frameUBO, sizeof(FrameUBO), nullptr, GL_DYNAMIC_STORAGE_BIT);
    glCreateBuffers(1, &lightFrameUBO);  // Frame block as seen from the sun (shadow pass)
    glNamedBufferStorage(lightFrameUBO, sizeof(FrameUBO), nullptr, GL_DYNAMIC_STORAGE_BIT);
    ShadowMap shadowMap;
    float groundY = 1e30f;  // running minimum of the animated mesh height
    glCreateBuffers(1, &furUBO);
    glNamedBufferStorage(furUBO, sizeof(FurParamsGPU), nullptr, GL_DYNAMIC_STORAGE_BIT);

    Targets tg;
    GpuTimers timers;

    // ------------------------------------------------------------------ app state
    float animTime = 0.f, animSpeed = 1.f, exposure = 1.f;
    bool animPlaying = true, vsync = true, recording = false;
    bool fixedRes = fixedW > 0;
    int resW = fixedRes ? fixedW : 1920, resH = fixedRes ? fixedH : 1080, msaaIdx = 2;
    const int msaaOpts[] = {1, 2, 4, 8};
    int pendingStrands = fs.strandCount, pendingSegments = fs.segments, frameIdx = 0, frameCounter = 0;
    std::string status = "F5 reload shaders | F12 screenshot | K add camera key | P play path | Space pause";
    std::string pathFile = furPath("results/camera_path.txt");
    double last = glfwGetTime();
    bool requestShot = false, requestPbrt = false, requestLog = false;

    model.clip = std::min(1, model.clipCount() - 1);  // Fox: clip 1 = Walk

    while (!glfwWindowShouldClose(win)) {
        glfwPollEvents();
        ImGui_ImplOpenGL3_NewFrame();
        ImGui_ImplGlfw_NewFrame();
        ImGui::NewFrame();
        ImGuiIO& io = ImGui::GetIO();

        double now = glfwGetTime();
        float dt = float(now - last);
        last = now;
        if (recording || headless) dt = 1.f / 60.f;  // deterministic animation for captured frames

        if (!io.WantCaptureKeyboard) {
            if (ImGui::IsKeyPressed(ImGuiKey_F5)) {
                bool ok = true;
                for (auto& p : progs) ok &= p.s->reload();
                status = ok ? "shaders reloaded" : "shader error (see console), kept old shaders";
            }
            if (ImGui::IsKeyPressed(ImGuiKey_F12)) requestShot = true;
            if (ImGui::IsKeyPressed(ImGuiKey_K)) { cam.addKey(); status = "camera key " + std::to_string(cam.keys.size()); }
            if (ImGui::IsKeyPressed(ImGuiKey_P)) cam.startPlayback();
            if (ImGui::IsKeyPressed(ImGuiKey_Space)) animPlaying = !animPlaying;
        }
        if (cam.playing) cam.stepPlayback(dt);
        else cam.input(io);
        if (recording && !cam.playing) { recording = false; status = "recorded " + std::to_string(frameIdx) + " frames"; }

        if (animPlaying) animTime += dt * animSpeed;
        model.update(animTime);
        model.upload();

        int ww, wh;
        glfwGetFramebufferSize(win, &ww, &wh);
        if (ww <= 0 || wh <= 0) { ImGui::EndFrame(); continue; }
        int rw = fixedRes ? resW : ww, rh = fixedRes ? resH : wh;
        tg.ensure(rw, rh, msaaOpts[msaaIdx]);

        // ---------------------------------------------------------- per-frame uniforms
        FrameUBO f;
        f.view = cam.view();
        f.proj = cam.proj(float(rw) / float(rh));
        f.viewProj = f.proj * f.view;
        f.invViewProj = glm::inverse(f.viewProj);
        f.camPos = glm::vec4(cam.eye(), 1.f);
        f.viewport = glm::vec4(float(rw), float(rh), 0.f, 0.f);

        // Ground height = lowest point the animation has reached so far (the rest pose's feet are
        // not where the walking feet are); footprint for the contact shadow = current pose.
        glm::vec3 poseMin(1e30f), poseMax(-1e30f);
        for (const auto& v : model.skinned()) { poseMin = glm::min(poseMin, glm::vec3(v.pos)); poseMax = glm::max(poseMax, glm::vec3(v.pos)); }
        groundY = std::min(groundY, poseMin.y);

        // Sun shadow map: orthographic box around the model, looking along the sun direction.
        shadowMap.ensure(fs.shadowRes);
        const float R = model.diag();
        const glm::vec3 sunL = fs.sunDir(), sc = model.center();
        const glm::vec3 lightEye = sc + sunL * (2.f * R);
        const glm::vec3 lightUp = std::abs(sunL.y) > 0.99f ? glm::vec3(0, 0, 1) : glm::vec3(0, 1, 0);
        const glm::mat4 lightView = glm::lookAt(lightEye, sc, lightUp);
        const glm::mat4 lightProj = glm::ortho(-0.9f * R, 0.9f * R, -0.9f * R, 0.9f * R, 0.5f * R, 3.5f * R);
        f.lightViewProj = lightProj * lightView;
        f.shadow = glm::vec4(fs.shadows ? 1.f : 0.f, fs.shadowFurBias * fs.length, fs.shadowSoftness, groundY);
        glNamedBufferSubData(frameUBO, 0, sizeof f, &f);

        FrameUBO lf = f;  // the shadow pass renders the same shaders with the sun as camera
        lf.view = lightView;
        lf.proj = lightProj;
        lf.viewProj = f.lightViewProj;
        lf.invViewProj = glm::inverse(lf.viewProj);
        lf.camPos = glm::vec4(lightEye, 1.f);
        lf.viewport = glm::vec4(float(fs.shadowRes), float(fs.shadowRes), 0.f, 0.f);
        glNamedBufferSubData(lightFrameUBO, 0, sizeof lf, &lf);

        // Hybrid LOD (A5, owner P2): shells fade in and strands thin out with distance.
        float camDist = glm::length(cam.eye() - model.center());
        float lodT = glm::smoothstep(fs.lodNear * model.diag(), fs.lodFar * model.diag(), camDist);
        float shellOpacity = fs.mode == FurMode::Shells ? 1.f : fs.mode == FurMode::Hybrid ? lodT : 0.f;
        float keep = fs.mode == FurMode::Hybrid ? glm::mix(1.f, fs.minKeep, lodT) : 1.f;

        FurParamsGPU p;
        p.base = glm::vec4(fs.tint, fs.rootDarken);
        p.geom = glm::vec4(fs.length, fs.rootWidth, fs.tipWidth, fs.droop);
        p.geom2 = glm::vec4(fs.lieDown, fs.lengthVar, fs.shellDensity, fs.shellThickness);
        p.shade = glm::vec4(fs.specShift, fs.specExp1, fs.specExp2, fs.specStrength);
        p.hair = glm::vec4(fs.betaM, fs.betaN, glm::radians(fs.alphaDeg), fs.eta);
        p.light = glm::vec4(fs.sunDir(), fs.sunIntensity);
        p.light2 = glm::vec4(fs.sunColor, fs.envIntensity);
        p.mode = glm::ivec4(int(fs.shading), groom.segments, fs.shellCount, groom.strandCount);
        p.lod = glm::vec4(fs.lodNear * model.diag(), fs.lodFar * model.diag(), shellOpacity, keep);
        p.misc = glm::vec4(env.maxMip, exposure, animTime, fs.eumelanin);
        p.occl = glm::vec4(fs.furDensity, fs.rootAO, 0.f, 0.f);
        glNamedBufferSubData(furUBO, 0, sizeof p, &p);

        glBindBufferBase(GL_UNIFORM_BUFFER, 0, frameUBO);
        glBindBufferBase(GL_UNIFORM_BUFFER, 1, furUBO);
        model.bind();
        groom.bind();
        glBindTextureUnit(0, env.tex);
        glBindTextureUnit(1, model.albedoTex);
        glBindVertexArray(vao);

        const bool drawShells = shellOpacity > 0.001f;
        const bool drawStrands = fs.mode == FurMode::Strands || fs.mode == FurMode::Hybrid;
        const GLsizei nIdx = GLsizei(model.indices().size());

        // ---------------------------------------------------------- passes
        if (drawStrands || requestPbrt) {
            timers.begin("strand_gen");
            groom.generate(sGen);
            timers.end();
        }

        glBindTextureUnit(3, 0);  // never sample the shadow map while rendering into it
        if (fs.shadows) {
            timers.begin("shadow");
            glBindFramebuffer(GL_FRAMEBUFFER, shadowMap.fbo);
            glViewport(0, 0, shadowMap.res, shadowMap.res);
            glClear(GL_DEPTH_BUFFER_BIT);
            glEnable(GL_DEPTH_TEST);
            glDepthFunc(GL_LESS);
            glDisable(GL_CULL_FACE);
            glEnable(GL_POLYGON_OFFSET_FILL);
            glPolygonOffset(1.5f, 3.f);
            glBindBufferBase(GL_UNIFORM_BUFFER, 0, lightFrameUBO);
            sShadowMesh.use();
            glDrawElements(GL_TRIANGLES, nIdx, GL_UNSIGNED_INT, nullptr);
            if (drawStrands) {
                sShadowStrand.use();
                glDrawArrays(GL_TRIANGLES, 0, GLsizei(groom.strandCount) * groom.segments * 6);
            }
            glDisable(GL_POLYGON_OFFSET_FILL);
            glBindBufferBase(GL_UNIFORM_BUFFER, 0, frameUBO);
            timers.end();
        }
        glBindTextureUnit(3, shadowMap.tex);

        glBindFramebuffer(GL_FRAMEBUFFER, tg.msFbo);
        glViewport(0, 0, rw, rh);
        glClearColor(0.f, 0.f, 0.f, 1.f);
        glClear(GL_COLOR_BUFFER_BIT | GL_DEPTH_BUFFER_BIT);
        glDisable(GL_CULL_FACE);

        timers.begin("env");
        glDisable(GL_DEPTH_TEST);
        glDepthMask(GL_FALSE);
        sEnv.use();
        glDrawArrays(GL_TRIANGLES, 0, 3);
        glDepthMask(GL_TRUE);
        glEnable(GL_DEPTH_TEST);
        glDepthFunc(GL_LESS);
        timers.end();

        if (fs.ground) {  // shadow catcher multiplied onto the backdrop; writes depth so fur below it is hidden
            timers.begin("ground");
            glEnable(GL_BLEND);
            glBlendFunc(GL_ZERO, GL_SRC_COLOR);
            sGround.use();
            sGround.set("u_groundCenter", glm::vec2(sc.x, sc.z));
            sGround.set("u_groundHalf", 3.f * R);
            sGround.set("u_blobCenter", glm::vec2(0.5f * (poseMin.x + poseMax.x), 0.5f * (poseMin.z + poseMax.z)));
            sGround.set("u_blobRadius", glm::max(glm::vec2(poseMax.x - poseMin.x, poseMax.z - poseMin.z) * 0.55f, glm::vec2(0.05f * R)));
            sGround.set("u_sunStrength", fs.groundShadow);
            sGround.set("u_aoStrength", fs.groundAO);
            glDrawArrays(GL_TRIANGLES, 0, 6);
            glDisable(GL_BLEND);
            timers.end();
        }

        timers.begin("mesh");
        sMesh.use();
        sMesh.set("u_skinDarken", fs.mode == FurMode::MeshOnly ? 1.f : fs.rootDarken);
        sMesh.set("u_underFur", fs.mode == FurMode::MeshOnly ? 0.f : 1.f);
        glDrawElements(GL_TRIANGLES, nIdx, GL_UNSIGNED_INT, nullptr);
        timers.end();

        if (drawShells) {
            timers.begin("shells");
            sShell.use();
            sShell.set("u_opacity", shellOpacity);
            glDrawElementsInstanced(GL_TRIANGLES, nIdx, GL_UNSIGNED_INT, nullptr, fs.shellCount);
            timers.end();
        }
        if (drawStrands) {
            timers.begin("strands");
            sStrand.use();
            glEnable(GL_SAMPLE_ALPHA_TO_COVERAGE);  // sub-pixel coverage + tip fade (needs MSAA)
            glDrawArrays(GL_TRIANGLES, 0, GLsizei(groom.strandCount) * groom.segments * 6);
            glDisable(GL_SAMPLE_ALPHA_TO_COVERAGE);
            timers.end();
        }

        timers.begin("resolve+tonemap");
        glBlitNamedFramebuffer(tg.msFbo, tg.resFbo, 0, 0, rw, rh, 0, 0, rw, rh, GL_COLOR_BUFFER_BIT, GL_NEAREST);
        glBindFramebuffer(GL_FRAMEBUFFER, tg.ldrFbo);
        glDisable(GL_DEPTH_TEST);
        sTonemap.use();
        sTonemap.set("u_exposure", exposure);
        glBindTextureUnit(2, tg.resTex);
        glDrawArrays(GL_TRIANGLES, 0, 3);
        timers.end();

        // ---------------------------------------------------------- outputs
        ++frameCounter;
        if (headless && frameCounter >= headlessFrames) requestShot = true;
        if (requestShot) {
            std::string base = headless ? shotPath.substr(0, shotPath.find_last_of('.'))
                                        : furPath("results/captures/" + timestamp() + "_" + kModeNames[int(fs.mode)]);
            ensureDir(std::filesystem::path(base).parent_path().string());
            savePNG(tg.ldrTex, rw, rh, base + ".png");
            savePFM(tg.resTex, rw, rh, base + ".pfm");
            status = "saved " + base + ".png/.pfm";
            std::printf("[capture] %s.png\n", base.c_str());
            requestShot = false;
        }
        if (recording) {
            std::string dir = furPath("results/frames");
            ensureDir(dir);
            char name[64];
            std::snprintf(name, sizeof name, "/frame_%05d.png", frameIdx++);
            savePNG(tg.ldrTex, rw, rh, dir + name);
        }
        if (requestPbrt) {
            std::string dir = furPath("results/pbrt/" + timestamp());
            PbrtExport e;
            e.eye = cam.eye(); e.target = cam.lookTarget(); e.fovyDeg = cam.fovy(); e.width = rw; e.height = rh;
            e.verts = &model.skinned(); e.indices = &model.indices();
            e.points = groom.readPoints(); e.segments = groom.segments;
            e.rootWidth = fs.rootWidth; e.tipWidth = fs.tipWidth;
            e.eumelanin = fs.eumelanin; e.betaM = fs.betaM; e.betaN = fs.betaN; e.alphaDeg = fs.alphaDeg; e.eta = fs.eta;
            e.sunDir = fs.sunDir(); e.sunColor = fs.sunColor; e.sunIntensity = fs.sunIntensity; e.envIntensity = fs.envIntensity;
            exportPbrt(dir, e);
            savePNG(tg.ldrTex, rw, rh, dir + "/realtime.png");
            savePFM(tg.resTex, rw, rh, dir + "/realtime.pfm");
            status = "pbrt scene + matching real-time frame in " + dir;
            requestPbrt = false;
        }
        if (requestLog) {  // long format: one row per pass, easy to plot with pandas
            std::string file = furPath("results/timings.csv");
            ensureDir(furPath("results"));
            bool fresh = !std::filesystem::exists(file);
            std::ofstream o(file, std::ios::app);
            if (fresh) o << "time,gpu,mode,shading,strands,segments,shells,keep,width,height,msaa,pass,ms\n";
            std::string ts = timestamp();
            auto rows = timers.results();
            rows.push_back({"total", timers.totalMs()});
            for (const auto& r : rows)
                o << ts << ",\"" << glRenderer << "\"," << kModeNames[int(fs.mode)] << "," << int(fs.shading) << ","
                  << groom.strandCount << "," << groom.segments << "," << fs.shellCount << "," << keep << "," << rw << ","
                  << rh << "," << msaaOpts[msaaIdx] << "," << r.name << "," << r.ms << "\n";
            status = "timings appended to results/timings.csv";
            requestLog = false;
        }
        if (headless && frameCounter >= headlessFrames) { ImGui::EndFrame(); break; }
        if (headless) { ImGui::EndFrame(); timers.newFrame(); continue; }

        // ---------------------------------------------------------- present (letterboxed)
        glBindFramebuffer(GL_FRAMEBUFFER, 0);
        glViewport(0, 0, ww, wh);
        glClearColor(0.05f, 0.05f, 0.05f, 1.f);
        glClear(GL_COLOR_BUFFER_BIT);
        float s = std::min(float(ww) / rw, float(wh) / rh);
        int dw = int(rw * s), dh = int(rh * s), dx = (ww - dw) / 2, dy = (wh - dh) / 2;
        glBlitNamedFramebuffer(tg.ldrFbo, 0, 0, 0, rw, rh, dx, dy, dx + dw, dy + dh, GL_COLOR_BUFFER_BIT, GL_LINEAR);

        // ---------------------------------------------------------- UI
        ImGui::SetNextWindowPos(ImVec2(10, 10), ImGuiCond_Once);
        ImGui::SetNextWindowSize(ImVec2(380, float(wh) - 20), ImGuiCond_Once);
        ImGui::Begin("Fur Across Scales");
        ImGui::Text("%.1f FPS (%.2f ms CPU frame) | %dx%d", io.Framerate, 1000.f / io.Framerate, rw, rh);
        ImGui::TextDisabled("%s", glRenderer.c_str());
        if (ImGui::CollapsingHeader("GPU timings (ms)", ImGuiTreeNodeFlags_DefaultOpen)) {
            for (const auto& r : timers.results()) ImGui::Text("%-16s %7.3f", r.name.c_str(), r.ms);
            ImGui::Text("%-16s %7.3f", "total", timers.totalMs());
            if (ImGui::Button("Log timings to CSV")) requestLog = true;
        }
        if (ImGui::CollapsingHeader("Fur", ImGuiTreeNodeFlags_DefaultOpen)) {
            int m = int(fs.mode);
            ImGui::Combo("mode", &m, kModeNames, 4);
            fs.mode = FurMode(m);
            int sh = int(fs.shading);
            ImGui::Combo("shading", &sh, kShadingNames, 4);
            fs.shading = ShadingModel(sh);
            ImGui::InputInt("strands", &pendingStrands, 10000, 100000);
            ImGui::SliderInt("segments", &pendingSegments, 2, 16);
            if (pendingStrands != groom.strandCount || pendingSegments != groom.segments) {
                if (ImGui::Button("Rebuild groom")) {
                    pendingStrands = std::clamp(pendingStrands, 1000, 4000000);
                    fs.strandCount = pendingStrands;
                    fs.segments = pendingSegments;
                    groom.build(model, fs.strandCount, fs.segments);
                }
            }
            float d = model.diag();
            ImGui::SliderFloat("length", &fs.length, 0.002f * d, 0.15f * d, "%.4f");
            ImGui::SliderFloat("root width", &fs.rootWidth, 0.f, 0.01f * d, "%.5f");
            ImGui::SliderFloat("tip width", &fs.tipWidth, 0.f, 0.01f * d, "%.5f");
            ImGui::SliderFloat("droop", &fs.droop, 0.f, 3.f);
            ImGui::SliderFloat("lie down", &fs.lieDown, 0.f, 4.f);
            ImGui::SliderFloat("length variation", &fs.lengthVar, 0.f, 1.f);
            ImGui::ColorEdit3("tint", &fs.tint.x);
            ImGui::SliderFloat("root darkening", &fs.rootDarken, 0.f, 1.f);
            ImGui::SeparatorText("shells");
            ImGui::SliderInt("shell count", &fs.shellCount, 1, 128);
            ImGui::SliderFloat("density (cells/uv)", &fs.shellDensity, 10.f, 2000.f);
            ImGui::SliderFloat("thickness", &fs.shellThickness, 0.05f, 1.5f);
            ImGui::SeparatorText("hybrid LOD (A5, P2)");
            ImGui::SliderFloat("near (diagonals)", &fs.lodNear, 0.f, 10.f);
            ImGui::SliderFloat("far (diagonals)", &fs.lodFar, 0.f, 20.f);
            ImGui::SliderFloat("min strands kept", &fs.minKeep, 0.f, 1.f);
            ImGui::Text("distance %.2f diag | shells %.2f | strands kept %.2f", camDist / d, shellOpacity, keep);
        }
        if (ImGui::CollapsingHeader("Shading (P3)")) {
            ImGui::SliderFloat("spec shift", &fs.specShift, -0.5f, 0.5f);
            ImGui::SliderFloat("spec exponent 1", &fs.specExp1, 1.f, 500.f);
            ImGui::SliderFloat("spec exponent 2", &fs.specExp2, 1.f, 500.f);
            ImGui::SliderFloat("spec strength", &fs.specStrength, 0.f, 2.f);
            ImGui::SeparatorText("Marschner / pbrt hair");
            ImGui::SliderFloat("beta_m", &fs.betaM, 0.01f, 1.f);
            ImGui::SliderFloat("beta_n", &fs.betaN, 0.01f, 1.f);
            ImGui::SliderFloat("alpha (deg)", &fs.alphaDeg, 0.f, 10.f);
            ImGui::SliderFloat("eta", &fs.eta, 1.f, 2.f);
            ImGui::SliderFloat("eumelanin", &fs.eumelanin, 0.f, 8.f);
            ImGui::SeparatorText("shadows & occlusion");
            ImGui::Checkbox("sun shadow map", &fs.shadows);
            ImGui::SliderFloat("fur shadow bias (lengths)", &fs.shadowFurBias, 0.f, 2.f);
            ImGui::SliderFloat("shadow softness (texels)", &fs.shadowSoftness, 0.f, 6.f);
            {
                int ri = fs.shadowRes <= 1024 ? 0 : fs.shadowRes <= 2048 ? 1 : 2;
                if (ImGui::Combo("shadow map size", &ri, "1024\0" "2048\0" "4096\0")) fs.shadowRes = 1024 << ri;
            }
            ImGui::SliderFloat("fur self-shadow density", &fs.furDensity, 0.f, 6.f);
            ImGui::SliderFloat("root ambient occlusion", &fs.rootAO, 0.f, 1.f);
            ImGui::TextDisabled("TODO(P3): deep opacity maps; WBOIT");
        }
        if (ImGui::CollapsingHeader("Scene & lighting")) {
            if (model.clipCount() > 0) {
                ImGui::Combo("clip", &model.clip, [](void* m, int i) { return static_cast<Model*>(m)->clipName(i); }, &model, model.clipCount());
                ImGui::Checkbox("play", &animPlaying);
                ImGui::SameLine();
                ImGui::SliderFloat("speed", &animSpeed, 0.f, 3.f);
                ImGui::SliderFloat("time", &animTime, 0.f, model.clipDuration(model.clip));
            }
            ImGui::SliderFloat("sun azimuth", &fs.sunAzimuthDeg, -180.f, 180.f);
            ImGui::SliderFloat("sun elevation", &fs.sunElevationDeg, -10.f, 90.f);
            ImGui::SliderFloat("sun intensity", &fs.sunIntensity, 0.f, 20.f);
            ImGui::ColorEdit3("sun colour", &fs.sunColor.x);
            ImGui::SliderFloat("env intensity", &fs.envIntensity, 0.f, 4.f);
            ImGui::Checkbox("ground shadow catcher", &fs.ground);
            ImGui::SliderFloat("ground sun shadow", &fs.groundShadow, 0.f, 1.f);
            ImGui::SliderFloat("ground contact shadow", &fs.groundAO, 0.f, 1.f);
            ImGui::SliderFloat("exposure", &exposure, 0.05f, 8.f, "%.2f", ImGuiSliderFlags_Logarithmic);
        }
        if (ImGui::CollapsingHeader("Render settings")) {
            ImGui::Checkbox("fixed resolution", &fixedRes);
            if (fixedRes) { ImGui::InputInt("width", &resW); ImGui::InputInt("height", &resH); resW = std::max(64, resW); resH = std::max(64, resH); }
            ImGui::Combo("MSAA", &msaaIdx, "1x\0" "2x\0" "4x\0" "8x\0");
            if (ImGui::Checkbox("vsync (off for benchmarks)", &vsync)) glfwSwapInterval(vsync ? 1 : 0);
        }
        if (ImGui::CollapsingHeader("Capture & evaluation (P4)", ImGuiTreeNodeFlags_DefaultOpen)) {
            if (ImGui::Button("Screenshot (F12)")) requestShot = true;
            ImGui::SameLine();
            if (ImGui::Button("Export pbrt scene")) requestPbrt = true;
            ImGui::SeparatorText("camera path");
            ImGui::Text("%d keys, %.1f s", int(cam.keys.size()), cam.pathDuration());
            if (ImGui::Button("Add key (K)")) cam.addKey();
            ImGui::SameLine();
            if (ImGui::Button("Clear")) cam.keys.clear();
            ImGui::SameLine();
            if (ImGui::Button(cam.playing ? "Stop" : "Play (P)")) { if (cam.playing) cam.stopPlayback(); else cam.startPlayback(); }
            ImGui::SliderFloat("seconds per key", &cam.secondsPerKey, 0.5f, 10.f);
            if (ImGui::Button("Record frames (60 fps)") && cam.keys.size() >= 2) {
                std::error_code ec;
                std::filesystem::remove_all(furPath("results/frames"), ec);
                frameIdx = 0; recording = true; cam.startPlayback();
            }
            ImGui::SameLine();
            if (ImGui::Button("Save path")) { ensureDir(furPath("results")); cam.savePath(pathFile); }
            ImGui::SameLine();
            if (ImGui::Button("Load path")) cam.loadPath(pathFile);
        }
        ImGui::Separator();
        ImGui::TextWrapped("%s", status.c_str());
        ImGui::End();

        ImGui::Render();
        ImGui_ImplOpenGL3_RenderDrawData(ImGui::GetDrawData());
        glfwSwapBuffers(win);
        timers.newFrame();
    }

    tg.release();
    groom.release();
    ImGui_ImplOpenGL3_Shutdown();
    ImGui_ImplGlfw_Shutdown();
    ImGui::DestroyContext();
    glfwDestroyWindow(win);
    glfwTerminate();
    return 0;
}
