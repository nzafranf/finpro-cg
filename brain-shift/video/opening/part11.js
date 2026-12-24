// Part 11 (limits), the 3D opening, 30 s, timed to lines/part11.json.
// The 12 after-resection pairs of RESECT Case 1 (Xiao et al. 2017, CC BY 4.0) at their real relative positions;
// the field is a compactly supported radial blend of their offsets (Wendland 1995), an illustration of the estimate.
// Held-out mean errors after resection (report Table 2): one shift 2.865 mm, our warp 3.600 mm.
// Sensitivity colour here = how far the drawn field moves when that pair is left out (illustration).
import * as THREE from 'three';
import * as O from './opening.js';
import {G, TEAL, AMBER, WHITE, ROSE, YEL, basic, rod, bead, glow, block, C0, kitReady, hideWorld} from './kit.js';
const {V, prog, win, sm, io, outc, alpha} = O;
const PI = Math.PI, lerp = (a, b, k) => a + (b - a) * k;
const T = {limits: 1.41, patient: 3.19, estimate: 5.55, dozen: 6.42, scan: 7.67, after: 11.1, shift: 12.43, sens: 16.77, each: 19.69,
  conf: 20.46, viewer: 24.57, brain: 25.9, moved: 26.56, diag: 28.73, end: 30};
const PAIRS = [[-4.63, -6.97, -.24, -6.15, -7.56, -.07], [1.76, -4.04, 2.35, .02, -4.5, 3.29], [-1.73, 1.65, 1.76, -4.2, .95, 2.81],
  [-2.0, -1.16, -4.82, -3.87, -2.68, -3.62], [-1.83, 6.47, -5.72, -3.65, 5.02, -3.15], [-4.29, 5.05, 6.54, -4.6, 4.17, 5.78],
  [-3.99, 12.77, -.55, -4.09, 8.94, 2.27], [9.32, -4.77, -2.09, 4.66, -6.31, -2.06], [-4.05, -8.1, -9.59, -9.32, -12.77, -2.99],
  [6.25, -1.14, 3.11, 1.76, 2.58, 3.45], [-6.8, -8.43, -2.63, -7.77, -8.07, -2.89], [-6.63, 2.24, 9.59, -9.06, 2.93, 8.67]];
const MM = 1.2 / 192, mm = (x, y, z) => V(x, z, -y).multiplyScalar(MM), RAD = 11 * MM;
const CC = C0.clone().add(V(.26, .12, .05));
let S = {};
const phi = r => r >= 1 ? 0 : Math.pow(1 - r, 4) * (4 * r + 1);
function field(p, skip = -1) {
  const s = V(); let sw = 0;
  S.pairs.forEach((q, i) => { if (i === skip) return; const w = phi(p.distanceTo(q.b) / RAD); s.addScaledVector(q.d, w); sw += w; });
  return sw > 0 ? s.multiplyScalar(Math.min(1, sw) / sw) : s;
}
function label(txt, hgt, color = '#e6edf3', w = 10) {
  const c = document.createElement('canvas'), m = c.getContext('2d'); m.font = '600 40px "Segoe UI","DejaVu Sans",Arial';
  w = Math.max(w, Math.ceil((m.measureText(txt).width + 48) / 64)); c.width = 64 * w; c.height = 64; const x = c.getContext('2d');
  x.font = '600 40px "Segoe UI","DejaVu Sans",Arial'; x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 32 * w, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({map: t, transparent: true, depthTest: false, depthWrite: false, toneMapped: false}));
  s.scale.set(hgt * w, hgt, 1); s.userData.w = w; s.renderOrder = 14; s.material.userData.alwaysClear = true; G.add(s); return s;
}
function mkArrow(color, r) {
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 8), basic(color, .9)), head = new THREE.Mesh(new THREE.ConeGeometry(r * 3, r * 9, 12), basic(color, .9));
  G.add(shaft, head); return {shaft, head, r};
}
function setArrow(A, p, v, a = 1) {
  const L = v.length(), hl = A.r * 9, show = L > hl * 1.2 && a > .01; A.shaft.visible = A.head.visible = show; if (!show) return;
  const u = v.clone().normalize(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), u);
  A.shaft.quaternion.copy(q); A.shaft.scale.set(1, L - hl, 1); A.shaft.position.copy(p).addScaledVector(u, (L - hl) / 2);
  A.head.quaternion.copy(q); A.head.position.copy(p).addScaledVector(u, L - hl / 2); A.shaft.material.opacity = A.head.material.opacity = .9 * a;
}

