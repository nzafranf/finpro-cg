// Part 10 (results), the 3D opening, 55 s, timed to lines/part10.json.
// Speed: mean samples per pixel 110.5 -> 6.0 at the 0.75 mm step, frame time 54.7 -> 22.6 ms (one laptop, one view),
// 1,024 test views with 0 changed pixels (report Table 3, section 5.3). Accuracy: held-out (leave-one-out) mean error
// in mm (report Table 2): before resection no warp 1.820, one shift 1.571, our warp 1.421 (15 points); after
// resection 3.559, 2.865, 3.600 (12 points). Sphere radius = mean error, to scale. Lanes and thumbnails are drawn
// (illustration); the numbers are measured.
import * as THREE from 'three';
import * as O from './opening.js';
import {G, TEAL, AMBER, WHITE, GREY, YEL, basic, rod, bead, glow, C0, kitReady, hideWorld, appTex} from './kit.js';
const {V, prog, win, sm, io, outc, alpha} = O;
const PI = Math.PI, lerp = (a, b, k) => a + (b - a) * k;
const T = {simpler: 2.73, speed: 6.36, original: 7.32, skipping: 9.85, half: 11.34, identical: 16.52,
  warp: 20.84, hide: 21.63, predict: 22.9, others: 23.64, before: 25.7, p14: 28.06, nothing: 31.7, better: 33.25, sliding: 33.69,
  after: 38.6, p36: 42.92, slide2: 46.56, p29: 47.79, smooth: 51.43, twelve: 52.24, end: 55};
const ERR = {before: [1.820, 1.571, 1.421], after: [3.559, 2.865, 3.600]}, NAMES = ['no warp', 'one shift', 'our warp'];
const A0 = V(-1.6, 1.3, 0), B0 = V(1.2, 1.3, 0), MMS = .028;     // stage centres; world units per mm for the spheres
let S = {};

function label(txt, hgt, color = '#e6edf3', w = 6) {
  const c = document.createElement('canvas'); c.width = 64 * w; c.height = 64; const x = c.getContext('2d');
  x.font = '600 40px "Segoe UI","DejaVu Sans",Arial'; x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 32 * w, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({map: t, transparent: true, depthTest: false, depthWrite: false, toneMapped: false}));
  s.scale.set(hgt * w, hgt, 1); s.renderOrder = 14; s.material.userData.alwaysClear = true; G.add(s); return s;
}
function setText(s, txt, color = '#e6edf3') {
  const c = s.material.map.image, x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height);
  x.font = '600 40px "Segoe UI","DejaVu Sans",Arial'; x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, c.width / 2, 34); s.material.map.needsUpdate = true;
}

