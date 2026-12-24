// Part 6 (skipping empty space, task B), the 3D opening, 67 s, timed to lines/part06.json.
// One slice of the real RESECT Case 1 T1 (Xiao et al. 2017, CC BY 4.0), cut into the app's 4 mm bricks (48 per side).
// Each empty brick stores its Chebyshev distance, in bricks, to the nearest brick that may hold the surface; a ray
// jumps out of the empty box that distance proves, and lands on one of its original 0.75 mm samples (empty-space
// skipping with a distance map, after Levoy 1990 and Sramek & Kaufman 2000). Here in 2D on one slice (illustration);
// the app does the same in 3D. The warp-aware map grows each occupied brick by the warp's reach (here 2 bricks).
import * as THREE from 'three';
import * as O from './opening.js';
import {G, TEAL, AMBER, WHITE, GREY, YEL, basic, rod, bead, glow, block, C0, BOX, val, intensity, sliceY, SL, TILE,
  kitReady, hideWorld, cameraBody} from './kit.js';
const {V, prog, win, sm, io, outc, alpha} = O;
const PI = Math.PI, lerp = (a, b, k) => a + (b - a) * k;
const N = 48, W = BOX.x / N, STEP = BOX.x / 192 * .75, THR = 60, REACH = 2;
// word times on the part clock (from tts words.json)
const T = {ray: 1.4, every: 3.7, empty: 9.98, n110: 13.75, map: 18.22, bricks: 20.6, mm4: 21.42, stores: 24.85, nearest: 25.59,
  three: 31.54, closer: 32.85, jump: 35.25, lands: 39.59, same: 43.89, catch: 50.76, bend: 53.63, show: 56.23, every2: 59.88, all: 62.13, end: 67};
let S = {};

