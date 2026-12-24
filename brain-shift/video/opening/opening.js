// Opening of the brain-shift video: why a scan taken before surgery stops matching the brain.
// An illustration. The scan image is real: RESECT Case 1 T1 (Xiao et al. 2017, doi:10.11582/2017.00004,
// CC BY 4.0), one axial slice, cropped and contrast-stretched (mri-slice.png). The people, the scanner,
// the theatre, the 3D brain and the size of the shift are made up and exaggerated for the illustration.
// Story from Zafran's sketch frames (assets/sketches, 011 -> 000), used as a storyboard.
// Every frame is a pure function of time t (seconds): window.frame(t) draws it and returns a PNG.
import * as THREE from 'three';
import {Line2} from 'three/addons/lines/Line2.js';
import {LineMaterial} from 'three/addons/lines/LineMaterial.js';
import {LineGeometry} from 'three/addons/lines/LineGeometry.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';

const S = +(new URLSearchParams(location.search).get('scale') || 1);
const W = 1920, H = 1080, DURATION = 42;
const C = {bg: 0x06090e, quiet: 0x7d8799, amber: 0xffb23e, teal: 0x22d3c5, rose: 0xff5f7e};
const PI = Math.PI;

// ---------------------------------------------------------------- small helpers
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const io = x => { x = clamp(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const sm = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const outc = x => { x = clamp(x); return 1 - Math.pow(1 - x, 3); };
const lin = x => clamp(x);
const prog = (t, a, b, f = io) => f((t - a) / (b - a));
const win = (t, a, b, c, d) => prog(t, a, b, sm) * (1 - prog(t, c, d, sm));
const lerp = (a, b, k) => a + (b - a) * k;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
const yaw = a => new THREE.Quaternion().setFromAxisAngle(Y, a);
function rng(seed) {
  return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const flat = pts => { const a = []; for (const p of pts) p.isVector3 ? a.push(p.x, p.y, p.z) : a.push(p[0], p[1], p[2] || 0); return a; };
const circ = (cx, cy, r, n = 64) => { const p = []; for (let i = 0; i <= n; i++) { const a = 2 * PI * i / n; p.push([cx + r * Math.cos(a), cy + r * Math.sin(a), 0]); } return p; };
const rectPts = (w, h) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2], [-w / 2, -h / 2]];
function part(pts, k) {              // the first fraction k of a polyline, for drawing it on
  k = clamp(k); if (k >= 1) return pts; if (k <= 0) return [];
  const n = (pts.length - 1) * k, i = Math.floor(n), f = n - i, out = pts.slice(0, i + 1);
  if (i < pts.length - 1) { const a = pts[i], b = pts[i + 1]; out.push([lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2] || 0, b[2] || 0, f)]); }
  return out;
}

// Fat strokes (Line2), widths in pixels at 1080p.
function stroke(pts, color, px, o = {}) {
  const g = new LineGeometry(); g.setPositions(flat(pts.length > 1 ? pts : [[0, 0, 0], [0, 0, 0]]));
  const m = new LineMaterial({color, linewidth: px * S, transparent: true, depthWrite: false, depthTest: o.depthTest ?? true});
  m.opacity = o.opacity ?? 1; m.resolution.set(W * S, H * S);
  const l = new Line2(g, m); l.renderOrder = o.order ?? 2; l.frustumCulled = false; l.userData.n = pts.length;
  return l;
}
function setPts(l, pts) {
  l.userData.empty = pts.length < 2; l.visible = !l.userData.empty;
  if (l.userData.empty) return;
  // three.js caches an instanced geometry's segment count on first draw, so a line that grows needs a new geometry
  if (l.userData.n !== pts.length) { l.geometry.dispose(); l.geometry = new LineGeometry(); l.userData.n = pts.length; }
  l.geometry.setPositions(flat(pts));
}
function alpha(obj, a) {             // fade a whole group; remembers each material's own opacity
  obj.traverse(o => {
    if (!o.material || o.material.isShaderMaterial) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (m.userData.base === undefined) m.userData.base = m.opacity;
      m.opacity = m.userData.base * a; m.transparent = m.opacity < .999 || !!m.userData.alwaysClear;
    }
  });
  obj.visible = a > 0.003 && !obj.userData.empty;
}

// ---------------------------------------------------------------- renderer, scene, lights, HUD
const renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
renderer.setPixelRatio(1); renderer.setSize(W * S, H * S); renderer.autoClear = false;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene(); scene.background = new THREE.Color(C.bg);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = .5;
const camera = new THREE.PerspectiveCamera(35, W / H, 0.01, 60);
scene.add(new THREE.HemisphereLight(0xcfdcff, 0x0c1016, .5));
const key = new THREE.DirectionalLight(0xfff2e4, 2.4); key.position.set(3, 5.5, 4.5); key.target.position.set(0, .8, 0);
key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, {left: -4.5, right: 4.5, top: 4.5, bottom: -4.5, near: .5, far: 16}); key.shadow.camera.updateProjectionMatrix();
key.shadow.bias = -.0003; key.shadow.normalBias = .02; scene.add(key, key.target);
const fill = new THREE.DirectionalLight(0xa9c4ff, .6); fill.position.set(-4, 2.5, 3); scene.add(fill);
const rim = new THREE.DirectionalLight(0x7fe6dc, .9); rim.position.set(-2.5, 3, -4); scene.add(rim);
const lampLight = new THREE.SpotLight(0xfff4e2, 0, 6, .4, .55, 0); lampLight.castShadow = true;
lampLight.shadow.mapSize.set(1024, 1024); lampLight.shadow.bias = -.0005; scene.add(lampLight, lampLight.target);

const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({color: 0x161c24, roughness: .78}));
floor.rotation.x = -PI / 2; floor.receiveShadow = true; scene.add(floor);
const wall = new THREE.Mesh(new THREE.PlaneGeometry(40, 12), new THREE.MeshStandardMaterial({color: 0x10151c, roughness: .95}));
wall.position.set(0, 6, -3.4); wall.receiveShadow = true; scene.add(wall);

const hud = new THREE.Scene();
const hudCam = new THREE.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, -10, 10);
function textSprite(txt, px, color) {
  const c = document.createElement('canvas'), ctx = c.getContext('2d');
  const font = `${px * S}px "Segoe UI","DejaVu Sans",Arial,sans-serif`; ctx.font = font;
  c.width = Math.ceil(ctx.measureText(txt).width) + 8; c.height = Math.ceil(px * S * 1.5);
  ctx.font = font; ctx.fillStyle = color; ctx.textBaseline = 'middle'; ctx.fillText(txt, 4, c.height / 2);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({map: tex, transparent: true, depthTest: false}));
  s.scale.set(c.width / S, c.height / S, 1); s.renderOrder = 20; return s;
}
const note = textSprite('illustration', 17, '#7d8799'); note.center.set(0, 0); note.position.set(-W / 2 + 26, -H / 2 + 18, 0);
note.material.opacity = .75; hud.add(note);
const veil = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({color: C.bg, transparent: true, depthTest: false}));
veil.renderOrder = 1; hud.add(veil);

