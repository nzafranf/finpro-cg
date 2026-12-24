// Part 2 (problem and data), the two 3D pieces around the real three-pane footage. Pure function of t (s):
//   0 .. 6.5    an ultrasound probe on the open brain, the scan fan sweeping into the tissue
//   6.5 .. 20   the real volume as a glass block; the 12 after-resection landmark pairs of RESECT Case 1
//               appear at their real relative positions (mm, scaled), amber = MRI point, teal = ultrasound point
// us-fan.png: a crop of our viewer's ultrasound pane. Data: Xiao et al., RESECT (2017), CC BY 4.0.
import * as THREE from 'three';
import * as O from './opening.js';
import {G, TEAL, AMBER, WHITE, basic, rod, bead, glow, block, C0, val, kitReady, load, hideWorld, look, rng} from './kit.js';
const {V, prog, win, sm, io, outc, alpha} = O;
const PI = Math.PI, SPLIT = 6.5;
const lerp = (a, b, k) => a + (b - a) * k;

// ---------------------------------------------------------------- A: probe on the open brain
const NW = O.NW, HW = O.HW;
const side = V().crossVectors(NW, V(0, 1, 0)).normalize();          // horizontal tangent at the opening
const up2 = V().crossVectors(side, NW).normalize();
const CAM0 = HW.clone().addScaledVector(NW, .5).addScaledVector(side, .3).addScaledVector(up2, .12);
const CAM1 = HW.clone().addScaledVector(NW, .3).addScaledVector(side, .17).addScaledVector(up2, .06);
const AIM = HW.clone().addScaledVector(NW, -.03);
const TIP = HW.clone().addScaledVector(NW, -.008);                  // where the probe meets the brain

const probe = new THREE.Group(); G.add(probe); probe.scale.setScalar(.62);
{
  const white = new THREE.MeshPhysicalMaterial({color: 0xeef1f4, roughness: .28, clearcoat: .9, clearcoatRoughness: .2});
  const grey = new THREE.MeshPhysicalMaterial({color: 0x39414b, roughness: .45, clearcoat: .4});
  const head = new THREE.Mesh(new THREE.CapsuleGeometry(.006, .022, 6, 16).rotateZ(PI / 2), grey); head.position.y = .006;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(.009, .014, .03, 24), white); neck.position.y = .026;
  const grip = new THREE.Mesh(new THREE.CapsuleGeometry(.0125, .085, 8, 24), white); grip.position.y = .09;
  const band = new THREE.Mesh(new THREE.TorusGeometry(.0128, .0016, 8, 32).rotateX(PI / 2), new THREE.MeshBasicMaterial({color: TEAL, toneMapped: false})); band.position.y = .06;
  const cable = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, .14, 0), V(0, .2, .01), V(.03, .28, .05), V(.1, .34, .12)]), 30, .0035, 8),
    new THREE.MeshStandardMaterial({color: 0x1b2027, roughness: .5}));
  probe.add(head, neck, grip, band, cable);
}
// the scan fan: a sector under the probe, textured with a real ultrasound crop, revealed by a sweeping line
const fanMat = new THREE.ShaderMaterial({
  transparent: true, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
  uniforms: {map: {value: null}, reveal: {value: 0}, opacity: {value: 0}, sweep: {value: 0}, hw: {value: .55}},
  vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: `uniform sampler2D map; uniform float reveal, opacity, sweep, hw; varying vec2 vP;
    void main(){
      float r = length(vP) / .15, a = atan(vP.x, -vP.y);           // apex at the origin, the fan opens along -y
      if (r > 1. || abs(a) > hw) discard;
      vec2 uv = vec2(.5 + a / (2. * hw), 1. - r);
      vec3 c = texture2D(map, uv).rgb;
      float edge = smoothstep(.985, 1., r) + smoothstep(hw - .02, hw, abs(a));
      float shown = step(r, reveal);
      float line = exp(-pow((a / hw - sweep) * 18., 2.)) * .6;
      vec3 col = pow(c, vec3(.8)) * 1.7 + vec3(.13, .83, .77) * (edge * .9 + line * .5);
      gl_FragColor = vec4(col, opacity * shown * (.92 * smoothstep(1., .9, r) + edge));
    }`,
});
const fan = new THREE.Mesh(new THREE.PlaneGeometry(.32, .32), fanMat); fan.renderOrder = 9; probe.add(fan);

