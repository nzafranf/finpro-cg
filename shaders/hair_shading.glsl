// hair_shading.glsl: fiber lighting models (shading ladder B1-B4). Owner: P3.
#include "shadow.glsl"
// Conventions: T = unit fiber tangent (root -> tip), V = unit direction to the eye,
// L = unit direction to the light, N = unit "surface" normal (used for tangent shifting and
// ambient). All functions return outgoing radiance per unit light intensity (multiply by
// light colour * intensity * shadow outside).

// Scheuermann's strand specular (half-vector form of Kajiya-Kay).
float strandSpecular(vec3 T, vec3 H, float exponent) {
    float TH = dot(T, H);
    float sinTH = sqrt(max(0.0, 1.0 - TH * TH));
    return smoothstep(-1.0, 0.0, TH) * pow(sinTH, exponent);
}

// B1: Kajiya & Kay 1989. Diffuse = sin(T,L), one white specular cone.
vec3 shadeKajiyaKay(vec3 T, vec3 V, vec3 L, vec3 N, vec3 albedo) {
    float TL = dot(T, L);
    float diffuse = sqrt(max(0.0, 1.0 - TL * TL));
    float spec = strandSpecular(T, normalize(L + V), u_shade.y);
    return albedo * diffuse / PI + vec3(spec * u_shade.w);
}

// B2: Scheuermann 2004. Two specular lobes on tangents shifted along N: a white primary
// (shifted towards the tip) and an albedo-tinted, noisy secondary (shifted towards the root).
vec3 shadeScheuermann(vec3 T, vec3 V, vec3 L, vec3 N, vec3 albedo, float noise) {
    vec3 H = normalize(L + V);
    float shift = noise - 0.5;
    vec3 T1 = normalize(T + (u_shade.x + shift * 0.3) * N);
    vec3 T2 = normalize(T + (u_shade.x - 0.2 + shift * 0.3) * N);
    float s1 = strandSpecular(T1, H, u_shade.y);
    float s2 = strandSpecular(T2, H, u_shade.z) * smoothstep(0.3, 0.7, noise);
    float diffuse = clamp(mix(0.25, 1.0, dot(N, L)), 0.0, 1.0);
    return albedo * diffuse / PI + u_shade.w * (vec3(s1) + s2 * albedo);
}

// B3: real-time Marschner (Karis 2016, "Physically Based Hair Shading in Unreal").
// TODO(P3): implement R / TT / TRT with Gaussian M_p (shifts -alpha, alpha/2, 3alpha/2),
// N_R = 0.25*cos(phi/2)*F, Karis' TT and TRT approximations, absorption from eumelanin.
// Inputs available: u_hair (beta_m, beta_n, alpha, eta), u_misc.w (eumelanin).
vec3 shadeMarschnerKaris(vec3 T, vec3 V, vec3 L, vec3 N, vec3 albedo, float noise) {
    return shadeScheuermann(T, V, L, N, albedo, noise);
}

// B4: port of pbrt-v4 HairBxDF::f (d'Eon M_p, Chiang logistic N_p, residual lobe),
// evaluated at the per-fragment offset h across the ribbon. h in [-1, 1].
// TODO(P3): port from pbrt-v4 src/pbrt/bxdfs.{h,cpp}; validate against the pbrt reference.
vec3 shadePbrtHair(vec3 T, vec3 V, vec3 L, vec3 N, vec3 albedo, float noise, float h) {
    return shadeMarschnerKaris(T, V, L, N, albedo, noise);
}

// Cheap stand-in for fur self-shadowing (until deep opacity maps, ladder C): light reaching a
// point at height t in the coat (0 root, 1 tip) has crossed roughly (1 - t) of the coat's
// thickness, more when the sun is grazing. Beer-Lambert with an artist density. N = surface
// normal at the root.
float furTransmittance(vec3 N, vec3 L, float t) {
    float NL = dot(N, L);
    float path = (1.0 - t) / max(NL * 0.5 + 0.5, 0.15);  // wrap: back-lit fur is mostly handled by the shadow map
    return exp(-u_occl.x * path);
}
float furAmbientOcclusion(float t) { return mix(u_occl.y, 1.0, t * t * (3.0 - 2.0 * t)); }

// Full lighting: sun * shadows + occluded ambient from the blurred environment.
// N = surface normal at the root (drives tangent shifts, diffuse wrap and ambient),
// h = offset across the fiber in [-1, 1], t = position along the fiber (0 root, 1 tip).
vec3 shadeHair(vec3 worldPos, vec3 T, vec3 N, vec3 albedo, float noise, float h, float t) {
    vec3 V = normalize(u_camPos.xyz - worldPos);
    vec3 L = normalize(u_light.xyz);
    vec3 f;
    int model = u_mode.x;
    if (model == 0) f = shadeKajiyaKay(T, V, L, N, albedo);
    else if (model == 1) f = shadeScheuermann(T, V, L, N, albedo, noise);
    else if (model == 2) f = shadeMarschnerKaris(T, V, L, N, albedo, noise);
    else f = shadePbrtHair(T, V, L, N, albedo, noise, h);
    float vis = shadowVisibility(worldPos, u_shadow.y, u_shadow.z) * furTransmittance(N, L, t);
    vec3 sun = u_light2.rgb * u_light.w * vis;
    vec3 ambient = albedo * envLookup(N, max(0.0, u_misc.x - 3.0)) * furAmbientOcclusion(t);
    return f * sun + ambient;
}
