#version 460 core
#include "common.glsl"
in vec2 vNdc;
out vec4 oColor;
void main() {
    vec4 w = u_invViewProj * vec4(vNdc, 1.0, 1.0);
    vec3 dir = normalize(w.xyz / w.w - u_camPos.xyz);
    oColor = vec4(envLookup(dir, 0.0), 1.0);
}
