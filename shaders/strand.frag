#version 460 core
#include "common.glsl"
#include "hair_shading.glsl"
// Owner: P2 (geometry) / P3 (shading, transparency).
// Transparency is currently MSAA + alpha-to-coverage: alpha = sub-pixel coverage * tip fade.
// TODO(P3): weighted blended OIT (McGuire & Bavoil 2013) for smoother, sorted-looking blending.
in vec3 vPos;
in vec3 vT;
in vec3 vN;
in float vt;
in float vSide;
in float vCoverage;
flat in vec2 vRootUV;
flat in float vNoise;
out vec4 oColor;
void main() {
    vec3 albedo = texture(u_albedoTex, vRootUV).rgb * u_base.rgb * mix(u_base.a, 1.0, vt);
    vec3 c = shadeHair(vPos, normalize(vT), normalize(vN), albedo, vNoise, vSide, vt);
    float tipFade = 1.0 - 0.85 * smoothstep(0.6, 1.0, vt);  // real fibre tips are thin and translucent
    oColor = vec4(c, vCoverage * tipFade);
}
