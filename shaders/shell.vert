#version 460 core
#include "common.glsl"
// Shell texturing (Lengyel et al. 2001): the mesh is drawn u_mode.z times (instancing), each
// copy pushed out along the normal and bent by gravity. Owner: P2.
out vec3 vPos;
out vec3 vN;
out vec3 vT;
out vec2 vUV;
out float vH;
void main() {
    SkinnedVertex v = verts[gl_VertexID];
    float h = float(gl_InstanceID + 1) / float(u_mode.z);  // height in (0, 1]
    vec3 N = normalize(v.nrm.xyz);
    vec3 g = vec3(0.0, -1.0, 0.0);
    float len = u_geom.x;
    vec3 p = v.pos.xyz + N * len * h + g * (u_geom.w * len * h * h);
    vPos = p;
    vN = N;
    vT = normalize(N * len + g * (2.0 * u_geom.w * len * h));  // d p / d h
    vUV = v.uv.xy;
    vH = h;
    gl_Position = u_viewProj * vec4(p, 1.0);
}