// ---------------------------------------------------------------- materials and shapes
const phys = (color, o = {}) => new THREE.MeshPhysicalMaterial({color, roughness: .6, ...o});
const std = (color, o = {}) => new THREE.MeshStandardMaterial({color, roughness: .7, ...o});
function mesh(geo, mat, cast = true) { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; return m; }
const metal = std(0xe2e7ec, {metalness: 1, roughness: .14});
function roundedRect(w, h, r) {
  const s = new THREE.Shape(); s.moveTo(-w / 2 + r, -h / 2); s.lineTo(w / 2 - r, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  s.lineTo(w / 2, h / 2 - r); s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2); s.lineTo(-w / 2 + r, h / 2);
  s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r); s.lineTo(-w / 2, -h / 2 + r); s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2); return s;
}
const slab = (w, d, h, r, bevel = .02) => new THREE.ExtrudeGeometry(roundedRect(w, d, r), {depth: h, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 10}).rotateX(-PI / 2);
function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.4, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
}

// ---------------------------------------------------------------- heads: an ellipsoid, optionally with a bone flap
const HR = V(.083, .106, .098), HC = V(0, .1, .012);          // radii and centre in the head joint's frame (m)
function toHead(g, k) {          // unit-sphere geometry -> the head ellipsoid scaled by k, with smooth ellipsoid normals
  const p = g.attributes.position, n = g.attributes.normal, v = V(), m = V();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); m.set(v.x / HR.x, v.y / HR.y, v.z / HR.z).normalize(); n.setXYZ(i, m.x, m.y, m.z);
    p.setXYZ(i, v.x * HR.x * k + HC.x, v.y * HR.y * k + HC.y, v.z * HR.z * k + HC.z);
  }
  return g;
}
function headCap(t0, tl, k = 1, pole = Y) {     // the part of the head within polar angles [t0, t0 + tl] of pole
  const g = new THREE.SphereGeometry(1, 112, 72, 0, 2 * PI, t0, tl);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, pole)); return toHead(g, k);
}
function headPart(test, k = 1) {                // triangles of the head whose direction passes test (hair, cap, mask)
  const g = new THREE.SphereGeometry(1, 180, 120).toNonIndexed(), p = g.attributes.position.array, keep = [], c = V();
  for (let i = 0; i < p.length; i += 9) { c.set(p[i] + p[i + 3] + p[i + 6], p[i + 1] + p[i + 4] + p[i + 7], p[i + 2] + p[i + 5] + p[i + 8]).normalize(); if (test(c)) for (let j = 0; j < 9; j++) keep.push(p[i + j]); }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(keep.slice(), 3)); return toHead(out, k);
}
function rimGeo(pole, A, n = 128) {             // the cut edge of the skull around the opening
  const e1 = V().crossVectors(pole, X).normalize(), e2 = V().crossVectors(pole, e1), pos = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const a = i / n * 2 * PI, u = pole.clone().multiplyScalar(Math.cos(A)).addScaledVector(e1, Math.sin(A) * Math.cos(a)).addScaledVector(e2, Math.sin(A) * Math.sin(a));
    for (const k of [1.003, .95]) pos.push(u.x * HR.x * k + HC.x, u.y * HR.y * k + HC.y, u.z * HR.z * k + HC.z);
    if (i < n) { const b = 2 * i; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const HOLE = V(0, .86, .51).normalize(), HOLE_A = .4;        // the craniotomy: direction (head frame) and half-angle (rad)

// ---------------------------------------------------------------- people: simple jointed figures (forward kinematics)
const TORSO_GEO = new THREE.LatheGeometry([[0, 0], [.135, 0], [.15, .06], [.143, .17], [.148, .28], [.172, .38], [.188, .44], [.17, .5], [.1, .54], [0, .55]]
  .map(([r, y]) => new THREE.Vector2(r, y)), 36).scale(1, 1, .6);
function limb(r0, r1, len, mat) {               // a tapered limb hanging from its joint along -y
  const g = new THREE.Group(), cyl = mesh(new THREE.CylinderGeometry(r0, r1, len, 20, 1, true), mat); cyl.position.y = -len / 2;
  const b = mesh(new THREE.SphereGeometry(r1, 18, 12), mat); b.position.y = -len; g.add(cyl, mesh(new THREE.SphereGeometry(r0, 18, 12), mat), b); return g;
}
const JOINTS = ['sp', 'nk', 'hd', 'shL', 'elL', 'shR', 'elR', 'hpL', 'knL', 'hpR', 'knR'];
class Person {
  constructor(kind, o = {}) {
    const doc = kind === 'doctor';
    this.skin = phys(0xc68f74, {roughness: .5, sheen: .5, sheenRoughness: .5, sheenColor: new THREE.Color(0xffc9b0)});
    const top = phys(doc ? 0x2f8a80 : 0x3f5f80, {roughness: .9, sheen: .7, sheenColor: new THREE.Color(doc ? 0x9fe0d6 : 0x9fb6cc)});
    const bottom = phys(doc ? 0x2a7b72 : 0x262d3a, {roughness: .9, sheen: .5, sheenColor: new THREE.Color(0x8090a0)});
    const shoe = std(doc ? 0xe3e8ec : 0x18191d, {roughness: .45});
    const hand = doc ? phys(0x86b4e0, {roughness: .35, clearcoat: .4}) : this.skin;
    const J = (parent, x, y, z = 0) => { const j = new THREE.Object3D(); j.position.set(x, y, z); parent.add(j); return j; };
    this.g = new THREE.Group(); this.root = J(this.g, 0, 0);
    this.root.add(mesh(new THREE.SphereGeometry(1, 28, 18).scale(.16, .12, .105), bottom));
    this.sp = J(this.root, 0, .03); this.sp.add(mesh(TORSO_GEO, top));
    this.nk = J(this.sp, 0, .5); const neck = mesh(new THREE.CylinderGeometry(.043, .05, .13, 18), this.skin); neck.position.y = .05; this.nk.add(neck);
    this.hd = J(this.nk, 0, .08);
    this.buildHead(doc, o);
    for (const s of [1, -1]) {
      const sh = J(this.sp, .185 * s, .44); sh.add(mesh(new THREE.SphereGeometry(.058, 18, 12), top), limb(.05, .04, .29, top));
      const el = J(sh, 0, -.29); el.add(limb(.04, .031, .26, this.skin));
      const wr = J(el, 0, -.26), hm = mesh(new THREE.SphereGeometry(1, 16, 12).scale(.034, .07, .02), hand); hm.position.y = -.06; wr.add(hm);
      const hp = J(this.root, .09 * s, -.03); hp.add(limb(.075, .055, .44, bottom));
      const kn = J(hp, 0, -.44); kn.add(limb(.055, .042, .43, bottom));
      const an = J(kn, 0, -.43), ft = mesh(new THREE.CapsuleGeometry(.042, .15, 4, 12).rotateX(PI / 2).scale(1, .62, 1), shoe); ft.position.set(0, -.03, .05); an.add(ft);
      Object.assign(this, s > 0 ? {shL: sh, elL: el, hpL: hp, knL: kn} : {shR: sh, elR: el, hpR: hp, knR: kn});
    }
  }
  buildHead(doc, o) {
    const hd = this.hd, skin = this.skin, dark = std(0x2a1d18, {roughness: .4});
    if (o.hole) {
      const pole = o.hole, A = o.holeA;
      hd.add(mesh(headCap(A, PI - A, 1, pole), skin));
      hd.add(mesh(headCap(A, PI - A, .95, pole), std(0x5e2427, {side: THREE.BackSide, roughness: .55}), false));
      hd.add(mesh(rimGeo(pole, A), std(0xeadcc2, {roughness: .7, side: THREE.DoubleSide}), false));
      // the bone flap, hinged on one edge of the opening
      const e1 = V().crossVectors(pole, X).normalize();
      const h = pole.clone().multiplyScalar(Math.cos(A)).addScaledVector(e1, Math.sin(A));
      const P = V(h.x * HR.x + HC.x, h.y * HR.y + HC.y, h.z * HR.z + HC.z);
      this.flap = new THREE.Group(); this.flap.position.copy(P); hd.add(this.flap);
      this.flap.add(mesh(headCap(0, A, 1, pole).translate(-P.x, -P.y, -P.z), skin.clone()),
                    mesh(headCap(0, A, .95, pole).translate(-P.x, -P.y, -P.z), std(0xe2d3b8, {side: THREE.BackSide, roughness: .7})));
      this.flapAxis = V().crossVectors(pole, e1).normalize();
    } else hd.add(mesh(headCap(0, PI), skin));
    for (const s of [1, -1]) {
      const eye = o.hole ? mesh(new THREE.CapsuleGeometry(.0018, .016, 3, 8).rotateZ(PI / 2), dark, false)     // asleep under anaesthesia
                         : mesh(new THREE.SphereGeometry(.0085, 14, 10), dark, false);
      eye.position.set(s * .03, .118, o.hole ? .1 : .095); hd.add(eye);
      const brow = mesh(new THREE.CapsuleGeometry(.0024, .02, 3, 8).rotateZ(PI / 2), std(0x3a2a22, {roughness: .8}), false); brow.position.set(s * .031, .136, .098); brow.rotation.z = s * .12; hd.add(brow);
      const ear = mesh(new THREE.SphereGeometry(1, 14, 10).scale(.012, .027, .02), skin); ear.position.set(s * .083, .098, .005); hd.add(ear);
    }
    if (doc) {
      hd.add(mesh(headCap(0, 1.2, 1.07, V(0, .8, -.6).normalize()), phys(0x2f6da3, {roughness: .9, sheen: .5, sheenColor: new THREE.Color(0x9cc3e6), side: THREE.DoubleSide})));
      hd.add(mesh(headCap(0, .78, 1.045, V(0, -.5, .87).normalize()), phys(0xb9d3e3, {roughness: .95, side: THREE.DoubleSide})));
    } else {
      const nose = mesh(new THREE.SphereGeometry(1, 16, 12).scale(.012, .022, .016), skin); nose.position.set(0, .09, .104); hd.add(nose);
      const mouth = mesh(new THREE.BoxGeometry(.028, .004, .004), std(0x7a3f3a), false); mouth.position.set(0, .058, .103); hd.add(mouth);
      // hair down to the forehead; shaved around the surgical site for the theatre
      hd.add(mesh(o.hole ? headCap(0, 1.05, 1.035, V(0, .45, -.89).normalize()) : headCap(0, 1.45, 1.035, V(0, .75, -.66).normalize()),
        std(0x231914, {roughness: .85, side: THREE.DoubleSide})));
    }
  }
  pose(P) {
    this.root.position.fromArray(P.p); this.root.quaternion.copy(P.q);
    for (const k of JOINTS) this[k].rotation.set(P[k][0], P[k][1], P[k][2]);
  }
}
// Poses. Angles in radians: +x on sp/nk/hd bends forward, -x on a shoulder or hip swings the limb forward,
// +x on a knee and -x on an elbow bend them, +z on the left shoulder (and -z on the right) lifts the arm sideways.
const BASE = {p: [0, .95, 0], q: new THREE.Quaternion(), sp: [0, 0, 0], nk: [0, 0, 0], hd: [0, 0, 0], shL: [0, 0, .08], elL: [-.12, 0, 0],
  shR: [0, 0, -.08], elR: [-.12, 0, 0], hpL: [0, 0, 0], knL: [0, 0, 0], hpR: [0, 0, 0], knR: [0, 0, 0]};
function mk(o) { const P = {}; for (const k in BASE) P[k] = k === 'q' ? (o.q || BASE.q).clone() : (o[k] || BASE[k]).slice(); return P; }
function mixPose(a, b, k) { const P = {}; for (const key in a) P[key] = key === 'q' ? a.q.clone().slerp(b.q, k) : a[key].map((v, i) => lerp(v, b[key][i], k)); return P; }
const SUPINE = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 0, -1), V(-1, 0, 0), V(0, 1, 0)));  // head to -x, face up
const HAND_ON_HEAD = {shR: [-1.8, .6, -.6], elR: [-2.2, 0, 0]};        // found by a small search: hand on the temple, elbow out
function hurtPose(t) {
  const w = Math.sin(t * 3.1) * .06, w2 = Math.sin(t * 1.7) * .04;
  return mk({p: [2.3 + w2 * .3, .93, .5], q: yaw(-.45 + w2), sp: [.3 + w, 0, .06], nk: [.06, 0, 0], hd: [.08 + w * .4, 0, .06],
    shL: [-1.8, -.6, .6], elL: [-2.2, 0, 0], ...HAND_ON_HEAD, hpL: [-.18, 0, .05], knL: [.3, 0, 0], hpR: [-.04, 0, -.05], knR: [.12, 0, 0]});
}
const WALK = [4.6, 7.4];
function walkPose(t) {
  const u = clamp((t - WALK[0]) / (WALK[1] - WALK[0])), uE = sm(u), ph = 1.85 * uE / 1.15 * 2 * PI, a = Math.pow(Math.sin(PI * u), .6);
  return mk({p: [lerp(2.3, .45, uE), .95 - .018 * a * Math.abs(Math.sin(ph)), lerp(.5, .58, uE)], q: yaw(-PI / 2), sp: [.12, 0, 0], hd: [.12, 0, .05],
    hpL: [-.42 * a * Math.sin(ph), 0, 0], knL: [.06 + .7 * a * Math.max(0, Math.cos(ph)) ** 1.5, 0, 0],
    hpR: [.42 * a * Math.sin(ph), 0, 0], knR: [.06 + .7 * a * Math.max(0, -Math.cos(ph)) ** 1.5, 0, 0],
    shL: [.32 * a * Math.sin(ph), 0, .1], elL: [-.3, 0, 0], ...HAND_ON_HEAD});
}
const STAND_END = mk({p: [.45, .95, .58], sp: [.12, 0, 0], hd: [.12, 0, 0]});
const SIT = mk({p: [.42, .95, .2], sp: [.1, 0, 0], hd: [.1, 0, 0], shL: [-.4, 0, .12], elL: [-.6, 0, 0], shR: [-.4, 0, -.12], elR: [-.6, 0, 0],
  hpL: [-1.5, 0, .06], knL: [1.45, 0, 0], hpR: [-1.5, 0, -.06], knR: [1.45, 0, 0]});
