// Part 7 (light and steps), the 3D opening, 20.3 s, timed to lines/part07.json.
// A ray hits the real RESECT Case 1 T1 surface (Xiao et al. 2017, CC BY 4.0); the six neighbouring values give the
// central-difference gradient, whose reverse is the surface normal (Levoy 1988); then Lambert's cosine law lights
// a strip of real hits. Sample offsets are drawn wider than the app's so they can be seen (illustration).
import * as THREE from 'three';
import * as O from './opening.js';
import {G, TEAL, AMBER, WHITE, GREY, YEL, basic, rod, bead, glow, num3D, block, C0, BOX, val, intensity, sliceY, SL, TILE,
  kitReady, hideWorld, cameraBody} from './kit.js';
const {V, prog, win, sm, io, outc, alpha} = O;
const PI = Math.PI, lerp = (a, b, k) => a + (b - a) * k;
const THR = 70, EX = .04, EY = BOX.y / 23;
let S = {};

function num3W(txt, p, hgt, color = '#e6edf3', w = 2) {    // wide enough for three digits
  const c = document.createElement('canvas'); c.width = 64 * w; c.height = 64; const x = c.getContext('2d');
  x.font = '600 44px "Segoe UI","DejaVu Sans",Arial'; x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 32 * w, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({map: t, transparent: true, depthWrite: false, toneMapped: false})); sp.position.copy(p); sp.scale.set(hgt * w, hgt, 1); return sp;
}
function mkArrow(color, r = .0012, o = .95) {
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 8), basic(color, o)), head = new THREE.Mesh(new THREE.ConeGeometry(r * 3, r * 9, 12), basic(color, o));
  G.add(shaft, head); return {shaft, head, r};
}
function setArrow(A, p, v, a = 1) {
  const L = v.length(), hl = A.r * 9, show = L > hl * 1.2 && a > .01; A.shaft.visible = A.head.visible = show; if (!show) return;
  const u = v.clone().normalize(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), u);
  A.shaft.quaternion.copy(q); A.shaft.scale.set(1, L - hl, 1); A.shaft.position.copy(p).addScaledVector(u, (L - hl) / 2);
  A.head.quaternion.copy(q); A.head.position.copy(p).addScaledVector(u, L - hl / 2);
  A.shaft.material.opacity = A.head.material.opacity = .95 * a;
}
function grow(m, a, b, k) { m.visible = k > 0; m.scale.set(1, Math.max(.001, k), 1); m.position.copy(a).lerp(b, .5 * Math.max(.001, k)); }
function grad(p) {                                         // central differences of the real values
  return V((val(p.clone().add(V(EX, 0, 0))) - val(p.clone().add(V(-EX, 0, 0)))) / (2 * EX),
    (val(p.clone().add(V(0, EY, 0))) - val(p.clone().add(V(0, -EY, 0)))) / (2 * EY),
    (val(p.clone().add(V(0, 0, EX))) - val(p.clone().add(V(0, 0, -EX)))) / (2 * EX));
}
function hitAlong(a, d, step = .004) {
  for (let k = 0; k < 400; k++) { const p = a.clone().addScaledVector(d, k * step);
    if (Math.abs(p.x - C0.x) < BOX.x / 2 && Math.abs(p.z - C0.z) < BOX.z / 2 && val(p) > THR) return p; }
  return null;
}

