// Part 8 (seeing where it moved), the 3D opening, 14.3 s, timed to lines/part08.json.
// Why two pictures side by side can hide a shift: a camera sees a folded surface from one direction; tissue slides
// along a fold and the picture barely changes. The surface and its folds are made up (illustration); both panes are
// real renders of this scene from the drawn camera, before and after the slide.
import * as THREE from 'three';
import * as O from './opening.js';
import {G, TEAL, AMBER, WHITE, GREY, YEL, basic, rod, bead, glow, kitReady, hideWorld, cameraBody} from './kit.js';
const {V, prog, win, sm, io, outc, alpha} = O;
const PI = Math.PI, lerp = (a, b, k) => a + (b - a) * k;
const SC = V(0, 1.0, 0), W = .9, D = .6, SHIFT = .075;
let S = {};

const h = (x, z) => .011 * Math.sin(z * 46 + .9 * Math.sin(x * 5.5)) + .004 * Math.sin(x * 9 + z * 7);   // fold height, local coords
const mask = (x, z) => Math.exp(-(x * x / .018 + z * z / .012));                                         // where the tissue slides
function label(txt, hgt, color = '#c9d3de', w = 4) {
  const c = document.createElement('canvas'); c.width = 64 * w; c.height = 64; const x = c.getContext('2d');
  x.font = '600 40px "Segoe UI","DejaVu Sans",Arial'; x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 32 * w, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({map: t, transparent: true, depthTest: false, toneMapped: false})); s.scale.set(hgt * w, hgt, 1); s.renderOrder = 14; s.material.userData.alwaysClear = true; return s;
}
function mkArrow(color, r = .0012) {
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 8), basic(color, .95)), head = new THREE.Mesh(new THREE.ConeGeometry(r * 3, r * 9, 12), basic(color, .95));
  G.add(shaft, head); return {shaft, head, r};
}
function setArrow(A, p, v, a = 1) {
  const L = v.length(), hl = A.r * 9, show = L > hl * 1.2 && a > .01; A.shaft.visible = A.head.visible = show; if (!show) return;
  const u = v.clone().normalize(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), u);
  A.shaft.quaternion.copy(q); A.shaft.scale.set(1, L - hl, 1); A.shaft.position.copy(p).addScaledVector(u, (L - hl) / 2);
  A.head.quaternion.copy(q); A.head.position.copy(p).addScaledVector(u, L - hl / 2);
  A.shaft.material.opacity = A.head.material.opacity = .95 * a;
}

function build() {
  O.update(26.45); hideWorld();
  // the folded surface, shaded by a fixed light (Lambert)
  const g = new THREE.PlaneGeometry(W, D, 220, 150); g.rotateX(-PI / 2);
  const p = g.attributes.position, col = new Float32Array(p.count * 3), Ld = V(-.35, 1, .45).normalize(), e = .002;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i); p.setY(i, h(x, z));
    const n = V(-(h(x + e, z) - h(x - e, z)) / (2 * e), 1, -(h(x, z + e) - h(x, z - e)) / (2 * e)).normalize();
    const edge = Math.min(1, Math.min(W / 2 - Math.abs(x), D / 2 - Math.abs(z)) / .06), s = (.3 + .7 * Math.max(0, n.dot(Ld))) * (.35 + .65 * edge);
    col.set([.86 * s, .66 * s, .62 * s], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  S.surf = new THREE.Mesh(g, new THREE.MeshBasicMaterial({vertexColors: true, toneMapped: false})); S.surf.position.copy(SC); G.add(S.surf);

  // tissue markers (only drawn, never in the camera's picture)
  S.marks = [];
  for (let i = -3; i <= 3; i++) for (let j = -2; j <= 2; j++) {
    const x = i * .035, z = j * .03, m = mask(x, z); if (m < .2) continue;
    const b = bead(V(), .0045, TEAL), gl = glow(V(), .03, AMBER, 0), ar = mkArrow(AMBER, .001); G.add(b, gl);
    S.marks.push({x, z, m, b, gl, ar});
  }
  // the camera that takes the pictures, and its view
  S.camP = SC.clone().add(V(0, .45, 0));
  S.body = cameraBody(S.camP, SC.clone()); G.add(S.body);
  S.pcam = new THREE.PerspectiveCamera(40, 1.5, .01, 10); S.pcam.position.copy(S.camP); S.pcam.up.set(0, 0, -1); S.pcam.lookAt(SC);
  const hh = .45 * Math.tan(20 * PI / 180), hw = hh * 1.5;
  S.cone = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const r = rod(S.camP, SC.clone().add(V(a * hw, .012, b * hh)), .0008, basic(0xbfe9ff, .5)); G.add(r); return r; });
  // the two panes: before and after, rendered from that camera
  S.rtA = new THREE.WebGLRenderTarget(768, 512); S.rtB = new THREE.WebGLRenderTarget(768, 512);
  S.rtA.texture.colorSpace = S.rtB.texture.colorSpace = THREE.SRGBColorSpace;
  S.P0 = SC.clone().add(V(0, .74, -.12));
  S.panes = [-1, 1].map(s => {
    const grp = new THREE.Group(), m = new THREE.Mesh(new THREE.PlaneGeometry(.3, .2), new THREE.MeshBasicMaterial({map: s < 0 ? S.rtA.texture : S.rtB.texture, transparent: true, toneMapped: false}));
    const fr = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(.304, .204)), new THREE.LineBasicMaterial({color: 0x7d8799, transparent: true}));
    const lb = label(s < 0 ? 'before' : 'after', .022); lb.position.set(0, -.122, 0);
    grp.add(m, fr, lb); grp.position.copy(S.P0).add(V(s * .175, 0, 0)); G.add(grp); return grp;
  });
  S.approx = label('\u2248', .07, '#ffd166', 1); S.approx.position.copy(S.P0); G.add(S.approx);
  placeMarks(0); snap(S.rtA);
}
function placeMarks(k) {
  S.marks.forEach(M => { const dx = SHIFT * M.m * k, x = M.x + dx; M.now = SC.clone().add(V(x, h(x, M.z) + .004, M.z)); M.was = SC.clone().add(V(M.x, h(M.x, M.z) + .004, M.z)); M.b.position.copy(M.now); M.gl.position.copy(M.now); });
}
function snap(rt) {                                  // the camera's picture: only the surface
  const hidden = []; G.children.forEach(c => { if (c !== S.surf && c.visible) { c.visible = false; hidden.push(c); } });
  O.renderer.setRenderTarget(rt); O.renderer.setClearColor(0x05080d, 1); O.renderer.clear(); O.renderer.render(O.scene, S.pcam); O.renderer.setRenderTarget(null);
  hidden.forEach(c => { c.visible = true; });
}

