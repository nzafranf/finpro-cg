// common.glsl: shared declarations. Mirrors src/fur/groom.hpp, src/fur/fur_params.hpp and
// src/scene/model.hpp. Change both sides together.

layout(std140, binding = 0) uniform Frame {
    mat4 u_view;
    mat4 u_proj;
    mat4 u_viewProj;
    mat4 u_invViewProj;
    vec4 u_camPos;    // xyz
    vec4 u_viewport;  // xy = render size in pixels
    mat4 u_lightViewProj;  // sun shadow map (orthographic)
    vec4 u_shadow;         // x enabled, y fur bias (world), z PCF radius (texels), w ground height
};

layout(std140, binding = 1) uniform FurParams {
    vec4 u_base;    // rgb tint, a = root darkening
    vec4 u_geom;    // x length, y root width, z tip width, w droop
    vec4 u_geom2;   // x lie-down, y length variation, z shell density, w shell thickness
    vec4 u_shade;   // x spec shift, y spec exp 1, z spec exp 2, w spec strength
    vec4 u_hair;    // x beta_m, y beta_n, z alpha (rad), w eta
    vec4 u_light;   // xyz direction to sun, w intensity
    vec4 u_light2;  // rgb sun colour, w env intensity
    ivec4 u_mode;   // x shading model, y segments, z shell count, w strand count
    vec4 u_lod;     // x near, y far, z shell opacity, w strand keep fraction
    vec4 u_misc;    // x env max mip, y exposure, z time, w eumelanin
    vec4 u_occl;    // x fur self-shadow density, y ambient occlusion at the root, zw unused
};

struct SkinnedVertex { vec4 pos; vec4 nrm; vec4 uv; };
struct StrandRoot { uint tri; float b1; float b2; uint seed; };
struct StrandInfo { vec2 rootUV; float len; float lodRank; };

layout(std430, binding = 0) buffer SkinnedVerts { SkinnedVertex verts[]; };
layout(std430, binding = 1) buffer Indices { uint indices[]; };
layout(std430, binding = 2) buffer Roots { StrandRoot roots[]; };
layout(std430, binding = 3) buffer Points { vec4 points[]; };  // xyz pos, w = t along strand
layout(std430, binding = 4) buffer Infos { StrandInfo infos[]; };
layout(std430, binding = 5) buffer RootNormals { vec4 rootNormals[]; };  // xyz surface normal at the root

layout(binding = 0) uniform sampler2D u_envTex;     // equirectangular HDRI
layout(binding = 1) uniform sampler2D u_albedoTex;  // model base colour (sRGB)
layout(binding = 3) uniform sampler2DShadow u_shadowMap;  // sun depth (body + strands), hardware compare

const float PI = 3.14159265358979;

uint pcg(uint v) {
    uint s = v * 747796405u + 2891336453u;
    uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u;
    return (w >> 22u) ^ w;
}
float rand01(uint v) { return float(pcg(v)) * (1.0 / 4294967296.0); }

// Interleaved gradient noise: stable per-pixel dither for stochastic (order-independent) fades.
float ign(vec2 fragCoord) { return fract(52.9829189 * fract(dot(fragCoord, vec2(0.06711056, 0.00583715)))); }

vec2 dirToEquirect(vec3 d) {
    return vec2(atan(d.z, d.x) / (2.0 * PI) + 0.5, acos(clamp(d.y, -1.0, 1.0)) / PI);
}

vec3 envLookup(vec3 dir, float lod) {
    return textureLod(u_envTex, dirToEquirect(normalize(dir)), lod).rgb * u_light2.w;
}