const LIE = mk({p: [.3, .94, 0], q: SUPINE, nk: [.05, 0, 0], shL: [0, 0, .1], elL: [-.15, 0, 0], shR: [0, 0, -.1], elR: [-.15, 0, 0], knL: [.04, 0, 0], knR: [.04, 0, 0]});

// ---------------------------------------------------------------- the scan image: a real slice, warped for "after"
const T2 = [.665, .695], O2 = [.74, .80];       // the lesion / surgical target and the opening, in image uv (y up)
const LMK = [T2, [.79, .5], [.565, .53]];       // landmarks: target, a lateral sulcus, the right ventricle
const scanVS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const scanFS = `
uniform sampler2D map; uniform float aspect, reveal, lineA, warp, ring, lesion, opacity, tintK, flick, frameA; uniform vec3 tint; uniform vec2 T, O;
varying vec2 vUv;
vec2 disp(vec2 p){ vec2 n = normalize(vec2(.5) - O), d = p - O; float e = exp(-dot(d, d) / (.23 * .23));
  return n * (.075 * e + .01) + (d - n * dot(d, n)) * .22 * e; }
void main(){
  vec2 p = vec2((vUv.x - .5) * aspect + .5, vUv.y);
  float inBrain = 1. - smoothstep(.82, .97, length((p - vec2(.5, .5)) / vec2(.33, .42)));   // the skull and scalp do not move
  vec2 q = p - disp(p) * warp * inBrain;
  float inImg = step(0., p.x) * step(p.x, 1.), inQ = step(0., q.x) * step(q.x, 1.) * step(0., q.y) * step(q.y, 1.);
  float g = texture2D(map, q).r * inQ;
  vec2 dl = q - T; g += lesion * .28 * exp(-dot(dl, dl) / .0011) * step(.2, g);
  vec3 col = vec3(g);
  float sy = 1. - reveal; col *= mix(.04, 1., smoothstep(sy - .003, sy + .003, p.y));
  col += vec3(1., .36, .5) * lineA * exp(-pow((p.y - sy) / .005, 2.)) * inImg;
  float r = length(p - T); vec3 tc = vec3(.13, .83, .77);
  col = mix(col, tc, ring * smoothstep(.007, .003, abs(r - .07)));
  vec2 a = abs(p - T);
  col = mix(col, tc, ring * (step(a.x, .0018) * step(.085, a.y) * step(a.y, .11) + step(a.y, .0018) * step(.085, a.x) * step(a.x, .11)));
  col = mix(col, vec3(.03, .045, .06) + .012 * step(.96, fract(vUv.y * 22.)), (1. - inImg) * frameA);
  col = mix(col, dot(col, vec3(.333)) * tint, tintK);
  gl_FragColor = vec4(col * flick, opacity);
}`;
const scanMats = [];
function scanMaterial(aspect, hudPanel) {
  const m = new THREE.ShaderMaterial({vertexShader: scanVS, fragmentShader: scanFS, transparent: true, depthTest: !hudPanel, depthWrite: !hudPanel,
    uniforms: {map: {value: null}, aspect: {value: aspect}, reveal: {value: 1}, lineA: {value: 0}, warp: {value: 0}, ring: {value: 0}, lesion: {value: 0},
      opacity: {value: 1}, tint: {value: new THREE.Color(1, 1, 1)}, tintK: {value: 0}, flick: {value: 1}, frameA: {value: 1},
      T: {value: new THREE.Vector2(...T2)}, O: {value: new THREE.Vector2(...O2)}}});
  scanMats.push(m); return m;
}
function disp2(p) {             // JS twin of disp() in the shader
  let n = [.5 - O2[0], .5 - O2[1]]; const nl = Math.hypot(...n); n = [n[0] / nl, n[1] / nl];
  const d = [p[0] - O2[0], p[1] - O2[1]], e = Math.exp(-(d[0] * d[0] + d[1] * d[1]) / (.23 * .23)), dn = d[0] * n[0] + d[1] * n[1];
  return [n[0] * (.075 * e + .01) + (d[0] - n[0] * dn) * .22 * e, n[1] * (.075 * e + .01) + (d[1] - n[1] * dn) * .22 * e];
}
function warped(f, k) { let p = f.slice(); for (let i = 0; i < 10; i++) { const d = disp2(p); p = [f[0] + d[0] * k, f[1] + d[1] * k]; } return p; }

