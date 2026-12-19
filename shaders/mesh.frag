#version 460 core
#include "common.glsl"
#include "hair_shading.glsl"
// Skin under the fur: albedo darkened like the fur roots, Lambert + ambient. Under fur it gets
// the same occlusion as a fibre root (t = 0), since the whole coat sits on top of it.
in vec3 vPos;
in vec3 vN;
in vec2 vUV;
out vec4 oColor;
uniform float u_skinDarken;  // 1 when drawing the bare mesh, root darkening under fur
uniform float u_underFur;    // 1 when fur is drawn on top, 0 for the bare mesh
void main() {
    vec3 N = normalize(vN);
    if (!gl_FrontFacing) N = -N;
    vec3 albedo = texture(u_albedoTex, vUV).rgb * u_base.rgb * u_skinDarken;
    vec3 L = normalize(u_light.xyz);
    float vis = shadowVisibility(vPos, u_shadow.y * 0.25, u_shadow.z);
    float ao = 1.0;
    if (u_underFur > 0.5) { vis *= furTransmittance(N, L, 0.0); ao = furAmbientOcclusion(0.0); }
    vec3 sun = u_light2.rgb * u_light.w * vis;
    vec3 c = albedo / PI * max(dot(N, L), 0.0) * sun + albedo * envLookup(N, max(0.0, u_misc.x - 3.0)) * ao;
    oColor = vec4(c, 1.0);
}
