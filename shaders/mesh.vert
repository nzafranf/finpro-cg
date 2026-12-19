#version 460 core
#include "common.glsl"
// Vertex pulling: drawn with glDrawElements, so gl_VertexID is the index value.
out vec3 vPos;
out vec3 vN;
out vec2 vUV;
void main() {
    SkinnedVertex v = verts[gl_VertexID];
    vPos = v.pos.xyz;
    vN = v.nrm.xyz;
    vUV = v.uv.xy;
    gl_Position = u_viewProj * vec4(vPos, 1.0);
}