// ---------------------------------------------------------------- the MRI room
const mriSet = new THREE.Group(); scene.add(mriSet);
const MRI_X = -2.0, BORE_Y = 1.07, BORE_R = .36;
const white = phys(0xf2f4f6, {roughness: .28, clearcoat: 1, clearcoatRoughness: .2});
const mri = new THREE.Group(); mri.position.set(MRI_X, BORE_Y, 0); mriSet.add(mri);
{
  const sh = roundedRect(2.05, 2.0, .5), hole = new THREE.Path(); hole.absarc(0, 0, BORE_R, 0, 2 * PI, true); sh.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(sh, {depth: 1.3, bevelEnabled: true, bevelThickness: .07, bevelSize: .07, bevelSegments: 8, curveSegments: 72});
  g.translate(0, 0, -.65); g.rotateY(PI / 2); mri.add(mesh(g, white));
  mri.add(mesh(new THREE.CylinderGeometry(BORE_R - .004, BORE_R - .004, 1.44, 72, 1, true).rotateZ(PI / 2), std(0xe8ecf0, {side: THREE.BackSide, roughness: .5}), false));
  const bezel = mesh(new THREE.RingGeometry(BORE_R + .01, .68, 96).rotateY(PI / 2), std(0xd3d9e0, {roughness: .3}), false); bezel.position.x = .724; mri.add(bezel);
  const accent = new THREE.Mesh(new THREE.RingGeometry(.7, .715, 128, 1, -PI * .8, PI * 1.6).rotateY(PI / 2), new THREE.MeshBasicMaterial({color: C.teal, toneMapped: false}));
  accent.position.x = .726; mri.add(accent);
  const glow = new THREE.Mesh(new THREE.TorusGeometry(BORE_R + .006, .007, 8, 128).rotateY(PI / 2), new THREE.MeshBasicMaterial({color: C.teal, toneMapped: false, transparent: true}));
  glow.position.x = .73; mri.add(glow); mri.userData.glow = glow;
  const disp = mesh(new THREE.BoxGeometry(.012, .13, .3), std(0x0d1218, {roughness: .2}), false); disp.position.set(.73, .8, 0); mri.add(disp);
  const dl = new THREE.Mesh(new THREE.PlaneGeometry(.2, .012).rotateY(PI / 2), new THREE.MeshBasicMaterial({color: C.teal, toneMapped: false})); dl.position.set(.737, .8, 0); mri.add(dl);
  const plinth = mesh(new THREE.BoxGeometry(1.55, .06, 2.0), std(0x2a3039)); plinth.position.y = -BORE_Y + .03; mri.add(plinth);
}
const tableBase = new THREE.Group(); mriSet.add(tableBase);
{ const ped = mesh(new THREE.BoxGeometry(.9, .62, .42), phys(0xdfe3e8, {roughness: .35, clearcoat: .6})); ped.position.set(.55, .31, 0);
  const rail = mesh(new THREE.BoxGeometry(2.1, .05, .36), std(0x9aa3ad, {roughness: .4})); rail.position.set(.15, .67, 0); tableBase.add(ped, rail); }
const tableTop = new THREE.Group(); mriSet.add(tableTop);
{ const plate = mesh(new THREE.BoxGeometry(2.05, .04, .46), std(0xb9c1ca, {roughness: .35})); plate.position.set(.05, .715, 0);
  const cushion = mesh(slab(2.0, .48, .07, .08, .025), phys(0xcfd8e2, {roughness: .7, sheen: .4, sheenColor: new THREE.Color(0xffffff)})); cushion.position.set(.05, .74, 0);
  tableTop.add(plate, cushion); }
