#version 460 core
#include "common.glsl"
#include "hair_shading.glsl"
// Each shell texel cell holds one strand with a random height; it is drawn on this shell if
// the strand reaches this height, as a disc that tapers towards the tip. Owner: P2.
// TODO(P2): fins at silhouettes; clumping; density/length maps from grooming.
in vec3 vPos;
in vec3 vN;
in vec3 vT;
in vec2 vUV;
in float vH;
out vec4 oColor;
uniform float u_opacity;  // < 1 during the hybrid cross-fade (stochastic, order independent)
void main() {
    if (ign(gl_FragCoord.xy) >= u_opacity) discard;
    vec2 g = vUV * u_geom2.z;
    ivec2 cell = ivec2(floor(g));
    vec2 f = fract(g) * 2.0 - 1.0;
    uint s = pcg(uint(cell.x) * 73856093u ^ uint(cell.y) * 19349663u);
    float height = mix(1.0 - u_geom2.y, 1.0, rand01(s));
    if (vH > height) discard;
    float radius = u_geom2.w * (1.0 - vH / height);
    if (length(f) > radius) discard;

    vec3 N = normalize(vN);
    vec3 albedo = texture(u_albedoTex, vUV).rgb * u_base.rgb * mix(u_base.a, 1.0, vH);
    vec3 c = shadeHair(vPos, normalize(vT), N, albedo, rand01(s ^ 0x5bd1e995u), 0.0, vH);
    oColor = vec4(c, 1.0);
}