function label(txt, hgt, color = '#e6edf3', w = 4) {
  const c = document.createElement('canvas'); c.width = 64 * w; c.height = 64; const x = c.getContext('2d');
  x.font = '600 40px "Segoe UI","DejaVu Sans",Arial'; x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 32 * w, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({map: t, transparent: true, depthTest: false, depthWrite: false, toneMapped: false}));
  s.scale.set(hgt * w, hgt, 1); s.renderOrder = 14; s.material.userData.alwaysClear = true; return s;
}
const cellAt = p => [Math.floor(((p.x - C0.x) / BOX.x + .5) * N), Math.floor((-(p.z - C0.z) / BOX.z + .5) * N)];
const at = (i, j) => V(C0.x - BOX.x / 2 + (i + .5) * W, sliceY(SL), C0.z + BOX.z / 2 - (j + .5) * W);
function distMap(occ) {                                   // multi-source BFS, 8 neighbours = Chebyshev distance
  const d = occ.map(r => r.map(o => o ? 0 : 99)), q = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (!d[i][j]) q.push([i, j]);
  for (let h = 0; h < q.length; h++) { const [i, j] = q[h];
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= N || v >= N || d[u][v] <= d[i][j] + 1) continue; d[u][v] = d[i][j] + 1; q.push([u, v]); } }
  return d;
}
function mapTex(occ, d, extra) {                           // the brick map drawn over the slice: occupied tinted, empty numbered
  const P = 40, c = document.createElement('canvas'); c.width = c.height = N * P; const x = c.getContext('2d');
  x.font = '600 21px "Segoe UI","DejaVu Sans",Arial'; x.textAlign = 'center'; x.textBaseline = 'middle';
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const X = i * P, Y = (N - 1 - j) * P;
    if (occ[i][j]) { x.fillStyle = extra && extra[i][j] ? 'rgba(255,178,62,.42)' : 'rgba(225,235,245,.30)'; x.fillRect(X + 1, Y + 1, P - 2, P - 2); }
    else { const k = Math.min(1, d[i][j] / 10); x.fillStyle = `rgba(8,14,22,${.35 + .3 * k})`; x.fillRect(X + 1, Y + 1, P - 2, P - 2);
      x.fillStyle = `rgba(205,214,224,${.9 - .45 * k})`; x.fillText(String(d[i][j]), X + P / 2, Y + P / 2 + 1); }
    x.strokeStyle = 'rgba(120,135,150,.45)'; x.lineWidth = 1.2; x.strokeRect(X + .5, Y + .5, P - 1, P - 1);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function jumps(d, a, dir, nmax) {                          // indices of the samples a skipping ray actually takes
  const out = []; let k = 0;
  while (k < nmax) {
    out.push(k); const p = a.clone().addScaledVector(dir, k * STEP), [i, j] = cellAt(p);
    if (i < 0 || j < 0 || i >= N || j >= N) { k++; continue; }
    const r = d[i][j]; if (r <= 0) { k++; continue; }
    // leave the box of cells [i-(r-1), i+(r-1)] x [j-(r-1), j+(r-1)], then round up to the next original sample
    const lo = at(i - (r - 1), j + (r - 1)), hi = at(i + (r - 1), j - (r - 1)), xa = lo.x - W / 2, xb = hi.x + W / 2, za = lo.z - W / 2, zb = hi.z + W / 2;
    const tx = dir.x > 0 ? (xb - p.x) / dir.x : dir.x < 0 ? (xa - p.x) / dir.x : 1e9, tz = dir.z > 0 ? (zb - p.z) / dir.z : dir.z < 0 ? (za - p.z) / dir.z : 1e9;
    k = Math.max(k + 1, k + Math.ceil((Math.min(tx, tz) + 1e-6) / STEP));
  }
  return out.filter(k => k < nmax).concat([nmax]);
}

function build() {
  O.update(26.45); hideWorld();
  S.vol = block({opacity: .025}); G.add(S.vol);
  S.one = block({only: SL, opacity: .38}); G.add(S.one);
  const y = sliceY(SL);
  // occupancy of each 4 mm brick on the slice
  S.occ = []; for (let i = 0; i < N; i++) { S.occ.push([]); for (let j = 0; j < N; j++) {
    let any = false; for (let a = 0; a < 5 && !any; a++) for (let b = 0; b < 5 && !any; b++) any = intensity(SL, (i + a / 4) / N, (j + b / 4) / N) > THR;
    S.occ[i].push(any); } }
  S.d = distMap(S.occ);
  S.occW = S.occ.map((r, i) => r.map((o, j) => { for (let a = -REACH; a <= REACH; a++) for (let b = -REACH; b <= REACH; b++) { const u = i + a, v = j + b; if (u >= 0 && v >= 0 && u < N && v < N && S.occ[u][v]) return true; } return false; }));
  S.dW = distMap(S.occW);
  const grown = S.occW.map((r, i) => r.map((o, j) => o && !S.occ[i][j]));
  const mk = tex => { const m = new THREE.Mesh(new THREE.PlaneGeometry(BOX.x, BOX.z), new THREE.MeshBasicMaterial({map: tex, transparent: true, depthWrite: false, toneMapped: false, opacity: 0}));
    m.rotation.x = -PI / 2; m.position.set(C0.x, y + .002, C0.z); G.add(m); return m; };
  S.map = mk(mapTex(S.occ, S.d)); S.mapW = mk(mapTex(S.occW, S.dW, grown)); S.mapW.position.y += .0005;

  // the ray: from the camera, across an empty corner of the slice, to the brain
  S.cam = V(C0.x + .95, y, C0.z + 1.0);
  const tgt = C0.clone().setY(y).add(V(.1, 0, .1)); S.dir = tgt.clone().sub(S.cam).normalize();
  S.camBody = cameraBody(S.cam, tgt); G.add(S.camBody);
  const tIn = Math.max((C0.x + BOX.x / 2 - S.cam.x) / S.dir.x, (C0.z + BOX.z / 2 - S.cam.z) / S.dir.z);
  S.enter = S.cam.clone().addScaledVector(S.dir, tIn + 1e-4);
  S.n = 0; for (let k = 0; k < 400; k++) { const p = S.enter.clone().addScaledVector(S.dir, k * STEP); if (val(p) > 70) { S.n = k; break; } }
  S.hit = S.enter.clone().addScaledVector(S.dir, S.n * STEP);
  S.ray = rod(S.cam, S.hit, .0016, basic(WHITE, .85)); G.add(S.ray);
  const g = new THREE.SphereGeometry(1, 12, 8);
  S.beads = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({color: 0xffffff, transparent: true, toneMapped: false}), S.n + 1);
  for (let k = 0; k <= S.n; k++) S.beads.setColorAt(k, new THREE.Color(k === S.n ? TEAL : 0x8f99a6));
  G.add(S.beads);
  S.hitG = glow(S.hit, .06, TEAL, 0); G.add(S.hitG);
  S.n110 = label('\u2248 110 checks per pixel', .035, '#e6edf3', 12); S.n110.position.copy(S.enter.clone().lerp(S.hit, .5)).add(V(0, .06, 0)); G.add(S.n110);

  // a brick of distance 3 on the ray's path, with the 5 x 5 empty box it proves
  S.jk = jumps(S.d, S.enter, S.dir, S.n); S.jkW = jumps(S.dW, S.enter, S.dir, S.n);
  let best = null; for (let k = 0; k < S.n; k++) { const [i, j] = cellAt(S.enter.clone().addScaledVector(S.dir, k * STEP)); if (i >= 0 && j >= 0 && i < N && j < N && S.d[i][j] === 3) { best = [i, j, k]; break; } }
  S.three = best || [24, 24, 0];
  const [bi, bj] = S.three, sq = (r, col, o) => { const s = (2 * r + 1) * W, geo = new THREE.EdgesGeometry(new THREE.PlaneGeometry(s, s));
    const m = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({color: col, transparent: true, opacity: o, depthTest: false})); m.rotation.x = -PI / 2; m.position.copy(at(bi, bj)).setY(y + .004); m.renderOrder = 12; G.add(m); return m; };
  S.hot = sq(0, AMBER, 0); S.box = sq(2, TEAL, 0);
  S.boxFill = new THREE.Mesh(new THREE.PlaneGeometry(5 * W, 5 * W), new THREE.MeshBasicMaterial({color: TEAL, transparent: true, opacity: 0, depthWrite: false}));
  S.boxFill.rotation.x = -PI / 2; S.boxFill.position.copy(at(bi, bj)).setY(y + .003); G.add(S.boxFill);
  // "4 mm" bracket over one brick near the ray
  const bp = at(bi + 3, bj); S.mm = new THREE.Group();
  S.mm.add(rod(bp.clone().add(V(-W / 2, .012, 0)), bp.clone().add(V(W / 2, .012, 0)), .0007, basic(WHITE, .9)),
    rod(bp.clone().add(V(-W / 2, .004, 0)), bp.clone().add(V(-W / 2, .016, 0)), .0007, basic(WHITE, .9)), rod(bp.clone().add(V(W / 2, .004, 0)), bp.clone().add(V(W / 2, .016, 0)), .0007, basic(WHITE, .9)));
  const ml = label('4 mm', .016); ml.position.copy(bp).add(V(0, .028, 0)); S.mm.add(ml); G.add(S.mm);
  // hops: arcs between taken samples
  const arcs = ks => ks.slice(0, -1).map((k, i) => { const k2 = ks[i + 1]; if (k2 - k < 2) return null;
    const a = S.enter.clone().addScaledVector(S.dir, k * STEP), b = S.enter.clone().addScaledVector(S.dir, k2 * STEP), hgt = Math.min(.07, .16 * a.distanceTo(b));
    const cv = new THREE.QuadraticBezierCurve3(a, a.clone().lerp(b, .5).add(V(0, hgt, 0)), b);
    const m = new THREE.Mesh(new THREE.TubeGeometry(cv, 24, .0011, 6), basic(0x9ff3ea, .9)); m.userData = {k, k2}; G.add(m); return m; }).filter(Boolean);
  S.arcs = arcs(S.jk); S.arcsW = arcs(S.jkW);
  S.hops = label(`${S.jk.length} samples instead of ${S.n + 1}`, .03, '#9ff3ea', 12); S.hops.position.copy(S.enter.clone().lerp(S.hit, .3)).add(V(0, .1, 0)); G.add(S.hops);
  S.same = label('same hit', .024, '#9ff3ea', 4); S.same.position.copy(S.hit).add(V(-.03, .035, -.03)); G.add(S.same);

  // the warp: a sample in an empty brick near the surface reads from inside the brain
  let wb = null; for (let k = S.n - 1; k > 0; k--) { const [i, j] = cellAt(S.enter.clone().addScaledVector(S.dir, k * STEP)); if (S.d[i][j] === 2) { wb = [i, j, k]; break; } }
  S.wb = wb || [bi, bj, 0];
  const wp = S.enter.clone().addScaledVector(S.dir, S.wb[2] * STEP), into = S.hit.clone().addScaledVector(S.dir, 2.2 * W).setY(y);
  S.wp = wp; S.warpA = new THREE.Group();
  const d0 = into.clone().sub(wp), L = d0.length(), u = d0.clone().normalize(), shaft = rod(wp, wp.clone().addScaledVector(u, L - .008), .0012, basic(AMBER, .95));
  const head = new THREE.Mesh(new THREE.ConeGeometry(.0035, .01, 12), basic(AMBER, .95)); head.position.copy(wp).addScaledVector(u, L - .005); head.quaternion.setFromUnitVectors(V(0, 1, 0), u);
  S.warpA.add(shaft, head, bead(into, .004, AMBER)); G.add(S.warpA);
  const [wi, wj] = S.wb, rs = (2 * REACH + 1) * W;
  S.reach = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(rs, rs)), new THREE.LineDashedMaterial({color: AMBER, dashSize: .006, gapSize: .004, transparent: true, opacity: 0, depthTest: false}));
  S.reach.computeLineDistances(); S.reach.rotation.x = -PI / 2; S.reach.position.copy(at(wi, wj)).setY(y + .005); S.reach.renderOrder = 12; G.add(S.reach);
  S.wcell = new THREE.Mesh(new THREE.PlaneGeometry(W, W), new THREE.MeshBasicMaterial({color: AMBER, transparent: true, opacity: 0, depthWrite: false}));
  S.wcell.rotation.x = -PI / 2; S.wcell.position.copy(at(wi, wj)).setY(y + .0045); G.add(S.wcell);
  S.mid = S.enter.clone().lerp(S.hit, .5);
}