function build() {
  O.update(26.45); hideWorld();
  // ---- speed: two lanes, each a ray from a camera to the same hit
  const L = 1.5, y1 = A0.y + .16, y2 = A0.y - .1, x0 = A0.x - L / 2, x1 = A0.x + L / 2;
  S.lane1 = {a: V(x0, y1, 0), b: V(x1, y1, 0)}; S.lane2 = {a: V(x0, y2, 0), b: V(x1, y2, 0)};
  S.r1 = rod(S.lane1.a, S.lane1.b, .0022, basic(WHITE, .7)); S.r2 = rod(S.lane2.a, S.lane2.b, .0022, basic(WHITE, .7)); G.add(S.r1, S.r2);
  const g = new THREE.SphereGeometry(1, 12, 8);
  S.b1 = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({color: 0x9aa4b2, toneMapped: false}), 110); G.add(S.b1);
  S.hit1 = bead(S.lane1.b, .014, TEAL); S.hit2 = bead(S.lane2.b, .014, TEAL); G.add(S.hit1, S.hit2);
  S.hg = [glow(S.lane1.b, .12, TEAL, 0), glow(S.lane2.b, .12, TEAL, 0)]; G.add(...S.hg);
  // 6 samples: long hops over empty space, then normal steps near the surface
  const ks = [0, .42, .7, .86, .95, 1]; S.ks = ks;
  S.b2 = ks.map(k => { const m = bead(S.lane2.a.clone().lerp(S.lane2.b, k), .0085, k === 1 ? TEAL : 0x9ff3ea); G.add(m); return m; });
  S.arcs = ks.slice(0, -1).map((k, i) => { const a = S.lane2.a.clone().lerp(S.lane2.b, k), b = S.lane2.a.clone().lerp(S.lane2.b, ks[i + 1]);
    const cv = new THREE.QuadraticBezierCurve3(a, a.clone().lerp(b, .5).add(V(0, .06 + .25 * a.distanceTo(b) * .3, 0)), b);
    const m = new THREE.Mesh(new THREE.TubeGeometry(cv, 30, .0025, 6), basic(0x9ff3ea, .9)); G.add(m); return m; });
  S.l1 = label('original renderer', .05, '#c9d3de', 8); S.l1.position.set(x0 + .36, y1 + .07, 0);
  S.l2 = label('with skipping', .05, '#9ff3ea', 8); S.l2.position.set(x0 + .3, y2 + .07, 0);
  S.c1 = label('', .06, '#e6edf3', 8); S.c1.position.set(x1 - .3, y1 + .075, 0);
  S.c2 = label('6.0 samples / pixel', .06, '#9ff3ea', 8); S.c2.position.set(x1 - .3, y2 + .085, 0);
  // frame time bars, to scale: 54.7 and 22.6 ms
  const msW = 1.2 / 54.7, yb = A0.y - .34;
  S.bars = [[54.7, '#c9d3de', 0x9aa4b2], [22.6, '#9ff3ea', TEAL]].map(([ms, css, col], i) => {
    const yy = yb - i * .11, m = new THREE.Mesh(new THREE.BoxGeometry(1, .055, .04), basic(col, .85)); m.userData = {x: x0, w: ms * msW, y: yy}; G.add(m);
    const lb = label(`${ms} ms`, .05, css, 4); lb.userData = {y: yy}; return {m, lb, ms};
  });
  S.msTitle = label('frame time', .04, '#8f99a6', 6); S.msTitle.position.set(x0 + .15, yb + .08, 0);
  // the wall of 1,024 test views
  const th = appTex.clone(), ar = appTex.image.height / appTex.image.width; th.needsUpdate = true; th.repeat.set(ar, 1); th.offset.set((1 - ar) / 2, 0);   // a square crop of a viewer capture stands in for each test view
  S.wall = new THREE.InstancedMesh(new THREE.PlaneGeometry(.088, .088), new THREE.MeshBasicMaterial({map: th, transparent: true, toneMapped: false, opacity: 0, depthWrite: false}), 1024);
  S.wallPos = []; for (let i = 0; i < 32; i++) for (let j = 0; j < 32; j++) S.wallPos.push(V(A0.x + (i - 15.5) * .092, A0.y + .25 + (j - 15.5) * .092, -.9));
  G.add(S.wall);
  S.wallL = label('1,024 test views \u00b7 0 pixels changed', .1, '#9ff3ea', 16); S.wallL.position.set(A0.x, A0.y + 1.85, -.6);

  // ---- accuracy: hide one point, predict it from the others; three ways, error spheres to scale
  S.cols = [-1, 0, 1].map(i => B0.clone().add(V(i * .5, 0, 0)));
  S.truth = S.cols.map(p => { const m = bead(p, .012, TEAL); G.add(m); return m; });
  S.sph = S.cols.map((p, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.MeshPhysicalMaterial({color: i === 2 ? AMBER : i === 1 ? 0xe6edf3 : 0x8f99a6, transparent: true, opacity: .28, roughness: .35, depthWrite: false}));
    m.position.copy(p); G.add(m);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, .012, 8, 64), basic(i === 2 ? AMBER : i === 1 ? WHITE : 0x8f99a6, .9)); ring.position.copy(p); G.add(ring); return {m, ring}; });
  S.names = S.cols.map((p, i) => { const s = label(NAMES[i], .045, i === 2 ? '#ffb23e' : '#c9d3de', 5); s.position.copy(p).add(V(0, -.2, 0)); return s; });
  S.vals = S.cols.map((p, i) => { const s = label('', .055, '#e6edf3', 5); s.position.copy(p).add(V(0, .2, 0)); return s; });
  S.stage = label('', .05, '#8f99a6', 10); S.stage.position.copy(B0).add(V(0, .36, 0));
  S.best = glow(V(), .45, YEL, 0); G.add(S.best);
  // the hidden point and its neighbours (drawn): the point goes dashed, the others send predictions
  S.hid = B0.clone().add(V(0, .02, .6));
  S.others = []; for (let k = 0; k < 11; k++) { const a = k / 11 * 2 * PI, p = S.hid.clone().add(V(.2 * Math.cos(a), .08 * Math.sin(3 * a), .2 * Math.sin(a))); const m = bead(p, .008, TEAL); G.add(m);
    const l = rod(p, S.hid, .0012, basic(0x9ff3ea, .6)); G.add(l); S.others.push({m, l}); }
  S.hidB = bead(S.hid, .012, TEAL); S.hidR = new THREE.Mesh(new THREE.TorusGeometry(.025, .002, 8, 40), basic(WHITE, .9)); S.hidR.position.copy(S.hid); G.add(S.hidB, S.hidR);
  S.q = label('?', .07, '#ffd166', 1); S.q.position.copy(S.hid).add(V(0, .07, 0));
}

