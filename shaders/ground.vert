#version 460 core
#include "common.glsl"
// Ground plane at the model's feet (y = u_shadow.w), drawn as one quad: glDrawArrays(GL_TRIANGLES, 0, 6).
uniform vec2 u_groundCenter;  // xz
uniform float u_groundHalf;   // half size (world)
out vec3 vPos;
out vec2 vLocal;              // [-1, 1]^2 across the quad
void main() {
    const vec2 c[6] = vec2[6](vec2(-1, -1), vec2(1, -1), vec2(1, 1), vec2(-1, -1), vec2(1, 1), vec2(-1, 1));
    vLocal = c[gl_VertexID];
    vPos = vec3(u_groundCenter.x + vLocal.x * u_groundHalf, u_shadow.w, u_groundCenter.y + vLocal.y * u_groundHalf);
    gl_Position = u_viewProj * vec4(vPos, 1.0);
}
