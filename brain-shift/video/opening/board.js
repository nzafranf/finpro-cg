// Storyboard: cheap preview stills for the rest of the film in the opening's style. One still per index:
// window.frame(i) stages beat i and returns a PNG. Built from the opening's scene (opening.js).
// slices.png: 24 axial slices of RESECT Case 1 T1, skull stripped (Xiao et al. 2017, CC BY 4.0).
// app.png: a screenshot of our viewer. Everything else is illustration.
import * as THREE from 'three';
import * as O from './opening.js';
const {scene, camera, hud, V} = O;
const PI = Math.PI;
const G = new THREE.Group(); scene.add(G);
const HG = new THREE.Group(); hud.add(HG);
const TEAL = 0x22d3c5, AMBER = 0xffb23e, ROSE = 0xff5f7e, WHITE = 0xffffff, GREY = 0x5d6776, YEL = 0xffe04a;
const load = u => new Promise((res, rej) => new THREE.TextureLoader().load(u, res, undefined, rej));
const basic = (c, o = 1, x = {}) => new THREE.MeshBasicMaterial({color: c, transparent: o < 1, opacity: o, toneMapped: false, ...x});
function rod(a, b, r, mat) {
  const d = V().subVectors(b, a), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 10), mat);
  m.position.copy(a).addScaledVector(d, .5); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return m;
}
function arrow(a, b, r, mat) {
  const g = new THREE.Group(), d = V().subVectors(b, a), L = d.length(), u = d.clone().normalize(), hl = Math.min(L * .4, r * 8);
  const base = b.clone().addScaledVector(u, -hl); g.add(rod(a, base, r, mat));
  const cone = new THREE.Mesh(new THREE.ConeGeometry(r * 2.8, hl, 14), mat); cone.position.copy(base).addScaledVector(u, hl / 2);
  cone.quaternion.setFromUnitVectors(V(0, 1, 0), u); g.add(cone); return g;
}
const bead = (p, r, c, o = 1) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12), basic(c, o)); m.position.copy(p); return m; };
let glowTex;
{ const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.4)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  glowTex = new THREE.CanvasTexture(c); }
const glow = (p, s, c, o = .8) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({map: glowTex, color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false}));
  sp.position.copy(p); sp.scale.set(s, s, 1); return sp; };
function num3D(txt, p, h, color = '#dfe6ee') {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d');
  x.font = '600 44px "Segoe UI","DejaVu Sans",Arial'; x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 32, 34);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false})); sp.position.copy(p); sp.scale.set(h, h, 1); return sp;
}