function camAt(t) {
  const keys = [[0, A0.clone().add(V(-.1, .35, 2.4)), A0.clone().add(V(0, .05, 0))], [T.half - .3, A0.clone().add(V(.15, .2, 2.0)), A0.clone().add(V(.1, -.05, 0))],
    [T.identical - .6, A0.clone().add(V(.1, .1, 2.0)), A0.clone().add(V(.1, -.1, 0))], [T.identical + 2.2, A0.clone().add(V(0, .5, 4.6)), A0.clone().add(V(0, .45, -.6))],
    [T.warp + .6, B0.clone().add(V(.3, .35, 1.6)), S.hid.clone()], [T.others + .8, B0.clone().add(V(.35, .3, 1.45)), S.hid.clone()],
    [T.before + .8, B0.clone().add(V(0, .25, 1.75)), B0.clone()], [T.after, B0.clone().add(V(-.15, .3, 1.7)), B0.clone()],
    [T.end, B0.clone().add(V(.15, .3, 1.6)), B0.clone()]];
  let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const [ta, a, la] = keys[i], [tb, b, lb] = keys[i + 1], k = io(Math.min(1, Math.max(0, (t - ta) / (tb - ta))));
  O.camera.position.copy(a.clone().lerp(b, k)); O.camera.lookAt(la.clone().lerp(lb, k));
}

