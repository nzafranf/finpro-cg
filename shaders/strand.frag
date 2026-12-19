#version 460 core
#include "common.glsl"
#include "hair_shading.glsl"
// Owner: P2 (geometry) / P3 (shading, transparency).
// TODO(P3): coverage-based alpha for sub-pixel strands + weighted blended OIT
// (McGuire & Bavoil 2013). Currently opaque + MSAA.
in vec3 vPos;
in vec3 vT;
in vec3 vN;
in float vt;
in float vSide;
flat in vec2 vRootUV;
flat in float vNoise;
out vec4 oColor;
void main() {
    vec3 albedo = texture(u_albedoTex, vRootUV).rgb * u_base.rgb * mix(u_base.a, 1.0, vt);
    vec3 c = shadeHair(vPos, normalize(vT), normalize(vN), albedo, vNoise, vSide);
    oColor = vec4(c, 1.0);
}