function build() {
  O.update(26.45); hideWorld();
  S.vol = block({opacity: .06}); G.add(S.vol);
  S.pairs = PAIRS.map(q => { const a = CC.clone().add(mm(q[0], q[1], q[2])), b = CC.clone().add(mm(q[3], q[4], q[5])); return {a, b, d: a.clone().sub(b)}; });
  S.pm = S.pairs.map(q => { const g = new THREE.Group(), ba = bead(q.a, .0045, AMBER), bb = bead(q.b, .0045, TEAL);
    g.add(ba, bb, rod(q.a, q.b, .0011, basic(WHITE, .7))); G.add(g); return {g, ba, bb}; });
  // field arrows on a lattice around the cluster: the estimate
  S.arrows = [];
  for (let i = -4; i <= 4; i++) for (let j = -2; j <= 2; j++) for (let k = -4; k <= 4; k++) {
    const p = CC.clone().add(V(i * .02, j * .02, k * .02)), f0 = field(p); if (f0.length() < .0015) continue;
    const A = mkArrow(0xbfe9ff, .0005); S.arrows.push({p, f0, A});
  }
  // the single shift: mean of the pair offsets, drawn from the cluster's centre
  S.mean = S.pairs.reduce((s, q) => s.add(q.d), V()).multiplyScalar(1 / S.pairs.length);
  S.bc = S.pairs.reduce((s, q) => s.add(q.b), V()).multiplyScalar(1 / S.pairs.length);
  S.shiftA = mkArrow(WHITE, .003);
  // sensitivity (illustration): max change of the field when a pair is left out
  const sens = S.pairs.map((q, i) => S.arrows.reduce((m, A) => Math.max(m, A.f0.distanceTo(field(A.p, i))), 0)), smax = Math.max(...sens);
  S.sensCol = sens.map(s => { const k = s / smax; return k < .5 ? new THREE.Color(TEAL).lerp(new THREE.Color(AMBER), k * 2) : new THREE.Color(AMBER).lerp(new THREE.Color(ROSE), (k - .5) * 2); });
  // words
  const top = CC.clone().add(V(0, .2, 0));
  S.L1 = label('one patient \u00b7 RESECT Case 1', .03); S.L1.position.copy(top);
  S.L2 = label('12 matched points \u2192 an estimate, not a new scan', .03, '#e6edf3', 16); S.L2.position.copy(top);
  S.L3 = label('after resection:  one shift 2.87 mm  \u00b7  our warp 3.60 mm', .03, '#e6edf3', 17); S.L3.position.copy(top);
  S.L4 = label('sensitivity \u2260 confidence', .03, '#ffd166'); S.L4.position.copy(top);
  S.L5 = label('it helps you look \u00b7 it doesn\u2019t diagnose', .034, '#e6edf3', 14); S.L5.position.copy(top).add(V(0, .03, 0));
}

function update(t) {
  O.update(26.45); hideWorld(); O.veil.material.opacity = 0;
  // camera: a slow orbit, closer for the points, pulling back for the viewer
  const az = .3 + .5 * t / 30, R = lerp(1.5, .36, io(prog(t, 1.0, 7.5))) + .3 * io(prog(t, T.viewer - .5, T.end)), el = .38;
  O.camera.position.set(CC.x + R * Math.sin(az) * Math.cos(el), CC.y + R * Math.sin(el), CC.z + R * Math.cos(az) * Math.cos(el));
  O.camera.lookAt(CC.clone().add(V(0, .05, 0)));
  // labels, one at a time, held in front of the camera near the top of the frame
  const fwd = V(); O.camera.getWorldDirection(fwd); const up = O.camera.up.clone().applyQuaternion(O.camera.quaternion);
  const hud = O.camera.position.clone().addScaledVector(fwd, .3).addScaledVector(up, .085);
  [S.L1, S.L2, S.L3, S.L4, S.L5].forEach(l => { const h = Math.min(.014, .17 / l.userData.w); l.position.copy(hud); l.scale.set(l.userData.w * h, h, 1); });
  alpha(S.L1, win(t, T.patient - .2, T.patient + .3, T.estimate - .2, T.estimate + .2));
  alpha(S.L2, win(t, T.dozen - .1, T.dozen + .4, T.after - .4, T.after));
  alpha(S.L3, win(t, T.shift - .1, T.shift + .4, T.sens - .5, T.sens - .1));
  alpha(S.L4, win(t, T.conf - .1, T.conf + .4, T.viewer - .4, T.viewer));
  alpha(S.L5, prog(t, T.diag - .2, T.diag + .4));
  // the points pop on "dozen"; the estimate (arrows) grows on "estimate"; the field plays on "moved"
  S.pm.forEach((p, i) => { const k = prog(t, T.dozen - .3 + i * .05, T.dozen + .05 + i * .05); alpha(p.g, k); p.g.scale.setScalar(1);
    const sc = prog(t, T.sens - .1 + i * .04, T.sens + .3 + i * .04) * (1 - prog(t, T.viewer, T.viewer + .8));
    p.bb.material.color.copy(new THREE.Color(TEAL).lerp(S.sensCol[i], sc)); p.bb.scale.setScalar(1 + .8 * sc); });
  const ek = prog(t, T.estimate - .2, T.estimate + .8) * (1 - .6 * prog(t, T.after, T.after + .6)) + .6 * prog(t, T.viewer, T.viewer + .8) * prog(t, T.after, T.after + .6);
  const play = .5 + .5 * Math.cos(Math.max(0, t - T.moved) * 2.2);
  S.arrows.forEach(A => setArrow(A.A, A.p, A.f0.clone().multiplyScalar(.9 * (t > T.moved ? play : 1)), ek));
  // one shift on "simple shift"
  const sk = win(t, T.shift - .2, T.shift + .5, T.sens - .5, T.sens);
  setArrow(S.shiftA, S.bc, S.mean.clone().multiplyScalar(4.5 * outc(prog(t, T.shift - .2, T.shift + .6))), sk);
  // lights down a little on "doesn't diagnose" (not to black: parts are stitched later)
  S.vol.children.forEach(c => { if (c.material && c.material.map) c.material.opacity = .06 * (1 - .5 * prog(t, T.diag, T.end)); });
}
window.DURATION = 30;
window.frame = t => { update(t); O.render(); return O.renderer.domElement.toDataURL('image/png'); };
window.show = t => { if (S.L5) update(t); O.render(); };
kitReady.then(() => { build(); window.ready = true; }).catch(e => { window.__error = String(e); });