const M4 = new THREE.Matrix4();
let lastC1 = '';
function update(t) {
  O.update(26.45); hideWorld(); O.veil.material.opacity = 0;
  camAt(t);
  const A = 1 - prog(t, T.identical + 2.6, T.warp), lanesA = A * (1 - prog(t, T.identical - .4, T.identical + .4));          // the speed stage, fading as we move to accuracy
  // lanes appear on "simpler"; samples run on "speed"/"original"; hops on "skipping"
  const la = prog(t, T.simpler - .2, T.simpler + .4) * lanesA;
  [S.r1, S.r2, S.hit1, S.hit2].forEach(m => alpha(m, la));
  alpha(S.l1, prog(t, T.original - .2, T.original + .3) * lanesA); alpha(S.l2, prog(t, T.skipping - .2, T.skipping + .3) * lanesA);
  const n1 = Math.floor(110 * prog(t, T.speed, T.skipping - .3));
  for (let k = 0; k < 110; k++) { const s = k < n1 ? .0065 * (lanesA > .02 ? 1 : 0) : 0; M4.makeScale(s, s, s).setPosition(S.lane1.a.clone().lerp(S.lane1.b, k / 110)); S.b1.setMatrixAt(k, M4); }
  S.b1.instanceMatrix.needsUpdate = true;
  const c1 = n1 >= 110 ? '110.5 samples / pixel' : n1 > 0 ? `${n1}` : ''; if (c1 !== lastC1) { setText(S.c1, c1, '#c9d3de'); lastC1 = c1; }
  alpha(S.c1, (n1 > 0 ? 1 : 0) * lanesA);
  S.arcs.forEach((m, i) => { const k = prog(t, T.skipping + i * .14, T.skipping + (i + .8) * .14); m.visible = k > 0 && lanesA > .01; m.geometry.setDrawRange(0, Math.floor(k * m.geometry.index.count / 3) * 3); m.material.opacity = .9 * lanesA; });
  S.b2.forEach((m, i) => alpha(m, prog(t, T.skipping + (i - .2) * .14, T.skipping + (i + .3) * .14) * lanesA));
  alpha(S.c2, prog(t, T.skipping + .8, T.skipping + 1.2) * lanesA);
  S.hg[0].material.opacity = .7 * win(t, T.skipping - .4, T.skipping - .2, T.skipping, T.skipping + .6) * A;
  S.hg[1].material.opacity = .7 * win(t, T.skipping + .7, T.skipping + .9, T.skipping + 1.1, T.skipping + 1.7) * A;
  // frame-time bars grow on "less than half"
  S.bars.forEach((b, i) => { const k = outc(prog(t, T.half - .3 + i * .35, T.half + .5 + i * .35)), w = Math.max(.001, b.m.userData.w * k);
    b.m.scale.set(w, 1, 1); b.m.position.set(b.m.userData.x + w / 2, b.m.userData.y, 0); b.m.visible = k > 0 && lanesA > .01; b.m.material.opacity = .85 * lanesA;
    b.lb.position.set(b.m.userData.x + w + .14, b.lb.userData.y, 0); alpha(b.lb, prog(t, T.half + .3 + i * .35, T.half + .6 + i * .35) * lanesA); });
  alpha(S.msTitle, prog(t, T.half - .3, T.half + .2) * lanesA);
  // the wall of identical views on "identical"
  const wk = prog(t, T.identical - .5, T.identical + 1.2) * A;
  S.wallPos.forEach((p, n) => { const i = Math.floor(n / 32), j = n % 32, d = Math.hypot(i - 15.5, j - 15.5) / 22, k = Math.min(1, Math.max(0, wk * 1.6 - d)); const s = k;
    M4.makeScale(s, s, s).setPosition(p); S.wall.setMatrixAt(n, M4); });
  S.wall.instanceMatrix.needsUpdate = true; S.wall.material.opacity = .9 * A; S.wall.visible = wk > 0;
  alpha(S.wallL, prog(t, T.identical + .3, T.identical + .8) * A);

  // ---- accuracy
  const H = prog(t, T.warp - .6, T.warp + .2) * (1 - prog(t, T.before - .8, T.before));
  S.others.forEach((o, i) => { alpha(o.m, H); const k = prog(t, T.predict + i * .05, T.predict + .4 + i * .05); o.l.visible = k > 0 && H > .01; o.l.material.opacity = .6 * H;
    o.l.scale.set(1, Math.max(.001, k), 1); o.l.position.copy(o.m.position).lerp(S.hid, .5 * Math.max(.001, k)); });
  const hid = prog(t, T.hide - .1, T.hide + .4);
  alpha(S.hidB, H * (1 - .85 * hid)); alpha(S.hidR, H * hid); alpha(S.q, H * hid * (1 - prog(t, T.others, T.others + .5)));
  // three error spheres: before resection on "before", radii morph to after on "after"
  const E = prog(t, T.before - .5, T.before + .2), m = io(prog(t, T.after, T.after + 1.2));
  const show = [Math.max(prog(t, T.nothing - .2, T.nothing + .3), prog(t, T.after, T.after + .3)), Math.max(prog(t, T.sliding - .2, T.sliding + .3), prog(t, T.after, T.after + .3)), prog(t, T.p14 - .3, T.p14 + .2)];
  S.cols.forEach((p, i) => {
    const r = lerp(ERR.before[i], ERR.after[i], m) * MMS, k = show[i] * E;
    S.sph[i].m.scale.setScalar(Math.max(.001, r * outc(k))); alpha(S.sph[i].m, k);
    S.sph[i].ring.scale.setScalar(Math.max(.001, r * outc(k))); S.sph[i].ring.lookAt(O.camera.position); alpha(S.sph[i].ring, k);
    alpha(S.truth[i], E); alpha(S.names[i], E);
    const v = lerp(ERR.before[i], ERR.after[i], m); setVal(i, `${v.toFixed(2)} mm`);
    alpha(S.vals[i], k);
    S.vals[i].position.copy(p).add(V(0, Math.max(.2, r + .08), 0)); S.names[i].position.copy(p).add(V(0, -Math.max(.2, r + .08), 0));
  });
  setStage(m < .5 ? 'before resection \u00b7 15 points' : 'after resection \u00b7 12 points'); alpha(S.stage, E);
  // the best of the three glows after resection only ("two point nine"); before resection a rigid fit, not shown, is lowest (1.403 mm)
  const g1 = 0, g2 = win(t, T.p29 - .1, T.p29 + .3, T.end - .2, T.end + 1);
  S.best.position.copy(g2 > g1 ? S.cols[1] : S.cols[2]); S.best.material.opacity = .45 * Math.max(g1, g2);
  S.best.scale.setScalar(.25 + 2.2 * (g2 > g1 ? ERR.after[1] : ERR.before[2]) * MMS * 2);
  // "three point six": our warp's ring pulses
  S.sph[2].ring.material.color.set(win(t, T.p36 - .1, T.p36 + .2, T.p36 + .8, T.p36 + 1.4) > .5 ? 0xffd166 : AMBER);
}
const valCache = ['', '', ''], stageCache = [''];
function setVal(i, s) { if (valCache[i] !== s) { valCache[i] = s; setText(S.vals[i], s, i === 2 ? '#ffb23e' : '#e6edf3'); } }
function setStage(s) { if (stageCache[0] !== s) { stageCache[0] = s; setText(S.stage, s, '#8f99a6'); } }
window.DURATION = 55;
window.frame = t => { update(t); O.render(); return O.renderer.domElement.toDataURL('image/png'); };
window.show = t => { if (S.stage) update(t); O.render(); };
kitReady.then(() => { build(); window.ready = true; }).catch(e => { window.__error = String(e); });