// The console monitor that shows the scan.
const monitor = new THREE.Group(); monitor.position.set(1.6, 1.33, -1.0); mriSet.add(monitor);
const screen = new THREE.Mesh(new THREE.PlaneGeometry(.95, .57), scanMaterial(.95 / .57, false)); screen.position.z = .0235;
{ const bez = mesh(new THREE.BoxGeometry(1.0, .62, .045), std(0x1b2028, {roughness: .35, metalness: .3}));
  const pole = mesh(new THREE.CylinderGeometry(.025, .025, 1.01, 16), metal); pole.position.y = -.815;
  const foot = mesh(new THREE.CylinderGeometry(.2, .23, .03, 32), std(0x2a3039)); foot.position.y = -1.305; monitor.add(bez, screen, pole, foot); }
monitor.lookAt(1.75, 1.45, .55);
const patient = new Person('patient'); mriSet.add(patient.g);
const pain = new THREE.Sprite(new THREE.SpriteMaterial({map: glowTexture(), color: 0xff3b3b, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false}));
pain.scale.set(.32, .32, 1); mriSet.add(pain);

// ---------------------------------------------------------------- the operating theatre
const orSet = new THREE.Group(); scene.add(orSet);
{ const col = mesh(new THREE.CylinderGeometry(.11, .14, .8, 24), phys(0xd5dade, {roughness: .3, clearcoat: .5})); col.position.set(0, .4, 0);
  const base = mesh(new THREE.BoxGeometry(.75, .06, .55), std(0x2a3039)); base.position.y = .03;
  const frame = mesh(new THREE.BoxGeometry(2.1, .06, .54), std(0x4a525d, {roughness: .4, metalness: .4})); frame.position.y = .84;
  const pad = mesh(slab(2.05, .5, .05, .06), phys(0x36414f, {roughness: .8})); pad.position.y = .87;
  orSet.add(col, base, frame, pad); }
const patient2 = new Person('patient', {hole: HOLE, holeA: HOLE_A}); orSet.add(patient2.g);
const LIE2 = mk({p: [.25, 1.05, 0], q: SUPINE, nk: [.12, 0, 0], hd: [.12, 0, 0], shL: [0, 0, .1], elL: [-.15, 0, 0], shR: [0, 0, -.1], elR: [-.15, 0, 0]});
patient2.pose(LIE2); orSet.updateMatrixWorld(true);
const HEADW = patient2.hd.localToWorld(HC.clone());
const HOLE_P = V(HOLE.x * HR.x + HC.x, HOLE.y * HR.y + HC.y, HOLE.z * HR.z + HC.z);
const HW = patient2.hd.localToWorld(HOLE_P.clone());
const NW = V(HOLE.x / HR.x, HOLE.y / HR.y, HOLE.z / HR.z).normalize().transformDirection(patient2.hd.matrixWorld);
{ const drapeM = phys(0x2c7db0, {roughness: .95, sheen: .6, sheenColor: new THREE.Color(0x8cc8f0), side: THREE.DoubleSide});
  const x0 = HEADW.x + .2, x1 = 1.35, top = mesh(new THREE.BoxGeometry(x1 - x0, .02, .8), drapeM); top.position.set((x0 + x1) / 2, 1.27, 0);
  const s1 = mesh(new THREE.BoxGeometry(x1 - x0, .5, .012), drapeM); s1.position.set((x0 + x1) / 2, 1.02, .4);
  const s2 = s1.clone(); s2.position.z = -.4;
  const rest = mesh(slab(.24, .26, .05, .06), phys(0x36414f, {roughness: .8})); rest.position.set(HEADW.x - .02, .9, 0);
  orSet.add(top, s1, s2, rest); }
const docs = [new Person('doctor'), new Person('doctor')]; docs.forEach(d => orSet.add(d.g));
function docPose(s, t) {        // s = +1 stands at +z facing -z, s = -1 at -z facing +z
  const b = Math.sin(t * 1.3 + s) * .05, c = Math.sin(t * 1.1 + 2 * s) * .05;
  const back = mk({p: [HEADW.x + .06 * s, .95, s * .7], q: yaw(s > 0 ? PI : 0), sp: [.22, 0, 0], nk: [.18, 0, 0], hd: [.4, s * .1, 0],
    shL: [-.5 + b, 0, -.05], elL: [-1.2, 0, 0], shR: [-.5 + c, 0, .05], elR: [-1.2, 0, 0]});
  return mixPose(docReach(s, b, c), back, prog(t, 22.4, 23.4));
}
function docReach(s, b, c) {
  return mk({p: [HEADW.x + .06 * s, .95, s * .66], q: yaw(s > 0 ? PI : 0), sp: [.3, 0, 0], nk: [.18, 0, 0], hd: [.35, s * .1, 0],
    shL: [-.95 + b, 0, -.18], elL: [-1.05 + c, 0, 0], shR: [-.95 + c, 0, .18], elR: [-1.05 + b, 0, 0], hpL: [-.05, 0, 0], hpR: [-.05, 0, 0]});
}
const lamp = new THREE.Group(); orSet.add(lamp);
{ const dish = mesh(new THREE.LatheGeometry([[0, 0], [.3, 0], [.33, .03], [.3, .09], [.13, .15], [0, .16]].map(([r, y]) => new THREE.Vector2(r, y)), 48), white);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(.27, 48).rotateX(PI / 2), new THREE.MeshBasicMaterial({color: 0xfff4e4, toneMapped: false})); lens.position.y = -.002;
  const arm = mesh(new THREE.CylinderGeometry(.025, .025, 1.6, 12), metal); arm.position.y = .95;
  lamp.add(dish, lens, arm); lamp.position.set(HEADW.x + .1, 2.9, .25); lamp.rotation.set(.12, 0, -.15); }

