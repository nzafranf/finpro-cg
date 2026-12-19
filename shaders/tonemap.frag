#version 460 core
// Exposure + ACES fit (Narkowicz 2015) + gamma 2.2.
// tools/eval/flip_eval.py applies the SAME operator to the pbrt reference. Keep them in sync.
in vec2 vNdc;
out vec4 oColor;
layout(binding = 2) uniform sampler2D u_hdr;
uniform float u_exposure;
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main() {
    vec3 c = texture(u_hdr, vNdc * 0.5 + 0.5).rgb * u_exposure;
    oColor = vec4(pow(aces(c), vec3(1.0 / 2.2)), 1.0);
}
