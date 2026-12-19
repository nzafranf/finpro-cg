#version 460 core
#include "common.glsl"
// Strands as camera-facing ribbons, pulled from points[] (no vertex buffers).
// glDrawArrays(GL_TRIANGLES, 0, strandCount * segments * 6). Owner: P2.
out vec3 vPos;
out vec3 vT;
out vec3 vN;
out float vt;
out float vSide;
flat out vec2 vRootUV;
flat out float vNoise;

void main() {
    int S = u_mode.y;
    int strand = gl_VertexID / (S * 6);
    int local = gl_VertexID % (S * 6);
    int seg = local / 6;
    int c = local % 6;
    // two triangles per segment: (side, end) per corner
    const ivec2 corner[6] = ivec2[6](ivec2(0, 0), ivec2(1, 0), ivec2(0, 1), ivec2(0, 1), ivec2(1, 0), ivec2(1, 1));
    int side = corner[c].x, end = corner[c].y;

    StrandInfo info = infos[strand];
    float keep = u_lod.w;
    if (info.lodRank >= keep) {  // LOD: strand not drawn (degenerate triangle)
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        return;
    }
    uint base = uint(strand * (S + 1));
    vec4 p0 = points[base + uint(seg)], p1 = points[base + uint(seg + 1)];
    vec3 P = end == 0 ? p0.xyz : p1.xyz;
    float t = end == 0 ? p0.w : p1.w;
    vec3 T = normalize(p1.xyz - p0.xyz);
    vec3 toCam = normalize(u_camPos.xyz - P);
    vec3 sideV = normalize(cross(T, toCam));
    // widen surviving strands so the total coverage stays about constant (sqrt(N/k) rule)
    float w = mix(u_geom.y, u_geom.z, t) / sqrt(max(keep, 1e-3));
    float sgn = side == 0 ? -1.0 : 1.0;
    P += sideV * (0.5 * w * sgn);

    vPos = P;
    vT = T;
    vN = normalize(cross(sideV, T));  // ribbon normal, faces the camera
    vt = t;
    vSide = sgn;
    vRootUV = info.rootUV;
    vNoise = fract(info.lodRank * 7.31);
    gl_Position = u_viewProj * vec4(P, 1.0);
}