// ---------------------------------------------------------------- the brain under the bone flap
const brainG = new THREE.Group(); patient2.hd.add(brainG);
brainG.position.copy(HC).add(V(0, .014, -.006)); brainG.rotation.y = -PI / 2; brainG.scale.set(.073, .088, .075);
brainG.updateMatrix();
const holeB = HOLE_P.clone().applyMatrix4(brainG.matrix.clone().invert());          // the opening, in brain units
const DIR0 = V(holeB.x / 1.25, holeB.y / .95, holeB.z).normalize();               // ... as a direction on the unit sphere
const E1 = V().crossVectors(Y, DIR0).normalize(), E2 = V().crossVectors(DIR0, E1);
const around = (a, b) => DIR0.clone().addScaledVector(E1, a).addScaledVector(E2, b).normalize();
const LES = around(.04, .03), FORK = around(-.2, .1), SULC = around(.16, -.14);    // the lesion, a vessel fork, a sulcus junction
function brainPoint(d) {         // unit direction -> surface point (brain units) and how deep in a sulcus it sits (0..1)
  const x = d.x, y = d.y, z = d.z;
  const X1 = x * 1.25, Y1 = y * (y < 0 ? .62 : .95);
  const fiss = .14 * Math.exp(-(z * z) / .004) * clamp(y * 2.5 + .2);
  const g = Math.sin(6.2 * X1 + 1.8 * Math.sin(3.9 * z + .4) + 1.3 * Math.sin(4.7 * Y1)) * Math.cos(5.8 * z + 1.6 * Math.sin(4.3 * X1 + 1.1) + .9 * Math.sin(3.1 * Y1));
  const les = Math.exp(-2 * (1 - d.dot(LES)) / .0035), groove = Math.exp(-(g * g) / .035) * (1 - les);
  const k = 1 - .06 * groove - fiss + .022 * les;
  return [X1 * k, Y1 * k, z * k, Math.max(groove, fiss * 6)];
}
const uvOf = d => [((Math.atan2(d.z, -d.y) + 2 * PI) % (2 * PI)) / (2 * PI), 1 - Math.acos(clamp(-d.x, -1, 1)) / PI];
function vesselTexture() {        // blood vessels over the whole surface, plus a marked fork and the lesion, in the sphere's uv space
  const c = document.createElement('canvas'); c.width = 2048; c.height = 1024; const x = c.getContext('2d'), R = rng(7);
  x.fillStyle = '#fff'; x.fillRect(0, 0, 2048, 1024); x.lineCap = 'round';
  const branch = (px, py, ang, w, len, depth) => {
    for (let L = 0; L < len && w > .6; L += 5) {
      const nx = px + Math.cos(ang) * 5, ny = py + Math.sin(ang) * 5; x.lineWidth = w; x.beginPath(); x.moveTo(px, py); x.lineTo(nx, ny); x.stroke();
      px = nx; py = ny; ang += (R() - .5) * .32; w *= .993;
      if (depth < 4 && R() < .03) branch(px, py, ang + (R() < .5 ? -1 : 1) * (.5 + R() * .6), w * .7, len * .5, depth + 1);
    }
  };
  x.strokeStyle = '#6a3d78'; x.globalAlpha = .5; for (let i = 0; i < 40; i++) branch(R() * 2048, 140 + R() * 744, R() * 2 * PI, 3 + R() * 4, 140 + R() * 260, 0);
  x.strokeStyle = '#b5313b'; x.globalAlpha = .7; for (let i = 0; i < 52; i++) branch(R() * 2048, 140 + R() * 744, R() * 2 * PI, 2 + R() * 3, 100 + R() * 220, 0);
  const at = d => { const [u, v] = uvOf(d); return [u * 2048, (1 - v) * 1024]; };
  const [fx, fy] = at(FORK); x.globalAlpha = .9; x.strokeStyle = '#a3222d';
  for (const [a, w, l] of [[PI * .9, 9, 80], [-.5, 6, 70], [.6, 6, 70]]) { x.lineWidth = w; x.beginPath(); x.moveTo(fx, fy);
    x.quadraticCurveTo(fx + Math.cos(a) * l * .5 + 6, fy + Math.sin(a) * l * .5 - 5, fx + Math.cos(a) * l, fy + Math.sin(a) * l); x.stroke(); }
  const [lx, ly] = at(LES), gr = x.createRadialGradient(lx, ly, 0, lx, ly, 46);
  gr.addColorStop(0, 'rgba(120,92,118,1)'); gr.addColorStop(.6, 'rgba(150,110,140,.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.globalAlpha = 1; x.fillStyle = gr; x.beginPath(); x.arc(lx, ly, 46, 0, 2 * PI); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const brainGeo = new THREE.SphereGeometry(1, 320, 210); brainGeo.rotateZ(PI / 2);
const basePos = Float32Array.from(brainGeo.attributes.position.array);
{ const col = new Float32Array(basePos.length), cA = new THREE.Color(0xd98c80), cB = new THREE.Color(0x6e2a30), tmp = new THREE.Color(), d = V(), R = rng(3);
  for (let i = 0; i < basePos.length; i += 3) {
    d.set(basePos[i], basePos[i + 1], basePos[i + 2]).normalize(); const p = brainPoint(d);
    basePos[i] = p[0]; basePos[i + 1] = p[1]; basePos[i + 2] = p[2];
    tmp.copy(cA).lerp(cB, clamp(p[3] * .9)).multiplyScalar(.95 + .1 * R()); col[i] = tmp.r; col[i + 1] = tmp.g; col[i + 2] = tmp.b;
  }
  brainGeo.attributes.position.array.set(basePos); brainGeo.setAttribute('color', new THREE.BufferAttribute(col, 3)); brainGeo.computeVertexNormals(); }
const brainMat = phys(0xffffff, {vertexColors: true, map: vesselTexture(), roughness: .38, clearcoat: .7, clearcoatRoughness: .25,
  sheen: .4, sheenColor: new THREE.Color(0xffc6bd)});
brainG.add(mesh(brainGeo, brainMat, false));
// Where the tools touch: the retractor slides tissue sideways (dir), the scissors press in and spread it.
const restP = d => V(...brainPoint(d).slice(0, 3));
const CONTACTS = [{p: restP(around(-.08, -.2)), A: .08, B: .4, s: .36, dir: E2.clone().multiplyScalar(-1).addScaledVector(E1, .35).normalize()},
                  {p: restP(around(.2, .12)), A: .17, B: .16, s: .3}];
CONTACTS.forEach(c => { c.n = c.p.clone().normalize(); });
const _d = V(), _t = V();
function push3(p, ks, out) {     // the shift: tissue near each tool is pressed in and dragged along
  out.copy(p);
  CONTACTS.forEach((c, i) => {
    const k = ks[i]; if (k <= 0) return;
    _d.subVectors(p, c.p); const e = Math.exp(-_d.lengthSq() / (c.s * c.s)), dn = _d.dot(c.n);
    out.addScaledVector(c.n, -c.A * e * k);
    if (c.dir) out.addScaledVector(c.dir, c.B * e * k);
    else { _t.copy(_d).addScaledVector(c.n, -dn); out.addScaledVector(_t, c.B * e * k / c.s); }
  });
  return out;
}
let lastKs = '';
function deformBrain(ks) {
  const sig = ks.map(k => k.toFixed(4)).join(); if (sig === lastKs) return; lastKs = sig;
  const pos = brainGeo.attributes.position.array, p = V(), o = V();
  for (let i = 0; i < pos.length; i += 3) { p.set(basePos[i], basePos[i + 1], basePos[i + 2]); push3(p, ks, o); pos[i] = o.x; pos[i + 1] = o.y; pos[i + 2] = o.z; }
  brainGeo.attributes.position.needsUpdate = true; brainGeo.computeVertexNormals();
}
// Rings around the three features: rose follows the tissue (and stretches with it), teal stays where the scan put it.
const FEATS = [LES, FORK, SULC].map(d => {
  const c = restP(d), n = d.clone(), e1 = V().crossVectors(n, Y).normalize(), e2 = V().crossVectors(n, e1), pts = [];
  for (let i = 0; i <= 56; i++) { const a = 2 * PI * i / 56; pts.push(c.clone().addScaledVector(e1, .1 * Math.cos(a)).addScaledVector(e2, .1 * Math.sin(a)).addScaledVector(n, .045)); }
  const ghost = stroke(pts, C.teal, 3, {order: 5}), live = stroke(pts, C.rose, 3.5, {order: 6}); brainG.add(ghost, live);
  return {pts, ghost, live};
});
// The incision line around the flap (world space).
const INC = []; { const e1 = V().crossVectors(HOLE, X).normalize(), e2 = V().crossVectors(HOLE, e1);
  for (let i = 0; i <= 120; i++) { const a = PI / 2 + 2 * PI * i / 120, u = HOLE.clone().multiplyScalar(Math.cos(HOLE_A)).addScaledVector(e1, Math.sin(HOLE_A) * Math.cos(a)).addScaledVector(e2, Math.sin(HOLE_A) * Math.sin(a));
    INC.push(patient2.hd.localToWorld(V(u.x * HR.x * 1.006 + HC.x, u.y * HR.y * 1.006 + HC.y, u.z * HR.z * 1.006 + HC.z)).toArray()); } }
const incision = stroke(INC, 0xff4d5e, 3.5, {order: 4}); orSet.add(incision);

// ---------------------------------------------------------------- surgical tools (metres, tip at the origin, handle along +y)
function scissors() {            // Metzenbaum-style: two curved blades on a pivot screw, finger rings
  const g = new THREE.Group(), halves = [];
  for (const s of [1, -1]) {
    const h = new THREE.Group(); h.position.y = .05;
    const bs = new THREE.Shape(); bs.moveTo(-.0034, 0); bs.quadraticCurveTo(-.003, -.03, s * .0012 - .0005, -.05); bs.lineTo(s * .0012 + .0005, -.05);
    bs.quadraticCurveTo(.003, -.03, .0034, 0); bs.lineTo(-.0034, 0);
    const blade = mesh(new THREE.ExtrudeGeometry(bs, {depth: .0014, bevelEnabled: true, bevelThickness: .0004, bevelSize: .0004, bevelSegments: 2, curveSegments: 12}), metal);
    blade.position.z = s > 0 ? .0003 : -.0021;
    const shank = mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V(0, 0, 0), V(-s * .003, .035, 0), V(-s * .015, .07, 0)), 16, .0022, 8), metal);
    shank.position.z = blade.position.z + .0007;
    const ringM = mesh(new THREE.TorusGeometry(.0105, .0022, 10, 32), metal); ringM.position.set(-s * .02, .082, shank.position.z);
    h.add(blade, shank, ringM); g.add(h); halves.push({h, s});
  }
  const screw = mesh(new THREE.CylinderGeometry(.0032, .0032, .006, 16).rotateX(PI / 2), metal); screw.position.y = .05; g.add(screw);
  g.userData.halves = halves; return g;
}
function retractor() {           // a malleable brain spatula: a thin metal ribbon with a curled tip, on a round handle
  const g = new THREE.Group(), geo = new THREE.PlaneGeometry(.013, .17, 1, 48).translate(0, .085, 0), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, -.012 * Math.exp(-y / .012) + .02 * (y / .17) ** 2); }
  geo.computeVertexNormals();
  const handle = mesh(new THREE.CylinderGeometry(.0045, .0045, .1, 16), metal); handle.position.set(0, .22, .02);
  g.add(mesh(geo, std(0xe2e7ec, {metalness: 1, roughness: .18, side: THREE.DoubleSide})), handle); return g;
}
const tools = [retractor(), scissors()]; tools.forEach(t => orSet.add(t));
const TOOL_AXIS = [NW.clone().add(V(-.15, 0, -.95)).normalize(), NW.clone().add(V(.35, 0, .9)).normalize()];
const TOOL_ROLL = [1.2, -.4];
function placeTool(i, tip, ap) {
  const g = tools[i], ax = TOOL_AXIS[i];
  g.quaternion.setFromUnitVectors(Y, ax).premultiply(new THREE.Quaternion().setFromAxisAngle(ax, TOOL_ROLL[i]));
  g.position.copy(tip).addScaledVector(ax, .12 * (1 - ap)).addScaledVector(NW, .0015);
}