function camAt(t) {
  const y = sliceY(SL), H = S.hit, M = S.mid, B3 = at(S.three[0], S.three[1]), WB = at(S.wb[0], S.wb[1]);
  const keys = [
    [0, C0.clone().add(V(1.55, .95, 1.75)), C0.clone().add(V(.25, -.1, .25))],
    [T.every, M.clone().add(V(-.02, .42, .55)), M.clone()],
    [T.n110 + 2.5, M.clone().add(V(-.05, .5, .62)), M.clone().add(V(0, .02, 0))],
    [T.mm4 + .6, at(S.three[0] + 3, S.three[1]).add(V(-.03, .2, .24)), at(S.three[0] + 3, S.three[1])],
    [T.nearest + 1.5, B3.clone().add(V(-.02, .32, .36)), B3.clone()],
    [T.jump + 2.5, B3.clone().add(V(-.02, .3, .34)), B3.clone()],
    [T.lands + 1.0, M.clone().add(V(-.05, .5, .6)), M.clone()],
    [T.catch, M.clone().add(V(-.05, .5, .6)), M.clone()],
    [T.show + .5, WB.clone().add(V(-.03, .24, .28)), WB.clone().lerp(H, .4)],
    [T.all + .5, WB.clone().add(V(-.04, .3, .36)), WB.clone().lerp(H, .4)],
    [T.end, M.clone().add(V(-.06, .52, .62)), M.clone()]];
  let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const [ta, a, la] = keys[i], [tb, b, lb] = keys[i + 1], k = io(Math.min(1, Math.max(0, (t - ta) / (tb - ta))));
  O.camera.position.copy(a.clone().lerp(b, k)); O.camera.lookAt(la.clone().lerp(lb, k));
}

