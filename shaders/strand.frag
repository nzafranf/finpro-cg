#version 460 core
#include "common.glsl"
#include "hair_shading.glsl"
// Owner: P2 (geometry) / P3 (shading, transparency).
// Transparency: stochastic MSAA coverage. alpha = sub-pixel coverage * tip fade is turned into
// a random subset of round(alpha * samples + noise) samples, so the AVERAGE coverage is right
// even when alpha << 1/samples (fine hair: plain alpha-to-coverage rounds that to zero and the
// fur disappears). Noise is uncorrelated between overlapping strands, which is what makes
// many thin strands add up to the right density.
// TODO(P3): weighted blended OIT (McGuire & Bavoil 2013) for smoother results at low MSAA.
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
    float tipFade = 1.0 - 0.85 * smoothstep(0.6, 1.0, vt);  // real fibre tips are thin and translucent
    float alpha = clamp(vCoverage * tipFade, 0.0, 1.0);

    int S = max(gl_NumSamples, 1);
    uint h = pcg(floatBitsToUint(gl_FragCoord.x) * 1973u ^ floatBitsToUint(gl_FragCoord.y) * 9277u ^ uint(gl_PrimitiveID) * 26699u);
    int n = int(floor(alpha * float(S) + rand01(h)));
    if (n <= 0) discard;
    uint full = S >= 32 ? 0xffffffffu : (1u << uint(S)) - 1u;
    uint bits = n >= 32 ? 0xffffffffu : (1u << uint(n)) - 1u;
    uint r = pcg(h) % uint(S);  // rotate the n set bits to a random position within S bits
    uint mask = ((bits << r) | (bits >> (uint(S) - r))) & full;
    gl_SampleMask[0] = int(mask);

    vec3 albedo = texture(u_albedoTex, vRootUV).rgb * u_base.rgb * mix(u_base.a, 1.0, vt);
    vec3 c = shadeHair(vPos, normalize(vT), normalize(vN), albedo, vNoise, vSide, vt);
    oColor = vec4(c, 1.0);
}
