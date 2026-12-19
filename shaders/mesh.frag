#version 460 core
#include "common.glsl"
// Skin under the fur: albedo darkened like the fur roots, Lambert + ambient.
in vec3 vPos;
in vec3 vN;
in vec2 vUV;
out vec4 oColor;
uniform float u_skinDarken;  // 1 when drawing the bare mesh, root darkening under fur
void main() {
    vec3 N = normalize(vN);
    if (!gl_FrontFacing) N = -N;
    vec3 albedo = texture(u_albedoTex, vUV).rgb * u_base.rgb * u_skinDarken;
    vec3 L = normalize(u_light.xyz);
    vec3 sun = u_light2.rgb * u_light.w * shadowFactor(vPos);
    vec3 c = albedo / PI * max(dot(N, L), 0.0) * sun + albedo * envLookup(N, max(0.0, u_misc.x - 3.0));
    oColor = vec4(c, 1.0);
}