// ---- the real volume as a glass block of slices
const BOX = V(1.2, .91, 1.2), C0 = V(0, 1.25, 0), NS = 24, TILE = 160;
let sliceTex, slicePx, appTex, appImg;
function intensity(i, u, v) {     // slice i, texture uv -> 0..255
  i = Math.max(0, Math.min(NS - 1, i)); u = Math.min(.999, Math.max(0, u)); v = Math.min(.999, Math.max(0, v));
  const px = (i % 6) * TILE + Math.floor(u * TILE), py = Math.floor(i / 6) * TILE + Math.floor((1 - v) * TILE);
  return slicePx[(py * TILE * 6 + px) * 4];
}
const toLocal = p => [(p.x - C0.x) / BOX.x + .5, (p.y - C0.y) / BOX.y * (NS - 1) + (NS - 1) / 2, -(p.z - C0.z) / BOX.z + .5];   // [u, slice, v]
const val = p => { const [u, s, v] = toLocal(p); return intensity(Math.round(s), u, v); };
function block(o = {}) {
  const g = new THREE.Group(); g.position.copy(C0);
  for (let i = 0; i < NS; i++) {
    if (o.only !== undefined && i !== o.only) continue;
    const t = sliceTex.clone(); t.needsUpdate = true; t.repeat.set(1 / 6, 1 / 4); t.offset.set((i % 6) / 6, 1 - (Math.floor(i / 6) + 1) / 4);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(BOX.x, BOX.z), new THREE.MeshBasicMaterial({map: t, transparent: true, opacity: o.opacity ?? .085,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, color: o.tint ?? 0xffffff}));
    m.rotation.x = -PI / 2; m.position.y = -BOX.y / 2 + BOX.y * i / (NS - 1); g.add(m);
  }
  g.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(BOX.x, BOX.y, BOX.z)), new THREE.LineBasicMaterial({color: 0x7d8799, transparent: true, opacity: .55})));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(BOX.x, BOX.y, BOX.z), new THREE.MeshPhysicalMaterial({color: 0x9fd8ff, transparent: true, opacity: .05, roughness: .05, depthWrite: false})));
  return g;
}
const sliceY = i => C0.y - BOX.y / 2 + BOX.y * i / (NS - 1);
function march(a, dir, step, maxN, thr = 70) {     // beads along a ray until the first bright sample
  const out = []; for (let k = 0; k < maxN; k++) { const p = a.clone().addScaledVector(dir, k * step); const inside = Math.abs(p.x - C0.x) < BOX.x / 2 && Math.abs(p.z - C0.z) < BOX.z / 2;
    const hit = inside && val(p) > thr; out.push({p, hit}); if (hit) break; }
  return out;
}
function cameraBody(p, look) {
  const g = new THREE.Group(); g.position.copy(p);
  const body = new THREE.Mesh(new THREE.BoxGeometry(.16, .11, .1), new THREE.MeshStandardMaterial({color: 0x2a3039, roughness: .4, metalness: .3}));
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(.035, .04, .07, 24).rotateX(PI / 2), new THREE.MeshStandardMaterial({color: 0x11151b, roughness: .2, metalness: .6})); lens.position.z = .08;
  g.add(body, lens); g.lookAt(look); return g;
}
function pixelGrid(center, normal, size, n, fill) {     // a screen of n x n pixels; fill(i, j) -> colour or null
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'), s = 512 / n;
  x.fillStyle = 'rgba(10,16,24,.55)'; x.fillRect(0, 0, 512, 512);
  if (fill) fill(x, s);
  x.strokeStyle = 'rgba(160,175,190,.5)'; x.lineWidth = 1.5; for (let i = 0; i <= n; i++) { x.beginPath(); x.moveTo(i * s, 0); x.lineTo(i * s, 512); x.stroke(); x.beginPath(); x.moveTo(0, i * s); x.lineTo(512, i * s); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({map: t, transparent: true, side: THREE.DoubleSide, toneMapped: false, depthWrite: false}));
  m.position.copy(center); m.lookAt(center.clone().add(normal)); return m;
}
function hideWorld() { O.mriSet.visible = O.orSet.visible = false; }
function look(p, t) { camera.position.copy(p); camera.lookAt(t); }
function speckle() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), img = x.createImageData(256, 256);
  for (let i = 0; i < 256 * 256; i++) { const yy = Math.floor(i / 256), v = Math.random() ** 2.2 * 255 * (.5 + .5 * Math.sin(yy * .09 + Math.sin(i % 256 * .05) * 2) ** 2);
    img.data[4 * i] = img.data[4 * i + 1] = img.data[4 * i + 2] = v; img.data[4 * i + 3] = 255; }
  x.putImageData(img, 0, 0); return new THREE.CanvasTexture(c);
}
function insideBrain(R, n) { const pts = []; while (pts.length < n) { const p = C0.clone().add(V((R() - .5) * BOX.x * .8, (R() - .5) * BOX.y * .7, (R() - .5) * BOX.z * .8)); if (val(p) > 90) pts.push(p); } return pts; }
function rng(seed) { return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---- bricks over one slice (part 6)
const BS = 14, SL = 12;
function bricks(o = {}) {
  const g = new THREE.Group(), y = sliceY(SL), w = BOX.x / BS, occ = [];
  for (let i = 0; i < BS; i++) { occ.push([]); for (let j = 0; j < BS; j++) {
    let any = false; for (let a = 0; a < 6 && !any; a++) for (let b = 0; b < 6 && !any; b++) any = intensity(SL, (i + a / 5) / BS, (j + b / 5) / BS) > 60;
    occ[i].push(any); } }
  if (o.extra) occ[o.extra[0]][o.extra[1]] = true;
  const dist = (i, j) => { let d = 99; for (let a = 0; a < BS; a++) for (let b = 0; b < BS; b++) if (occ[a][b]) d = Math.min(d, Math.max(Math.abs(a - i), Math.abs(b - j))); return d; };
  const at = (i, j) => V(C0.x - BOX.x / 2 + (i + .5) * w, y + w / 2, C0.z + BOX.z / 2 - (j + .5) * w);
  for (let i = 0; i < BS; i++) for (let j = 0; j < BS; j++) {
    const p = at(i, j), box = new THREE.BoxGeometry(w * .96, w * .96, w * .96);
    if (occ[i][j]) { const m = new THREE.Mesh(box, new THREE.MeshPhysicalMaterial({color: 0xdfe8f0, transparent: true, opacity: .22, roughness: .5, depthWrite: false})); m.position.copy(p); g.add(m); }
    else { const e = new THREE.LineSegments(new THREE.EdgesGeometry(box), new THREE.LineBasicMaterial({color: 0x6d7a8a, transparent: true, opacity: .35})); e.position.copy(p); g.add(e);
      if (o.numbers) g.add(num3D(String(dist(i, j)), p, w * .8, o.hot && o.hot[0] === i && o.hot[1] === j ? '#ffb23e' : '#cdd6e0')); }
  }
  return {g, at, w, occ, dist};
}

// ---- the frames
const FRAMES = [
  ['1 opening + problem (built)', () => { O.update(2.5); }],
  ['1 opening + problem (built)', () => { O.update(30.5); }],
  ['2 data: ultrasound on the open brain', () => {
    O.update(26.6);
    const probe = new THREE.Group(), tip = O.HW.clone().addScaledVector(O.NW, -.004);
    probe.add(new THREE.Mesh(new THREE.CapsuleGeometry(.013, .07, 6, 16), new THREE.MeshPhysicalMaterial({color: 0xe9edf1, roughness: .3, clearcoat: .8})));
    probe.children[0].position.y = .05; probe.position.copy(tip); probe.quaternion.setFromUnitVectors(V(0, 1, 0), O.NW); G.add(probe);
    const fan = new THREE.Mesh(new THREE.CircleGeometry(.085, 48, -PI / 2 - .5, 1.0), new THREE.MeshBasicMaterial({map: speckle(), transparent: true, opacity: .85, side: THREE.DoubleSide, depthTest: false, toneMapped: false}));
    fan.position.copy(tip); fan.quaternion.setFromUnitVectors(V(0, 0, 1), V(0, 0, 1)); fan.lookAt(tip.clone().add(V(0, 0, 1))); fan.renderOrder = 9;
    fan.rotation.z += Math.atan2(O.NW.y, O.NW.x) - PI / 2; G.add(fan);
    look(O.HW.clone().add(V(.08, .1, .32)), O.HW.clone().addScaledVector(O.NW, -.03));
  }],
  ['2 data: matched pairs, amber MRI / teal ultrasound', () => {
    hideWorld(); G.add(block());
    insideBrain(rng(5), 12).forEach((p, i) => { const q = p.clone().add(V(.05 * Math.sin(i * 2.1), .02 * Math.cos(i), .05 * Math.cos(i * 1.3)));
      G.add(bead(p, .016, AMBER), bead(q, .016, TEAL), rod(p, q, .003, basic(0xffffff, .7)), glow(p, .09, AMBER, .5), glow(q, .09, TEAL, .5)); });
    look(V(1.9, 2.1, 2.0), C0);
  }],
  ['3 drawing a volume: one ray, a sample every step', () => {
    hideWorld(); G.add(block());
    const cam = V(2.25, sliceY(SL), -.1), dir = V(-1, 0, .04).normalize();
    G.add(cameraBody(cam, C0.clone().setY(cam.y)));
    G.add(pixelGrid(V(1.75, cam.y, -.08), V(1, 0, 0), .42, 8, (x, s) => { x.fillStyle = 'rgba(255,255,255,.9)'; x.fillRect(4 * s, 3 * s, s, s); }));
    const beads = march(V(.6, cam.y, -.12 + .024), dir, .035, 60);
    G.add(rod(cam, beads[beads.length - 1].p, .004, basic(WHITE, .9)));
    beads.forEach(b => G.add(bead(b.p, b.hit ? .016 : .009, b.hit ? TEAL : GREY), ...(b.hit ? [glow(b.p, .12, TEAL)] : [])));
    look(V(1.6, 2.05, 1.7), V(.55, sliceY(SL), 0));
  }],
  ['3 the last step is halved five times', () => {
    hideWorld(); G.add(block({only: SL, opacity: .55}));
    const dir = V(-1, 0, .04).normalize(), beads = march(V(.6, sliceY(SL), -.096), dir, .035, 60), hit = beads[beads.length - 1].p, prev = beads[beads.length - 2].p;
    G.add(rod(V(1.2, hit.y, prev.z), hit, .003, basic(WHITE, .8)), bead(prev, .01, GREY));
    let a = prev.clone(), b = hit.clone();
    for (let k = 0; k < 5; k++) { const m = a.clone().lerp(b, .5); G.add(bead(m.clone().add(V(0, .012 + k * .012, 0)), .005, k === 4 ? TEAL : 0xbfc7d2));
      G.add(rod(a.clone().add(V(0, .012 + k * .012, 0)), b.clone().add(V(0, .012 + k * .012, 0)), .0015, basic(0x9aa4b2, .8)));
      if (val(m) > 70) b = m; else a = m; }
    G.add(bead(b, .008, TEAL), glow(b, .06, TEAL));
    look(hit.clone().add(V(.12, .12, .16)), hit.clone().add(V(.01, .02, 0)));
  }],
  ['3 one ray per pixel builds the picture', () => {
    hideWorld(); G.add(block());
    const cam = V(2.6, 1.25, 0); G.add(cameraBody(cam, C0));
    const crop = (x, s) => { const n = 512, rows = Math.floor(8 * .62); x.save(); x.beginPath(); x.rect(0, 0, n, rows * s); x.clip();
      x.drawImage(appImg, appImg.width * .07, appImg.height * .12, appImg.width * .4, appImg.width * .4, 0, 0, n, n); x.restore(); };
    G.add(pixelGrid(V(1.95, 1.25, 0), V(1, 0, 0), .7, 8, crop));
    const R = rng(2); for (let k = 0; k < 40; k++) { const t = V(.3 - R() * .6, 1.25 + (R() - .5) * .7, (R() - .5) * .9); G.add(rod(cam, t, .0015, basic(WHITE, .35))); }
    look(V(3.3, 1.9, 1.6), V(1.2, 1.2, 0));
  }],
  ['4 warping: the ray reads the scan somewhere else', () => {
    hideWorld(); G.add(block({opacity: .06}));
    const pa = C0.clone().add(V(-.15, .1, .1)), pt = pa.clone().add(V(.18, 0, .04));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.05, .006, 10, 48), basic(AMBER)); ring.position.copy(pa); ring.lookAt(V(1.6, 2.1, 1.9)); G.add(ring, glow(pa, .16, AMBER, .6));
    G.add(bead(pt, .018, TEAL), glow(pt, .12, TEAL, .6), arrow(pt, pa.clone().add(V(.05, 0, .01)), .005, basic(WHITE)));
    for (let i = -3; i <= 3; i++) for (let j = -2; j <= 2; j++) for (let k = -3; k <= 3; k++) {
      const p = C0.clone().add(V(i * .16, j * .16, k * .16)), d = p.distanceTo(pt), e = Math.exp(-d * d / .09);
      if (e < .04) continue; const q = p.clone().add(V(-.12 * e, 0, -.03 * e)); G.add(arrow(p, q, .0028, basic(0xbfe9ff, .3 + .6 * e)));
    }
    look(V(1.6, 2.1, 1.9), C0.clone().add(V(-.05, 0, 0)));
  }],
  ['5 A: leave one landmark out, refit, see what changes', () => {
    hideWorld(); G.add(block({opacity: .06}));
    insideBrain(rng(9), 12).forEach((p, i) => { const up = i === 4 ? .32 : 0, q = p.clone().add(V(0, .12 + up, 0));
      G.add(rod(p.clone().add(V(0, up, 0)), q, .003, basic(0xdfe6ee, i === 4 ? .5 : .9)), bead(q, .018, i === 4 ? 0x9aa4b2 : TEAL));
      if (i === 4) G.add(glow(p, .5, YEL, .55), glow(p.clone().add(V(.08, -.02, .05)), .3, YEL, .4)); });
    look(V(1.9, 2.2, 2.0), C0);
  }],
  ['6 B: bricks know how far the nearest surface is', () => {
    hideWorld(); G.add(block({only: SL, opacity: .55}));
    const B = bricks({numbers: true, hot: [1, 7]}); G.add(B.g);
    const hot = B.at(1, 7), d = B.dist(1, 7), cube = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(B.w * (2 * d - 1), B.w * 1.05, B.w * (2 * d - 1))), new THREE.LineBasicMaterial({color: AMBER}));
    cube.position.copy(hot); G.add(cube);
    look(V(.3, 2.35, 1.35), V(-.25, sliceY(SL), 0));
  }],
  ['6 B: the ray jumps, and lands on its own samples', () => {
    hideWorld(); G.add(block({only: SL, opacity: .55}));
    const B = bricks({numbers: false}); G.add(B.g);
    const y = sliceY(SL) + B.w / 2, dir = V(-1, 0, 0), start = V(.62, y, C0.z + .02), all = march(start, dir, .035, 60);
    G.add(rod(start, all[all.length - 1].p, .0025, basic(WHITE, .6)));
    all.forEach(b => G.add(bead(b.p, b.hit ? .013 : .006, b.hit ? TEAL : 0x3d4652, b.hit ? 1 : .9)));
    const land = [0, 5, 9, 11, 12, 13, all.length - 1].filter(i => i < all.length);
    for (let k = 0; k < land.length - 1; k++) { const a = all[land[k]].p, b = all[land[k + 1]].p, pts = [];
      for (let s = 0; s <= 20; s++) { const f = s / 20; pts.push(a.clone().lerp(b, f).add(V(0, Math.sin(f * PI) * .05 * (land[k + 1] - land[k]) / 4, 0))); }
      G.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, .0025, 6), basic(AMBER))); G.add(bead(b, .01, AMBER)); }
    look(V(.95, 1.75, .75), V(.2, y, 0));
  }],
  ['6 B: a moving brain: check everywhere a brick can look', () => {
    hideWorld(); G.add(block({only: SL, opacity: .55}));
    const B = bricks({numbers: true, extra: [3, 4], hot: [2, 4]}); G.add(B.g);
    const p = B.at(3, 4), reach = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(B.w * 2.6, B.w * 1.6, B.w * 2.2)), new THREE.LineBasicMaterial({color: AMBER}));
    reach.position.copy(p).add(V(B.w * .9, 0, -B.w * .5)); G.add(reach, glow(p, .2, AMBER, .5));
    G.add(arrow(p, p.clone().add(V(B.w * 1.8, 0, -B.w)), .003, basic(WHITE)));
    look(p.clone().add(V(.35, .55, .5)), p);
  }],
  ['7 C: brightness around the hit gives the normal; light', () => {
    O.update(26.65);
    const p = O.HW.clone().addScaledVector(O.NW, -.006), t1 = V().crossVectors(O.NW, V(0, 0, 1)).normalize(), t2 = V().crossVectors(O.NW, t1);
    [t1, t2, O.NW].forEach(a => { for (const s of [1, -1]) G.add(bead(p.clone().addScaledVector(a, s * .008), .0018, s > 0 ? 0xffffff : 0x8f99a6)); });
    G.add(bead(p, .0025, TEAL), arrow(p, p.clone().addScaledVector(O.NW, .035), .0012, basic(TEAL)));
    O.lampLight.intensity = 6;
    look(p.clone().addScaledVector(O.NW, .07).add(V(.05, .01, .06)), p);
  }],
  ['8 D: the surface moves along the view, the pixel barely changes', () => {
    hideWorld();
    const geo = new THREE.PlaneGeometry(1.2, .8, 120, 80), pa = geo.attributes.position;
    for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), y = pa.getY(i); pa.setZ(i, .05 * Math.sin(x * 9) * Math.cos(y * 11) + .03 * Math.sin(x * 23 + y * 7)); }
    geo.computeVertexNormals(); geo.rotateX(-PI / 2);
    const surf = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({color: 0xd98c80, roughness: .4, clearcoat: .6})); surf.position.set(0, .9, 0);
    const ghost = new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.PlaneGeometry(1.2, .8, 24, 16).rotateX(-PI / 2)), new THREE.LineBasicMaterial({color: AMBER, transparent: true, opacity: .35}));
    ghost.position.set(0, .82, 0); G.add(surf, ghost);
    const cam = V(0, 1.75, 0); G.add(cameraBody(cam, V(0, .9, 0)), rod(cam, V(0, .92, 0), .003, basic(WHITE, .8)));
    G.add(arrow(V(.25, .82, 0), V(.25, .9, 0), .004, basic(AMBER)));
    look(V(1.5, 1.6, 1.4), V(0, 1.05, 0));
  }],
  ['9 live demo: into the laptop (laptop only)', () => {
    hideWorld();
    const lap = new THREE.Group(); lap.position.set(0, .78, 0);
    lap.add(new THREE.Mesh(new THREE.BoxGeometry(.36, .016, .25), new THREE.MeshStandardMaterial({color: 0x9aa3ad, metalness: .6, roughness: .35})));
    const lid = new THREE.Group(); lid.position.set(0, .008, -.125); lid.rotation.x = -.25; lap.add(lid);
    const back = new THREE.Mesh(new THREE.BoxGeometry(.36, .23, .008), new THREE.MeshStandardMaterial({color: 0x9aa3ad, metalness: .6, roughness: .35})); back.position.y = .115; lid.add(back);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(.33, .205), new THREE.MeshBasicMaterial({map: appTex, toneMapped: false})); scr.position.set(0, .115, .0045); lid.add(scr);
    const desk = new THREE.Mesh(new THREE.BoxGeometry(1.4, .04, .8), new THREE.MeshStandardMaterial({color: 0x2a3039, roughness: .6})); desk.position.set(0, .76, 0);
    G.add(desk, lap); look(V(.42, 1.12, .62), V(0, .9, -.08));
  }],
  ['10 results: real numbers on dark panels', () => {
    hideWorld();
    const c = document.createElement('canvas'); c.width = 1400; c.height = 640; const x = c.getContext('2d');
    x.fillStyle = '#0a1019'; x.fillRect(0, 0, 1400, 640); x.font = '34px "Segoe UI",Arial'; x.fillStyle = '#9aa4b2';
    x.fillText('held-out error, mm (lower is better)', 60, 70);
    const rows = [['before resection', [1.820, 1.571, 1.421]], ['after resection', [3.559, 2.865, 3.600]]], cols = ['no warp', 'one shift', 'our warp'], colr = ['#5d6776', '#ffb23e', '#22d3c5'];
    rows.forEach(([name, v], r) => { const y0 = 150 + r * 230; x.fillStyle = '#dfe6ee'; x.font = '32px "Segoe UI",Arial'; x.fillText(name, 60, y0 + 20);
      v.forEach((val, k) => { const y = y0 + 50 + k * 50; x.fillStyle = colr[k]; x.fillRect(330, y, val * 240, 36); x.fillStyle = '#cdd6e0'; x.font = '28px "Segoe UI",Arial';
        x.fillText(cols[k], 120, y + 28); x.fillText(val.toFixed(2), 345 + val * 240, y + 28); }); });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1400, 640), new THREE.MeshBasicMaterial({map: t, toneMapped: false, depthTest: false})); m.renderOrder = 5; HG.add(m);
  }],
  ['11 limits: back in the theatre, lights down', () => {
    O.update(21.6); O.lampLight.intensity = 1.2; O.key.intensity = .45;
    look(V(2.6, 2.1, 2.6), V(-.3, 1.0, 0));
  }],
];
window.DURATION = FRAMES.length;
window.labels = FRAMES.map(f => f[0]);
function stage(i) { while (G.children.length) G.remove(G.children[0]); while (HG.children.length) HG.remove(HG.children[0]); FRAMES[i][1](); O.render(); }
window.frame = i => { stage(Math.round(i)); return O.renderer.domElement.toDataURL('image/png'); };
window.show = i => stage(Math.round(i));
Promise.all([load('slices.png'), load('app.png')]).then(async ([s, a]) => {
  sliceTex = s; sliceTex.colorSpace = THREE.NoColorSpace; appTex = a; appTex.colorSpace = THREE.SRGBColorSpace; appImg = a.image;
  const c = document.createElement('canvas'); c.width = s.image.width; c.height = s.image.height; const x = c.getContext('2d'); x.drawImage(s.image, 0, 0);
  slicePx = x.getImageData(0, 0, c.width, c.height).data;
  while (!window.openingReady) await new Promise(r => setTimeout(r, 50));
  window.ready = true;
}).catch(e => { window.__error = String(e); });