// ---------------------------------------------------------------- before / after (HUD)
const PS = 600, PX = 370, PY = -8;
const toPx = uv => [(uv[0] - .5) * PS, (uv[1] - .5) * PS, 0];
function hudPanel(x) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(PS, PS), scanMaterial(1, true)); m.position.set(x, PY, 0); m.renderOrder = 2;
  const edge = stroke(rectPts(PS, PS), C.quiet, 2, {depthTest: false, order: 3}); m.add(edge); m.userData.edge = edge; hud.add(m); return m;
}
const after = hudPanel(PX), before = hudPanel(-PX); before.renderOrder = 3;
const labBefore = textSprite('before', 26, '#9aa4b2'), labAfter = textSprite('after', 26, '#9aa4b2'); hud.add(labBefore, labAfter);
const hring = (uv, c, px) => stroke(circ(...toPx(uv).slice(0, 2), 26, 48), c, px, {depthTest: false, order: 6});
const ringsBefore = LMK.map(p => hring(p, C.rose, 3.5)); before.add(...ringsBefore);
const ghostsAfter = LMK.map(p => hring(p, C.teal, 2.5)); after.add(...ghostsAfter);
const ringsAfter = LMK.map(p => hring(p, C.rose, 3.5)); after.add(...ringsAfter);
const arrows = LMK.map(() => stroke([[0, 0, 0], [1, 0, 0]], C.amber, 3, {depthTest: false, order: 7})); after.add(...arrows);

// ---------------------------------------------------------------- camera path
const CAM_A = HW.clone().addScaledVector(NW, .8).add(V(.35, .05, .25)), CAM_B = HW.clone().addScaledVector(NW, .34).add(V(.12, 0, .1));
const CAM_C = HW.clone().addScaledVector(NW, .2).add(V(.07, 0, .04)), CAM_D = HW.clone().addScaledVector(NW, .2).add(V(.03, 0, -.05));
const KEYS = [
  [0, [3.35, 1.5, 2.75], [2.3, 1.2, .5]],
  [4.4, [3.05, 1.45, 2.25], [2.3, 1.22, .5]],
  [7.6, [1.9, 1.65, 4.4], [.3, 1.0, .3]],
  [11.0, [1.1, 1.7, 4.5], [-.6, 1.0, .1]],
  [13.6, [1.6, 1.75, 4.4], [-.3, 1.1, .4]],
  [15.8, [1.76, 1.46, .56], [1.6, 1.33, -1.0]],
  [19.59, [1.74, 1.45, .5], [1.6, 1.33, -1.0]],
  [19.6, [2.9, 2.5, 2.9], [-.3, 1.0, 0]],
  [22.4, [1.4, 2.3, 1.6], HEADW.toArray()],
  [24.0, CAM_A.toArray(), HW.toArray()],
  [26.6, CAM_B.toArray(), HW.toArray()],
  [29.0, CAM_C.toArray(), HW.toArray()],
  [DURATION, CAM_D.toArray(), HW.toArray()],
];
function cameraAt(t) {
  let i = 0; while (i < KEYS.length - 2 && t > KEYS[i + 1][0]) i++;
  const [t0, p0, g0] = KEYS[i], [t1, p1, g1] = KEYS[i + 1], k = prog(t, t0, t1);
  camera.position.set(lerp(p0[0], p1[0], k), lerp(p0[1], p1[1], k), lerp(p0[2], p1[2], k));
  camera.lookAt(lerp(g0[0], g1[0], k), lerp(g0[1], g1[1], k), lerp(g0[2], g1[2], k));
}