const tmpM = new THREE.Matrix4();
function setBeads(visibleK, scaleOf) {
  for (let k = 0; k <= S.n; k++) { const s = visibleK(k) ? scaleOf(k) : 0; tmpM.makeScale(s, s, s).setPosition(S.enter.clone().addScaledVector(S.dir, k * STEP)); S.beads.setMatrixAt(k, tmpM); }
  S.beads.instanceMatrix.needsUpdate = true;
}
function update(t) {
  O.update(26.45); hideWorld(); O.veil.material.opacity = 0;
  camAt(t);
  const rk = prog(t, T.ray, T.ray + 1.6), y = sliceY(SL);
  S.ray.visible = rk > 0; S.ray.scale.set(1, Math.max(.001, rk), 1); S.ray.position.copy(S.cam).lerp(S.hit, .5 * Math.max(.001, rk));
  S.ray.material.opacity = .85 * (1 - .65 * prog(t, T.map, T.map + 1));
  // beads every 0.75 mm, appearing along the ray on "every three quarters" ; dimmed on "empty"; skipped ones fade in the jump part
  const nShown = Math.floor((S.n + 1) * prog(t, T.every - .3, T.every + 2.4)), skipping = prog(t, T.lands - 1.2, T.lands - .4) * (1 - prog(t, T.catch - 1, T.catch));
  const taken = new Set(S.jk), takenW = new Set(S.jkW), warpMode = prog(t, T.all, T.all + .8);
  const emptyDim = prog(t, T.empty, T.empty + .6);
  setBeads(k => k < nShown || k === S.n && nShown > S.n, k => {
    const base = k === S.n ? .0055 : .0024 * (1 - .25 * emptyDim);
    const tk = warpMode > .5 ? takenW.has(k) : taken.has(k);
    return base * (skipping > 0 && !tk ? 1 - .75 * skipping : 1) * (skipping > 0 && tk ? 1 + .5 * skipping : 1);
  });
  const cT = new THREE.Color(0x9ff3ea), cG = new THREE.Color(0x8f99a6), cH = new THREE.Color(TEAL);
  for (let k = 0; k <= S.n; k++) { const tk = warpMode > .5 ? takenW.has(k) : taken.has(k); S.beads.setColorAt(k, k === S.n ? cH : tk && skipping > .5 ? cT : cG); }
  S.beads.instanceColor.needsUpdate = true; S.beads.material.opacity = 1;
  S.hitG.material.opacity = .7 * prog(t, T.every + 2.2, T.every + 2.6) * (1 + .6 * win(t, T.same - .1, T.same + .1, T.same + .5, T.same + 1.2)) / 1.6;
  alpha(S.n110, win(t, T.n110 - .2, T.n110 + .3, T.map - .5, T.map + .2));
  // the map: bricks on "bricks", the 4 mm bracket, numbers on "stores one number"
  S.map.material.opacity = prog(t, T.bricks - .3, T.bricks + .6) * (1 - warpMode);
  S.mapW.material.opacity = warpMode;
  alpha(S.mm, win(t, T.mm4 - .2, T.mm4 + .2, T.stores - .2, T.stores + .4));
  // "if that number is three": the brick, then the box of bricks closer than three
  S.hot.material.opacity = win(t, T.three - .1, T.three + .2, T.lands + 3, T.lands + 4);
  S.hot.scale.setScalar(1 + .3 * win(t, T.three - .1, T.three + .1, T.three + .3, T.three + .7));
  const bx = win(t, T.closer - .1, T.closer + .5, T.lands + 3, T.lands + 4);
  S.box.material.opacity = bx; S.boxFill.material.opacity = .12 * bx;
  // the jump: hops arc over empty space on "jump"; replayed on "lands"; with the warp-aware map at the end
  const showArcs = (arcs, t0, dur, a) => arcs.forEach((m, i) => { const k = prog(t, t0 + dur * i / arcs.length, t0 + dur * (i + .7) / arcs.length);
    m.visible = k > 0 && a > .01; m.geometry.setDrawRange(0, Math.floor(k * m.geometry.index.count / 3) * 3); m.material.opacity = .9 * a; });
  showArcs(S.arcs, T.jump - .2, 2.6, 1 - warpMode);
  showArcs(S.arcsW, T.all + .4, 2.6, warpMode);
  alpha(S.hops, win(t, T.lands + .4, T.lands + .9, T.catch - .8, T.catch - .2));
  alpha(S.same, win(t, T.same - .1, T.same + .3, T.catch - .8, T.catch - .2));
  // the warp: a lookup arrow on "bend", the brick turns amber on "show brain", its reach box on "everywhere", then the grown map
  alpha(S.warpA, win(t, T.bend - .1, T.bend + .5, T.all + 1, T.all + 2));
  S.wcell.material.opacity = .5 * win(t, T.show - .1, T.show + .3, T.all + .5, T.all + 1.2);
  S.reach.material.opacity = win(t, T.every2, T.every2 + .5, T.end - 2, T.end - 1);
}
window.DURATION = 67;
window.frame = t => { update(t); O.render(); return O.renderer.domElement.toDataURL('image/png'); };
window.show = t => { if (S.reach) update(t); O.render(); };
kitReady.then(() => { build(); window.ready = true; }).catch(e => { window.__error = String(e); });