function build() {
  S.vol = block({opacity: .03}); G.add(S.vol);
  S.one = block({only: SL, opacity: .3}); G.add(S.one);
  const y = sliceY(SL);
  S.cam = V(3.05, y, -.05);
  S.camBody = cameraBody(S.cam, V(0, y, -.05)); G.add(S.camBody);
  const dir = V(-1, 0, 0), enter = V(C0.x + BOX.x / 2, y, -.05);
  S.hit = hitAlong(enter, dir); S.dir = dir;
  S.ray = rod(S.cam, S.hit, .0018, basic(WHITE, .85)); G.add(S.ray);
  S.hitB = bead(S.hit, .006, TEAL); S.hitG = glow(S.hit, .07, TEAL, .6); G.add(S.hitB, S.hitG);

  // the real surface outline on that slice
  const n = TILE, c = document.createElement('canvas'); c.width = c.height = n * 2; const x = c.getContext('2d'); x.fillStyle = '#ffb23e';
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const a = intensity(SL, i / n, j / n) > THR, r = intensity(SL, (i + 1) / n, j / n) > THR, u = intensity(SL, i / n, (j + 1) / n) > THR;
    if (a !== r || a !== u) x.fillRect(i * 2, (n - 1 - j) * 2, 2.4, 2.4);
  }
  const ot = new THREE.CanvasTexture(c); ot.colorSpace = THREE.SRGBColorSpace;
  S.outline = new THREE.Mesh(new THREE.PlaneGeometry(BOX.x, BOX.z), new THREE.MeshBasicMaterial({map: ot, transparent: true, depthWrite: false, toneMapped: false, opacity: .8}));
  S.outline.rotation.x = -PI / 2; S.outline.position.set(C0.x, y + .002, C0.z); G.add(S.outline);

  // "which way?": a grey arrow that cannot decide
  S.qa = mkArrow(0x9aa4b2, .0011);
  S.valLbl = num3W(String(val(S.hit)), S.hit.clone().add(V(0, .03, 0)), .03, '#9ff3ea'); S.valLbl.renderOrder = 14; S.valLbl.material.depthTest = false; S.valLbl.material.userData.alwaysClear = true; G.add(S.valLbl);

  // the six neighbours, in pairs along x, z, then up/down a slice
  const offs = [[V(EX, 0, 0), V(-EX, 0, 0)], [V(0, 0, EX), V(0, 0, -EX)], [V(0, EY, 0), V(0, -EY, 0)]];
  S.nb = offs.map(pr => pr.map(o => {
    const p = S.hit.clone().add(o), v = val(p), b = v / 255, col = new THREE.Color(.25 + .75 * b, .25 + .75 * b, .28 + .72 * b);
    const m = bead(p, .0035 + .004 * b, col); const lk = rod(S.hit, p, .0006, basic(0x8f99a6, .7));
    const lb = num3W(String(v), S.hit.clone().addScaledVector(o, 1.55).add(V(0, .006, 0)), .02, '#e6edf3'); lb.material.depthTest = false; lb.renderOrder = 14; lb.material.userData.alwaysClear = true;
    G.add(m, lk, lb); return {m, lk, lb};
  }));
  S.g = grad(S.hit); S.nrm = S.g.clone().multiplyScalar(-1).normalize();
  S.na = mkArrow(YEL, .0016);
  S.disc = new THREE.Mesh(new THREE.CircleGeometry(.045, 40), new THREE.MeshBasicMaterial({color: TEAL, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false}));
  S.disc.position.copy(S.hit); S.disc.quaternion.setFromUnitVectors(V(0, 0, 1), S.nrm); G.add(S.disc);

  // the light, and a strip of real hits around the first, each lit by max(0, n . l)
  S.L = S.hit.clone().add(V(.2, .26, -.12));
  S.lamp = glow(S.L, .14, 0xfff2c8, 0); S.lampB = bead(S.L, .011, 0xfff2c8); G.add(S.lamp, S.lampB);
  S.strip = [];
  for (let k = -9; k <= 9; k++) {
    const e2 = enter.clone().add(V(0, 0, k * .02)), p = hitAlong(e2, dir); if (!p) continue;
    const nn = grad(p).multiplyScalar(-1).normalize(), l = S.L.clone().sub(p).normalize(), sh = Math.max(0, nn.dot(l));
    const m = bead(p, .0065, 0x3a4048); const lr = rod(S.L, p, .0007, basic(0xfff2c8, .5)); const ar = mkArrow(TEAL, .0009, .8);
    G.add(m, lr); S.strip.push({p, nn, sh, m, lr, ar, k: S.strip.length});
  }
}

function camAt(t) {
  const h = S.hit, keys = [[0, V(.62, .34, .55)], [6.6, V(.42, .26, .42)], [8.0, V(.17, .11, .15)], [11.2, V(.16, .1, .14)], [12.4, V(.2, .13, .2)],
    [15.4, V(.24, .15, .22)], [17.6, V(.34, .3, .36)], [20.3, V(.37, .32, .39)]];
  let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const [ta, a] = keys[i], [tb, b] = keys[i + 1], k = io(Math.min(1, Math.max(0, (t - ta) / (tb - ta))));
  const look = h.clone().add(V(0, 0, 0).lerp(V(.06, .08, -.03), prog(t, 15.4, 17.6)));
  O.camera.position.copy(h).add(a.clone().lerp(b, k)); O.camera.lookAt(look);
}