// ---------------------------------------------------------------- one frame
const OR_AT = 19.6;
function update(t) {
  cameraAt(t);
  const inOR = t >= OR_AT; mriSet.visible = !inOR; orSet.visible = inOR;
  veil.material.opacity = Math.max(win(t, 18.9, 19.45, 19.75, 20.5), prog(t, 33.3, 34.0, sm));

  if (!inOR) {
    // hurt -> walk to the scanner table -> sit -> lie down -> into the bore
    let P = hurtPose(t);
    P = mixPose(P, walkPose(t), prog(t, 4.3, 4.9, sm));
    P = mixPose(P, STAND_END, prog(t, 7.3, 8.0, sm));
    P = mixPose(P, SIT, prog(t, 8.0, 9.2));
    P = mixPose(P, LIE, prog(t, 9.6, 11.2));
    const slide = lerp(0, -1.5, prog(t, 11.6, 13.4)); tableTop.position.x = slide; P.p[0] += slide;
    patient.pose(P);
    scene.updateMatrixWorld();
    patient.hd.localToWorld(pain.position.set(.05, .14, .06));
    pain.material.opacity = (.35 + .3 * Math.abs(Math.sin(t * 4.2))) * win(t, .4, 1.0, 4.6, 5.6);
    const scanning = win(t, 13.8, 14.0, 15.9, 16.2);
    mri.userData.glow.material.opacity = .25 + .75 * scanning * (.6 + .4 * Math.sin(t * 14));
    const u = screen.material.uniforms;
    u.reveal.value = prog(t, 13.9, 16.0, lin); u.lineA.value = win(t, 13.8, 13.95, 15.9, 16.1);
    u.lesion.value = prog(t, 16.0, 16.6); u.ring.value = prog(t, 16.3, 16.9) * (.75 + .25 * Math.sin(t * 6));
    u.flick.value = .35 + .65 * prog(t, 12.6, 13.0, lin); key.intensity = 2.4; lampLight.intensity = 0;
  } else {
    // theatre: lamp on, surgeons at the head, incision, the flap lifts, tools go in and the brain moves
    // the surgeons turn see-through for the close-up, so their hands never hide the brain or the instruments
    docs.forEach((d, i) => { d.pose(docPose(i ? -1 : 1, t)); alpha(d.g, 1 - .75 * prog(t, 22.6, 23.6)); });
    lamp.position.y = lerp(2.9, 2.05, prog(t, 19.8, 21.4, outc));
    key.intensity = lerp(2.4, 1.0, prog(t, 19.6, 21)); lampLight.intensity = 3.2 * prog(t, 20.4, 21.6);
    scene.updateMatrixWorld();
    lamp.localToWorld(lampLight.position.set(0, -.05, 0)); lampLight.target.position.copy(HW);
    setPts(incision, part(INC, prog(t, 22.8, 24.2))); alpha(incision, 1 - prog(t, 25.8, 26.4));
    patient2.flap.quaternion.setFromAxisAngle(patient2.flapAxis, -2.3 * prog(t, 24.5, 25.9)); alpha(patient2.flap, 1 - prog(t, 25.6, 26.2));
    const ap = prog(t, 27.2, 28.6, outc), k1 = prog(t, 28.6, 31.4), k2 = prog(t, 29.0, 31.8);
    deformBrain([k1, k2]);
    brainG.updateMatrixWorld(true);
    const o = V();
    CONTACTS.forEach((c, i) => { push3(c.p, [k1, k2], o); placeTool(i, brainG.localToWorld(o.clone()), ap); alpha(tools[i], prog(t, 26.9, 27.5)); });
    tools[1].userData.halves.forEach(({h, s}) => { h.rotation.z = s * (.06 + .14 * (.5 + .5 * Math.sin(t * 4.5)) * prog(t, 28.4, 29.0)); });
    FEATS.forEach(f => {
      setPts(f.live, f.pts.map(p => push3(p, [k1, k2], V()).toArray()));
      alpha(f.live, prog(t, 26.4, 27.0)); alpha(f.ghost, prog(t, 28.2, 28.8) * .95);
    });
  }

  // before / after
  const on = t > 33.9; before.visible = after.visible = on; labBefore.visible = labAfter.visible = on;
  if (on) {
    const slide = prog(t, 37.6, 39.0), fade = prog(t, 39.2, 40.6), centre = -PX * prog(t, 39.6, 41.0, sm);
    const flick = fade > 0 && fade < 1 ? .7 + .3 * Math.sin(t * 47) : 1;
    before.position.x = -PX + 2 * PX * slide + centre; after.position.x = PX + centre;
    for (const [g, d] of [[before, 0], [after, .25]]) setPts(g.userData.edge, part(rectPts(PS, PS), prog(t, 34.0 + d, 34.8 + d, outc)));
    const ub = before.material.uniforms, ua = after.material.uniforms;
    ub.opacity.value = prog(t, 34.2, 35.0) * (1 - .5 * slide) * (1 - fade); ub.flick.value = flick; ub.lesion.value = 1;
    ub.tint.value.set(C.teal); ub.tintK.value = .55 * slide + .45 * fade; ub.frameA.value = 0;
    ua.opacity.value = prog(t, 34.45, 35.25); ua.lesion.value = 1; ua.frameA.value = 0;
    const wk = prog(t, 35.4, 36.9); ua.warp.value = wk;
    before.userData.edge.material.opacity = 1 - slide;
    ringsBefore.forEach(r => { r.material.opacity = prog(t, 35.0, 35.4) * (1 - fade); r.visible = r.material.opacity > 0; });
    LMK.forEach((p, i) => {
      ghostsAfter[i].material.opacity = prog(t, 35.2, 35.6) * .95; ghostsAfter[i].visible = t > 35.2;
      const w = warped(p, wk); setPts(ringsAfter[i], circ(...toPx(w).slice(0, 2), 26, 48));
      ringsAfter[i].material.opacity = prog(t, 35.2, 35.6); ringsAfter[i].visible = t > 35.2;
      const a = toPx(p), b = toPx(warped(p, 1)); setPts(arrows[i], part([a, b], prog(t, 36.9 + i * .12, 37.4 + i * .12)));
    });
    labBefore.position.set(before.position.x, PY + PS / 2 + 26, 0); labAfter.position.set(after.position.x, PY + PS / 2 + 26, 0);
    labBefore.material.opacity = win(t, 34.4, 35.0, 37.3, 37.8); labAfter.material.opacity = win(t, 34.6, 35.2, 37.3, 37.8);
  }
}

function render() {
  renderer.clear(); renderer.render(scene, camera); renderer.clearDepth(); renderer.render(hud, hudCam);
}
window.DURATION = DURATION;
window.frame = t => { update(t); render(); return renderer.domElement.toDataURL('image/png'); };
window.show = t => { update(t); render(); };
window.ready = false;
new THREE.TextureLoader().load('mri-slice.png', tex => {
  tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = 8; scanMats.forEach(m => { m.uniforms.map.value = tex; });
  document.fonts.ready.then(() => { window.show(0); window.openingReady = true; if (!window.__board) window.ready = true; });
}, undefined, e => { window.__error = 'mri-slice.png: ' + e; });

// For the storyboard page (board.js), which stages preview stills for the rest of the film in this style.
export {scene, camera, hud, renderer, update, render, mriSet, orSet, floor, wall, patient2, brainG, HW, NW, HEADW, docs, lamp, lampLight,
  key, veil, note, textSprite, stroke, V, tools, FEATS, alpha, prog, win, sm, io, outc, cameraAt};