function probeAt(t) {
  const come = prog(t, .3, 2.0, outc);
  const rock = .14 * Math.sin((t - 3.4) * 2.1) * win(t, 4.4, 4.9, 6.4, 7.0);
  const axis = NW.clone().applyAxisAngle(side, .4 + rock);          // leaning towards the crown, so the opening stays in view
  probe.quaternion.setFromUnitVectors(V(0, 1, 0), axis);
  probe.position.copy(TIP).addScaledVector(axis, (1 - come) * .12);
  // the fan's plane faces the camera: rotate the probe about its own axis so local z points at the viewer
  probe.updateMatrixWorld();
  const toCam = CAM1.clone().sub(TIP); toCam.addScaledVector(axis, -toCam.dot(axis)).normalize();
  const localZ = V(0, 0, 1).applyQuaternion(probe.quaternion);
  const ang = Math.atan2(V().crossVectors(localZ, toCam).dot(axis), localZ.dot(toCam));
  probe.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, ang));
  alpha(probe, 1);
  fanMat.uniforms.opacity.value = prog(t, 3.5, 3.9);                // the fan opens on "ultrasound"
  fanMat.uniforms.reveal.value = prog(t, 3.55, 4.6, sm);
  fanMat.uniforms.sweep.value = Math.sin((t - 2) * 2.6);
}

// ---------------------------------------------------------------- B: the volume and the landmark pairs
// RESECT Case 1, after resection: [MRI x, y, z, ultrasound x, y, z] in mm, relative to the pairs' centre
const PAIRS = [[-4.63, -6.97, -.24, -6.15, -7.56, -.07], [1.76, -4.04, 2.35, .02, -4.5, 3.29], [-1.73, 1.65, 1.76, -4.2, .95, 2.81],
  [-2.0, -1.16, -4.82, -3.87, -2.68, -3.62], [-1.83, 6.47, -5.72, -3.65, 5.02, -3.15], [-4.29, 5.05, 6.54, -4.6, 4.17, 5.78],
  [-3.99, 12.77, -.55, -4.09, 8.94, 2.27], [9.32, -4.77, -2.09, 4.66, -6.31, -2.06], [-4.05, -8.1, -9.59, -9.32, -12.77, -2.99],
  [6.25, -1.14, 3.11, 1.76, 2.58, 3.45], [-6.8, -8.43, -2.63, -7.77, -8.07, -2.89], [-6.63, 2.24, 9.59, -9.06, 2.93, 8.67]];
const MM = 1.2 / 192;                                                 // block units per mm (the block is 192 mm wide)
const mm = (x, y, z) => V(x, z, -y).multiplyScalar(MM);              // RAS -> block axes (x right, y up, z towards the viewer)
let CC, vol, pairs = [], labels = [];
const B = new THREE.Group(); G.add(B);

