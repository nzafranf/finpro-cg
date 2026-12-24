// Part 5 (how much does one point matter?), the 3D opening, 15.3 s, timed to lines/part05.json.
// The 12 after-resection landmark pairs of RESECT Case 1 at their real relative positions (Xiao et al. 2017, CC BY 4.0).
// The field is a compactly supported radial blend of the pair offsets (Wendland 1995): an illustration of
// leave-one-out refitting, not the app's exact solver.
import * as THREE from 'three';
import * as O from './opening.js';
import {G, TEAL, AMBER, WHITE, YEL, basic, rod, bead, glow, block, C0, kitReady, hideWorld} from './kit.js';
const {V, prog, win, sm, io, outc, alpha} = O;
const PI = Math.PI, lerp = (a, b, k) => a + (b - a) * k;
const PAIRS = [[-4.63, -6.97, -.24, -6.15, -7.56, -.07], [1.76, -4.04, 2.35, .02, -4.5, 3.29], [-1.73, 1.65, 1.76, -4.2, .95, 2.81],
  [-2.0, -1.16, -4.82, -3.87, -2.68, -3.62], [-1.83, 6.47, -5.72, -3.65, 5.02, -3.15], [-4.29, 5.05, 6.54, -4.6, 4.17, 5.78],
  [-3.99, 12.77, -.55, -4.09, 8.94, 2.27], [9.32, -4.77, -2.09, 4.66, -6.31, -2.06], [-4.05, -8.1, -9.59, -9.32, -12.77, -2.99],
  [6.25, -1.14, 3.11, 1.76, 2.58, 3.45], [-6.8, -8.43, -2.63, -7.77, -8.07, -2.89], [-6.63, 2.24, 9.59, -9.06, 2.93, 8.67]];
const MM = 1.2 / 192, mm = (x, y, z) => V(x, z, -y).multiplyScalar(MM), RAD = 11 * MM, P9 = 8;
const CC = C0.clone().add(V(.26, .12, .05));
let S = {};
const phi = r => r >= 1 ? 0 : Math.pow(1 - r, 4) * (4 * r + 1);
function field(p, skip = -1) {                       // lookup offset at p, from every pair except skip
  const s = V(); let sw = 0;
  S.pairs.forEach((q, i) => { if (i === skip) return; const w = phi(p.distanceTo(q.b) / RAD); s.addScaledVector(q.d, w); sw += w; });
  return sw > 0 ? s.multiplyScalar(Math.min(1, sw) / sw) : s;
}
function build() {
  hideWorld();
  S.vol = block({opacity: .035}); G.add(S.vol);
  S.pairs = PAIRS.map(q => { const a = CC.clone().add(mm(q[0], q[1], q[2])), b = CC.clone().add(mm(q[3], q[4], q[5])); return {a, b, d: a.clone().sub(b)}; });
  S.pm = S.pairs.map(q => {
    const g = new THREE.Group(); g.add(bead(q.a, .0032, AMBER), bead(q.b, .0032, TEAL), glow(q.a, .02, AMBER, .5), glow(q.b, .02, TEAL, .5), rod(q.a, q.b, .0009, basic(WHITE, .8)));
    G.add(g); return g;
  });
  // field arrows on a lattice around the cluster
  S.arrows = [];
  for (let i = -4; i <= 4; i++) for (let j = -2; j <= 2; j++) for (let k = -4; k <= 4; k++) {
    const p = CC.clone().add(V(i * .02, j * .02, k * .02)), f0 = field(p); if (f0.length() < .0015) continue;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.0005, .0005, 1, 6), basic(0xbfe9ff, .7)), head = new THREE.Mesh(new THREE.ConeGeometry(.0014, .004, 8), basic(0xbfe9ff, .8));
    G.add(shaft, head); S.arrows.push({p, f0, shaft, head, skip: {}});
  }
  S.glow = glow(S.pairs[P9].b, .1, YEL, 0); G.add(S.glow);
}
function setArrow(A, v) {
  const L = v.length() * .9; const show = L > .0012; A.shaft.visible = A.head.visible = show; if (!show) return;
  const u = v.clone().normalize(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), u);
  A.shaft.quaternion.copy(q); A.shaft.scale.set(1, Math.max(.001, L - .004), 1); A.shaft.position.copy(A.p).addScaledVector(u, (L - .004) / 2);
  A.head.quaternion.copy(q); A.head.position.copy(A.p).addScaledVector(u, L - .002);
}
const fieldSkip = (A, i) => A.skip[i] ?? (A.skip[i] = field(A.p, i));
function update(t) {
  O.update(26.45); hideWorld(); O.veil.material.opacity = 0;
  // camera: a slow orbit around the cluster
  const az = .6 + .35 * t / 15, R = .34 - .05 * sm(t / 15), el = .42;
  O.camera.position.set(CC.x + R * Math.sin(az) * Math.cos(el), CC.y + R * Math.sin(el), CC.z + R * Math.cos(az) * Math.cos(el)); O.camera.lookAt(CC);
  // which pair is out, and how far: pair 9 on "leave one pair out" (6.45) / "put it back" (8.64); then every pair in turn
  let out = -1, k = 0;
  if (t < 11.6) { out = P9; k = win(t, 6.2, 6.7, 8.5, 9.0); }
  else { const s = (t - 11.9) / .26; if (s >= 0 && s < 12) { out = Math.floor(s); const f = s - out; k = Math.sin(PI * Math.min(1, f * 1.15)); } }
  const refit = t < 11.6 ? win(t, 7.0, 7.6, 8.5, 9.0) : k;
  S.pm.forEach((g, i) => { const lift = i === out ? k : 0; g.position.set(0, .05 * lift, 0); alpha(g, 1 - .7 * lift); });
  let change = 0;
  S.arrows.forEach(A => { if (out < 0 || refit <= 0) { setArrow(A, A.f0); return; }
    const f1 = fieldSkip(A, out), v = A.f0.clone().lerp(f1, refit); change = Math.max(change, A.f0.distanceTo(f1)); setArrow(A, v); });
  if (out >= 0) S.glow.position.copy(S.pairs[out].b);
  S.glow.material.opacity = Math.min(.85, change / (3 * MM)) * refit; S.glow.scale.setScalar(.05 + Math.min(.12, change * 6));
}
window.DURATION = 15.3;
window.frame = t => { update(t); O.render(); return O.renderer.domElement.toDataURL('image/png'); };
window.show = t => { if (S.pairs) update(t); O.render(); };
kitReady.then(() => { build(); window.ready = true; }).catch(e => { window.__error = String(e); });
