// shadow.glsl: sun shadow lookups. FRAGMENT SHADERS ONLY (uses gl_FragCoord). Owner: P3.
// Sun visibility from an ordinary shadow map with a rotated-disc PCF. 1 = fully lit.
// `bias` is in world units along the sun direction: fur uses a bias of a fraction of the fur
// length so a strand is not shadowed by its immediate neighbours (that local self-shadowing
// is approximated in shadeHair instead), but still by the body and other limbs.
// TODO(P3): replace with deep opacity maps (Yuksel & Keyser 2008) for real fur self-shadowing.
float shadowVisibility(vec3 worldPos, float bias, float radiusTexels) {
    if (u_shadow.x < 0.5) return 1.0;
    vec4 c = u_lightViewProj * vec4(worldPos + normalize(u_light.xyz) * bias, 1.0);
    vec3 p = c.xyz / c.w * 0.5 + 0.5;
    if (any(lessThan(p, vec3(0.0))) || any(greaterThan(p, vec3(1.0)))) return 1.0;
    vec2 texel = radiusTexels / vec2(textureSize(u_shadowMap, 0));
    const vec2 disc[12] = vec2[12](
        vec2(-0.326, -0.406), vec2(-0.840, -0.074), vec2(-0.696, 0.457), vec2(-0.203, 0.621),
        vec2(0.962, -0.195), vec2(0.473, -0.480), vec2(0.519, 0.767), vec2(0.185, -0.893),
        vec2(0.507, 0.064), vec2(0.896, 0.412), vec2(-0.322, -0.933), vec2(-0.792, -0.598));
    float a = 6.2831853 * ign(gl_FragCoord.xy);
    mat2 rot = mat2(cos(a), sin(a), -sin(a), cos(a));
    float vis = 0.0;
    for (int i = 0; i < 12; ++i) vis += texture(u_shadowMap, vec3(p.xy + rot * disc[i] * texel, p.z));
    return vis / 12.0;
}
float shadowFactor(vec3 worldPos) { return shadowVisibility(worldPos, 0.0, u_shadow.z); }