function buildB() {
  // the centre of the pairs sits in the right hemisphere, near the resection; find tissue there in the real slices
  let best = C0.clone().add(V(.26, .12, .04)), bv = 0;
  const R = rng(7); for (let i = 0; i < 400; i++) { const p = C0.clone().add(V(.18 + .16 * R(), .04 + .16 * R(), -.08 + .2 * R()));
    const v = val(p); if (v > bv && v < 200) { bv = v; best = p; } if (v > 110 && v < 170) { best = p; break; } }
  CC = best;
  vol = block({opacity: .04}); B.add(vol);
  PAIRS.forEach((q, i) => {
    const a = CC.clone().add(mm(q[0], q[1], q[2])), b = CC.clone().add(mm(q[3], q[4], q[5]));
    const g = {a, b, i, d: Math.hypot(q[0] - q[3], q[1] - q[4], q[2] - q[5])};
    g.am = bead(a, .0032, AMBER); g.tm = bead(b, .0032, TEAL); g.ag = glow(a, .02, AMBER, .5); g.tg = glow(b, .02, TEAL, .5);
    g.line = rod(a, b, .0011, basic(WHITE, .85)); g.line.userData.full = b.clone().sub(a);
    g.head = new THREE.Mesh(new THREE.ConeGeometry(.0024, .0065, 16), basic(WHITE, .95));     // points MRI -> ultrasound
    g.head.quaternion.setFromUnitVectors(V(0, 1, 0), g.line.userData.full.clone().normalize());
    B.add(g.am, g.tm, g.ag, g.tg, g.line, g.head); pairs.push(g);
  });
  // two real distances as labels: the largest and the smallest gap
  const tag = (txt, color) => { const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
    x.font = '600 38px "Segoe UI","DejaVu Sans",Arial'; x.fillStyle = color; x.textBaseline = 'middle'; x.fillText(txt, 6, 34);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({map: t, transparent: true, depthTest: false, toneMapped: false})); s.center.set(0, .5); s.scale.set(.044, .011, 1); s.renderOrder = 12; return s; };
  const far = pairs.reduce((m, p) => p.d > m.d ? p : m), near = pairs.reduce((m, p) => p.d < m.d ? p : m);
  for (const [p, off] of [[far, V(.008, .006, 0)], [near, V(.008, .004, 0)]]) {
    const s = tag(p.d.toFixed(2) + ' mm', '#e6edf3'); s.position.copy(p.a.clone().lerp(p.b, .5)).add(off); B.add(s); labels.push(s);
  }
}
function updateB(u) {                                                 // u: seconds into piece B (starts at -0.5)
  O.veil.material.opacity = 1 - prog(u, -.5, .4, sm);               // no fade at the end: parts are stitched together later
  const scanBump = Math.exp(-Math.pow((u - 3.2) / .35, 2));         // the slices brighten on "scan"
  alpha(vol, prog(u, 0, 2.2) * (1 - .55 * prog(u, 5.5, 10.5)) * (1 + .7 * scanBump));
  pairs.forEach((g, k) => {
    const ta = 3.5 + k * .1, tb = 5.25 + k * .1;                    // amber on "before", teal on "matched" (narration word times)
    const pa = prog(u, ta, ta + .35, outc), pb = prog(u, tb, tb + .35, outc), grow = prog(u, tb - .05, tb + .6, io);
    g.am.scale.setScalar(Math.max(.001, pa * (1 + .35 * Math.exp(-8 * Math.max(0, u - ta - .35))))); g.am.visible = pa > 0;
    g.tm.scale.setScalar(Math.max(.001, pb * (1 + .35 * Math.exp(-8 * Math.max(0, u - tb - .35))))); g.tm.visible = pb > 0;
    g.ag.material.opacity = .5 * pa; g.tg.material.opacity = .5 * pb;
    const pulse = 1 + .25 * Math.sin(u * 5 + k) * prog(u, 9.0, 9.6);
    g.ag.scale.setScalar(.02 * pulse); g.tg.scale.setScalar(.02 * pulse);
    // the white link grows from the MRI point to the ultrasound point
    // the shaft stops short of the bead so the head sits just before the ultrasound point
    const full = g.line.userData.full, len = full.length(), stop = Math.max(.001, (len - .0095) / len), gr = Math.max(grow, .001) * stop;
    g.line.scale.set(1, gr, 1); g.line.position.copy(g.a).addScaledVector(full, .5 * gr); g.line.visible = grow > 0 && len > .011;
    g.head.position.copy(g.a).addScaledVector(full, gr + .00325 / len); g.head.visible = grow > .15 && len > .011;
    g.head.material.opacity = .95 * prog(grow, .15, .4, x => Math.min(1, Math.max(0, x)));
  });
  labels.forEach((s, i) => { s.material.opacity = win(u, 10.0 + i * .3, 10.5 + i * .3, 99, 100); });
  // camera: a slow orbit of the whole block, then in to the pairs
  const k = prog(u, 4.6, 10.4, io), az = .75 + .5 * prog(u, -.5, 13, x => x) - .35 * k;
  const target = C0.clone().lerp(CC, k), R = lerp(2.85, .27, k), el = lerp(.62, .38, k);
  O.camera.position.set(target.x + R * Math.sin(az) * Math.cos(el), target.y + R * Math.sin(el), target.z + R * Math.cos(az) * Math.cos(el));
  O.camera.lookAt(target);
}

// ---------------------------------------------------------------- one frame
function update(t) {
  if (t < SPLIT) {
    O.update(26.45); B.visible = false; probe.visible = true;
    O.FEATS.forEach(f => { alpha(f.live, 0); alpha(f.ghost, 0); });
    probeAt(t);
    const k = prog(t, 0, 6.5, sm); O.camera.position.copy(CAM0).lerp(CAM1, k); O.camera.lookAt(AIM);
    O.veil.material.opacity = 0;                                     // no fade at the start
  } else {
    O.update(26.45); hideWorld(); probe.visible = false; B.visible = true;
    updateB(t - SPLIT - .5);
  }
}
window.DURATION = SPLIT + 13.5;
window.frame = t => { update(t); O.render(); return O.renderer.domElement.toDataURL('image/png'); };
window.show = t => { update(t); O.render(); };
Promise.all([kitReady, load('us-fan.png')]).then(([, us]) => {
  us.colorSpace = THREE.NoColorSpace; fanMat.uniforms.map.value = us; buildB(); window.ready = true;
}).catch(e => { window.__error = String(e); });