function camAt(t) {
  const pa = S.P0.clone().add(V(0, -.02, .62)), wideP = SC.clone().add(V(.04, .5, 1.48)), wideL = SC.clone().add(V(0, .38, 0));
  const keys = [[0, S.P0.clone().add(V(0, -.02, .78)), S.P0.clone()], [4.5, S.P0.clone().add(V(0, -.02, .72)), S.P0.clone()],
    [6.3, SC.clone().add(V(.05, .5, 1.45)), SC.clone().add(V(0, .3, 0))], [7.5, SC.clone().add(V(.25, .32, .62)), SC.clone().add(V(0, .05, 0))],
    [8.9, SC.clone().add(V(.25, .32, .62)), SC.clone().add(V(0, .05, 0))], [9.7, wideP, wideL],
    [14.3, wideP.clone().add(V(0, 0, -.06)), wideL]];
  let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const [ta, a, la] = keys[i], [tb, b, lb] = keys[i + 1], k = io(Math.min(1, Math.max(0, (t - ta) / (tb - ta))));
  O.camera.position.copy(a.clone().lerp(b, k)); O.camera.lookAt(la.clone().lerp(lb, k));
}

function update(t) {
  O.update(26.45); hideWorld(); O.veil.material.opacity = 0;
  camAt(t);
  // the slide: "tissue can move" (7.67-8.70)
  const k = io(prog(t, 7.75, 8.9)); placeMarks(k);
  const mA = prog(t, 6.9, 7.4);
  S.marks.forEach(M => {
    alpha(M.b, mA); M.b.scale.setScalar(1 + .3 * win(t, 7.7, 7.9, 8.6, 8.9));
    setArrow(M.ar, M.was, M.now.clone().sub(M.was), prog(t, 7.9, 8.3) * (1 - .3 * prog(t, 12, 13)));
    M.gl.material.opacity = .55 * M.m * prog(t, 11.6, 12.4) * (.75 + .25 * Math.sin(t * 6));
  });
  // the view: "from one direction" (6.30-7.17)
  const cv = prog(t, 6.2, 6.8);
  S.cone.forEach(r => { r.visible = cv > 0; r.material.opacity = .5 * cv; }); alpha(S.body, prog(t, 4.8, 5.6));
  // the panes: in on "two pictures side by side" (2.55, 3.4); live again on "barely changes" (9.49-10.46)
  S.panes.forEach((p, i) => { const a = i ? prog(t, 2.5, 2.95) : 1; alpha(p, a); p.scale.setScalar(.85 + .15 * outc(a)); p.lookAt(O.camera.position); });
  S.approx.material.opacity = win(t, 9.45, 9.75, 13.6, 14.3); S.approx.scale.set(.07 * (1 + .3 * win(t, 9.45, 9.6, 9.8, 10.2)), .07 * (1 + .3 * win(t, 9.45, 9.6, 9.8, 10.2)), 1);
  S.panes[1].children[1].material.color.set(t > 9.45 && t < 10.6 ? 0xffd166 : 0x7d8799);
  snap(S.rtB);
}
window.DURATION = 14.3;
window.frame = t => { update(t); O.render(); return O.renderer.domElement.toDataURL('image/png'); };
window.show = t => { if (S.panes) update(t); O.render(); };
kitReady.then(() => { build(); window.ready = true; }).catch(e => { window.__error = String(e); });