function update(t) {
  O.update(26.45); hideWorld(); O.veil.material.opacity = 0;
  camAt(t);
  // ray and hit
  const rk = prog(t, .2, 1.6);
  grow(S.ray, S.cam, S.hit, rk);
  alpha(S.hitB, prog(t, 1.4, 1.8)); S.hitG.material.opacity = .6 * prog(t, 1.4, 1.8) * (1 - .6 * prog(t, 7.4, 8.2));
  // "which way it faces" (2.8-3.2): the grey arrow swings; "doesn't store that" (~5-6): only one number at the hit
  const qa = win(t, 2.6, 3.0, 6.6, 7.2), sw = (t - 2.6) * 2.4;
  setArrow(S.qa, S.hit, V(Math.cos(sw), .6 * Math.sin(sw * 1.3), Math.sin(sw)).normalize().multiplyScalar(.075), qa);
  alpha(S.valLbl, win(t, 4.8, 5.2, 7.2, 7.8));
  // the neighbours: x pair on "brightness" (8.26), z pair on "just" (8.75), slice pair on "hit" (9.27)
  [8.26, 8.75, 9.27].forEach((t0, i) => S.nb[i].forEach(o => {
    const k = prog(t, t0 - .12, t0 + .18) * (1 - .55 * prog(t, 15.0, 16.0)), pp = 1 + .5 * win(t, t0 - .1, t0 + .05, t0 + .2, t0 + .45);
    alpha(o.m, k); o.m.scale.setScalar(pp); alpha(o.lk, k); alpha(o.lb, k * (1 - prog(t, 14.6, 15.4)));
  }));
  // the gradient: the arrow grows on "drops fastest" (12.5), locks with a flash on "straight" (13.9), the surface patch on "surface" (14.6)
  const gk = outc(prog(t, 12.4, 13.6)), nk = 1 - .45 * prog(t, 17.0, 18.0);
  setArrow(S.na, S.hit, S.nrm.clone().multiplyScalar(.11 * gk), prog(t, 12.4, 12.6) * nk);
  S.hitG.scale.setScalar(.07 * (1 + 1.4 * win(t, 13.85, 13.95, 14.1, 14.6)));
  if (t > 13.85) S.hitG.material.opacity = Math.max(S.hitG.material.opacity, .8 * win(t, 13.85, 13.95, 14.1, 14.6));
  S.disc.material.opacity = .28 * prog(t, 14.5, 15.0) * (1 - prog(t, 16.5, 17.5));
  // the light rake (from 15.6): a lamp, rays to a strip of real hits, each bead lit by n . l
  const lk = prog(t, 15.5, 16.1);
  S.lamp.material.opacity = .9 * lk; alpha(S.lampB, lk);
  S.strip.forEach(s => {
    const t0 = 15.9 + s.k * .09, r = prog(t, t0, t0 + .35), lit = prog(t, t0 + .25, t0 + .6);
    grow(s.lr, S.L, s.p, r); s.lr.material.opacity = .45 * (1 - .6 * prog(t, t0 + .6, t0 + 1.4));
    alpha(s.m, prog(t, 15.4, 15.9)); const b = .12 + .88 * s.sh * lit, c = new THREE.Color(.22, .25, .29).lerp(new THREE.Color(1, .93, .78), b);
    s.m.material.color.copy(c); s.m.scale.setScalar(1 + .4 * lit * s.sh);
    setArrow(s.ar, s.p, s.nn.clone().multiplyScalar(.045), prog(t, t0 + .1, t0 + .4) * .8);
  });
}
window.DURATION = 20.3;
window.frame = t => { update(t); O.render(); return O.renderer.domElement.toDataURL('image/png'); };
window.show = t => { if (S.strip) update(t); O.render(); };
kitReady.then(() => { build(); window.ready = true; }).catch(e => { window.__error = String(e); });
