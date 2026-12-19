#include "scene/scene_desc.hpp"

#include "core/shader.hpp"  // furPath

#include <cstdio>
#include <fstream>
#include <sstream>

bool loadSceneDesc(const std::string& nameOrPath, SceneDesc& d) {
    const bool isPath = nameOrPath.size() > 6 && nameOrPath.substr(nameOrPath.size() - 6) == ".scene";
    const std::string file = isPath ? nameOrPath : furPath("scenes/" + nameOrPath + ".scene");
    std::ifstream in(file);
    if (!in) {
        std::fprintf(stderr, "[scene] cannot open %s\n", file.c_str());
        return false;
    }
    d = SceneDesc{};
    d.name = isPath ? file.substr(file.find_last_of("/\\") + 1, file.size() - file.find_last_of("/\\") - 7) : nameOrPath;
    std::string line;
    int lineNo = 0;
    while (std::getline(in, line)) {
        ++lineNo;
        if (auto h = line.find('#'); h != std::string::npos) line.resize(h);
        std::istringstream s(line);
        std::string key;
        if (!(s >> key)) continue;
        auto v3 = [&](glm::vec3& v) { s >> v.x >> v.y >> v.z; };
        if (key == "model") s >> d.model;
        else if (key == "hair") s >> d.hair;
        else if (key == "env") s >> d.env;
        else if (key == "up") { std::string u; s >> u; d.upZ = (u == "z" || u == "Z"); }
        else if (key == "ground") s >> d.ground;
        else if (key == "clip") s >> d.clip;
        else if (key == "anim_time") s >> d.animTime;
        else if (key == "camera") { v3(d.camEye); v3(d.camTarget); s >> d.fovy; d.hasCamera = true; }
        else if (key == "fov") s >> d.fovy;
        else if (key == "sun") s >> d.sunAzimuth >> d.sunElevation >> d.sunIntensity;
        else if (key == "env_intensity") s >> d.envIntensity;
        else if (key == "exposure") s >> d.exposure;
        else if (key == "strands") s >> d.strands;
        else if (key == "segments") s >> d.segments;
        else if (key == "hair_color") { v3(d.hairColor); d.hasHairColor = true; }
        else if (key == "width") s >> d.rootWidth >> d.tipWidth;
        else if (key == "eumelanin") s >> d.eumelanin;
        else { std::fprintf(stderr, "[scene] %s:%d: unknown key '%s'\n", file.c_str(), lineNo, key.c_str()); continue; }
        if (s.fail()) std::fprintf(stderr, "[scene] %s:%d: bad value for '%s'\n", file.c_str(), lineNo, key.c_str());
    }
    std::printf("[scene] %s (%s)\n", d.name.c_str(), file.c_str());
    return true;
}
