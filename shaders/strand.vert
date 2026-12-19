#version 460 core
#include "common.glsl"
// Strands as camera-facing ribbons, pulled from points[] (no vertex buffers).
// glDrawArrays(GL_TRIANGLES, 0, strandCount * segments * 6). Owner: P2.
out vec3 vPos;
out vec3 vT;
out vec3 vN;
out float vt;
out float vSide;
out float vCoverage;  // true width / drawn width (<= 1)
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
    // Strand anti-aliasing: never draw thinner than ~1 pixel; carry the true sub-pixel width
    // as coverage (alpha-to-coverage in the fragment shader) instead of letting it alias.
    vec4 clipP = u_viewProj * vec4(P, 1.0);
    float pixelWorld = 2.0 * clipP.w / (u_proj[1][1] * u_viewport.y);  // world size of one pixel here
    float wDraw = max(w, pixelWorld);
    vCoverage = w / wDraw;
    float sgn = side == 0 ? -1.0 : 1.0;
    P += sideV * (0.5 * wDraw * sgn);

    // Surface normal at the root (smooth, from the skinned triangle): drives shading. The ribbon
    // normal would make diffuse and ambient depend on the view direction.
    StrandRoot r = roots[strand];
    uint i0 = indices[3u * r.tri], i1 = indices[3u * r.tri + 1u], i2 = indices[3u * r.tri + 2u];
    vec3 Ns = (1.0 - r.b1 - r.b2) * verts[i0].nrm.xyz + r.b1 * verts[i1].nrm.xyz + r.b2 * verts[i2].nrm.xyz;

    vPos = P;
    vT = T;
    vN = normalize(Ns);
    vt = t;
    vSide = sgn;
    vRootUV = info.rootUV;
    vNoise = fract(info.lodRank * 7.31);
    gl_Position = u_viewProj * vec4(P, 1.0);
}
