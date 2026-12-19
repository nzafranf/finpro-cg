#version 460 core
#include "common.glsl"
#include "shadow.glsl"
// Shadow catcher: invisible except for shadows, multiplied onto the HDRI backdrop
// (glBlendFunc(GL_ZERO, GL_SRC_COLOR)), so the animal sits on the photographed ground.
// Two terms: the sun shadow (from the shadow map) and a soft contact/ambient occlusion blob
// under the body, which is what makes an object look grounded under overcast light.
in vec3 vPos;
in vec2 vLocal;
out vec4 oColor;
uniform vec2 u_blobCenter;    // xz
uniform vec2 u_blobRadius;    // xz half extents of the body footprint
uniform float u_sunStrength;  // darkness of the sun shadow (0..1)
uniform float u_aoStrength;   // darkness of the contact blob (0..1)
void main() {
    float sunShadow = 1.0 - shadowVisibility(vPos, 0.0, u_shadow.z * 2.5);
    vec2 d = (vPos.xz - u_blobCenter) / u_blobRadius;
    float blob = exp(-2.5 * dot(d, d));
    float dark = max(sunShadow * u_sunStrength, blob * u_aoStrength);
    dark *= 1.0 - smoothstep(0.6, 1.0, length(vLocal));  // fade out before the quad edge
    oColor = vec4(vec3(1.0 - dark), 1.0);
}
