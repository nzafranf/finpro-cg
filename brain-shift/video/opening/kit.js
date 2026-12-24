// Shared pieces for the film pages (storyboard and parts), all in the opening's style.
// slices.png: 24 axial slices of RESECT Case 1 T1, skull stripped (Xiao et al. 2017, CC BY 4.0). app.png: a screenshot of our viewer.
import * as THREE from 'three';
import * as O from './opening.js';
const {scene, hud, camera, V} = O;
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

// filled in by kitReady
export const kitReady = Promise.all([load('slices.png'), load('app.png')]).then(async ([s, a]) => {
  sliceTex = s; sliceTex.colorSpace = THREE.NoColorSpace; appTex = a; appTex.colorSpace = THREE.SRGBColorSpace; appImg = a.image;
  const c = document.createElement('canvas'); c.width = s.image.width; c.height = s.image.height; const x = c.getContext('2d'); x.drawImage(s.image, 0, 0);
  slicePx = x.getImageData(0, 0, c.width, c.height).data;
  while (!window.openingReady) await new Promise(r => setTimeout(r, 50));
});
export {G, HG, TEAL, AMBER, ROSE, WHITE, GREY, YEL, load, basic, rod, arrow, bead, glow, glowTex, num3D, BOX, C0, NS, TILE, intensity, toLocal, val, block, sliceY, march,
  cameraBody, pixelGrid, hideWorld, look, speckle, insideBrain, rng, BS, SL, bricks, sliceTex, appTex, appImg};
