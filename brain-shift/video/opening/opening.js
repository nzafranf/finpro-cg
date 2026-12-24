// Opening of the video: why brain shift matters. An illustration, not patient data.
// Story from Zafran's sketch frames (assets/sketches, 011 -> 000): a man is hurt, lies down in the MRI,
// the scan maps his brain and the surgery area, surgery begins, the tools push the brain, and by the end
// the scan no longer matches the brain.
// Every frame is a pure function of time t (seconds): window.frame(t) draws it and returns a PNG.
import * as THREE from 'three';
import {Line2} from 'three/addons/lines/Line2.js';
import {LineMaterial} from 'three/addons/lines/LineMaterial.js';
import {LineGeometry} from 'three/addons/lines/LineGeometry.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';

const S = +(new URLSearchParams(location.search).get('scale') || 1);
const W = 1920, H = 1080, DURATION = 36;
const C = {bg: 0x05080d, ink: 0xeef2f6, quiet: 0x7d8799, dim: 0x3a4656, amber: 0xffb23e,
           teal: 0x22d3c5, rose: 0xff6b8a, pink: 0xe6a3a0};
const PI = Math.PI;

// ---------------------------------------------------------------- small helpers
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const io = x => { x = clamp(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const sm = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const outc = x => { x = clamp(x); return 1 - Math.pow(1 - x, 3); };
const prog = (t, a, b, f = io) => f((t - a) / (b - a));
const win = (t, a, b, c, d) => prog(t, a, b, sm) * (1 - prog(t, c, d, sm));
const lerp = (a, b, k) => a + (b - a) * k;
const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
function rng(seed) {
  return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const flat = pts => { const a = []; for (const p of pts) p.isVector3 ? a.push(p.x, p.y, p.z) : a.push(p[0], p[1], p[2] || 0); return a; };
const circ = (cx, cy, r, n = 64, a0 = 0, a1 = 2 * PI, rx = r) => {
  const p = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; p.push([cx + rx * Math.cos(a), cy + r * Math.sin(a), 0]); } return p;
};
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
  const l = new Line2(g, m); l.renderOrder = o.order ?? 2; l.frustumCulled = false;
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
    if (!o.material) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (m.userData.base === undefined) m.userData.base = m.opacity;
      m.opacity = m.userData.base * a; m.transparent = true;
    }
  });
  obj.visible = a > 0.003 && !obj.userData.empty;
}

// ---------------------------------------------------------------- renderer, scene, HUD
const renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
renderer.setPixelRatio(1); renderer.setSize(W * S, H * S); renderer.autoClear = false;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene(); scene.background = new THREE.Color(C.bg);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const camera = new THREE.PerspectiveCamera(35, W / H, 0.01, 60);
scene.add(new THREE.HemisphereLight(0xc4d6ff, 0x0b0f14, 0.9));
const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(2.5, 4, 3); scene.add(key);
const rim = new THREE.DirectionalLight(0x22d3c5, 0.0); rim.position.set(-3, 1.5, -2.5); scene.add(rim);
const lampLight = new THREE.SpotLight(0xfff1dc, 0, 9, 0.55, 0.7, 0); scene.add(lampLight, lampLight.target);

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

// ---------------------------------------------------------------- the 2D brain (scan panel, before/after)
// Side view, unit width 2. Front is +x. Returns polylines of [x, y].
function brainLines(seed = 11) {
  const R = rng(seed), L = [];
  const out = [];
  for (let i = 0; i <= 240; i++) {               // starts at the bottom so a top-down reveal stays in one piece
    const a = -PI / 2 + i / 240 * 2 * PI, top = Math.sin(a) > -0.05;
    let x = Math.cos(a), y = Math.sin(a) * (top ? .72 : .5);
    if (!top && x < -0.2) y -= .1 * Math.sin((x + .2) / .8 * PI) * -1;   // fuller at the back, over the cerebellum
    const b = top ? .022 * Math.sin(a * 23) + .012 * Math.sin(a * 37 + 1) : .01 * Math.sin(a * 17);
    out.push([x * (1 + b), y * (1 + 1.4 * b)]);
  }
  L.push(out);
  for (let k = 0; k < 24; k++) {                  // sulci running in from the top edge
    const a = .2 + (PI - .4) * k / 23 + (R() - .5) * .08, len = .16 + R() * .3, ph = R() * 6;
    const x0 = Math.cos(a) * .97, y0 = Math.sin(a) * .7;
    let nx = -Math.cos(a), ny = -Math.sin(a) * 1.3; const nl = Math.hypot(nx, ny); nx /= nl; ny /= nl;
    const p = []; for (let j = 0; j <= 14; j++) { const s = j / 14 * len, w = .035 * Math.sin(j * .9 + ph) * (j / 14); p.push([x0 + nx * s - ny * w, y0 + ny * s + nx * w]); }
    L.push(p);
  }
  const sylv = []; for (let j = 0; j <= 30; j++) { const u = j / 30; sylv.push([.62 - .78 * u, -.22 + .26 * u + .03 * Math.sin(u * 9)]); } L.push(sylv);
  for (let k = 0; k < 6; k++) {                   // folds in the temporal lobe
    const cx = .45 - k * .16, p = []; for (let j = 0; j <= 10; j++) { const u = j / 10; p.push([cx + .05 * Math.sin(u * 5 + k), -.27 - .16 * u]); } L.push(p);
  }
  for (let k = 0; k < 4; k++) L.push(circ(-.58, -.4, .1 + k * .045, 24, PI * 1.05, PI * 1.95, .2 + k * .06).map(p => [p[0], p[1]]));  // cerebellum
  const stem = []; for (let j = 0; j <= 12; j++) { const u = j / 12; stem.push([-.18 + .05 * u, -.42 - .3 * u]); } L.push(stem);
  return L;
}
const BRAIN = brainLines();
const CUT = [.42, .44];                            // the surgery area, in brain units
const MARKS = [[.3, .24], [.58, .12], [.06, .44], [-.46, .16]];
function shift2D(p, k) {                           // the brain sinks in under the opening and spreads sideways
  const u = [CUT[0] / Math.hypot(...CUT), CUT[1] / Math.hypot(...CUT)];
  const dx = p[0] - CUT[0], dy = p[1] - CUT[1], s = .5, e = Math.exp(-(dx * dx + dy * dy) / (s * s));
  const along = dx * u[0] + dy * u[1], tx = dx - along * u[0], ty = dy - along * u[1];
  const g = Math.exp(-(p[0] * p[0] + p[1] * p[1]) / 1.2);
  return [p[0] + k * (-.2 * e * u[0] + .16 * tx / s * e - .03 * g), p[1] + k * (-.2 * e * u[1] + .16 * ty / s * e - .05 * g)];
}
function clipAbove(pts, ys) {                      // the part of a polyline above y = ys (the scan line)
  const runs = []; let cur = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], inside = p[1] >= ys;
    if (i > 0) { const a = pts[i - 1]; if ((a[1] >= ys) !== inside) { const f = (ys - a[1]) / (p[1] - a[1]), m = [lerp(a[0], p[0], f), ys];
      cur.push(m); if (!inside) { runs.push(cur); cur = []; } else cur = [m]; } }
    if (inside) cur.push(p);
  }
  if (cur.length > 1) runs.push(cur);
  return runs.filter(r => r.length > 1);
}
// A group of brain strokes that can be revealed, shifted, recoloured. sc: units per brain unit.
class Brain2D {
  constructor(sc, px, color, z = 0) {
    this.g = new THREE.Group(); this.sc = sc; this.z = z;
    this.lines = BRAIN.map(() => [stroke([[0, 0], [1, 0]], color, px), stroke([[0, 0], [1, 0]], color, px)]);
    for (const pair of this.lines) this.g.add(...pair);
  }
  update(k = 0, ys = 9) {
    BRAIN.forEach((pts, i) => {
      const moved = pts.map(p => shift2D(p, k));
      const runs = ys > 1 ? [moved] : clipAbove(moved, ys);
      this.lines[i].forEach((l, j) => setPts(l, runs[j] ? runs[j].map(p => [p[0] * this.sc, p[1] * this.sc, this.z]) : []));
    });
  }
  color(c) { for (const pair of this.lines) for (const l of pair) l.material.color.copy(c); }
}

// ---------------------------------------------------------------- stick figure
const dir = a => [-Math.sin(a), Math.cos(a)];
const LIMB = {t: .5, n: .05, r: .2, u: .28, f: .26, th: .38, sh: .38};
class Figure {
  constructor(color = C.ink, px = 6) {
    this.g = new THREE.Group(); this.pivot = [0, 0];
    const s = () => stroke([[0, 0], [0, 1]], color, px);
    this.head = s(); this.body = s(); this.arms = [s(), s()]; this.legs = [s(), s()];
    this.g.add(this.head, this.body, ...this.arms, ...this.legs);
  }
  update(p) {
    const add = (a, ang, len) => { const d = dir(ang); return [a[0] + d[0] * len, a[1] + d[1] * len]; };
    const P = [p.x - this.pivot[0], p.y - this.pivot[1]], N = add(P, p.torso, LIMB.t), Hc = add(N, p.torso + p.head, LIMB.n + LIMB.r);
    setPts(this.head, circ(Hc[0], Hc[1], LIMB.r, 72)); setPts(this.body, [P, N]);
    const e1 = add(N, p.aLu, LIMB.u), e2 = add(N, p.aRu, LIMB.u), k1 = add(P, p.lLu, LIMB.th), k2 = add(P, p.lRu, LIMB.th);
    setPts(this.arms[0], [N, e1, add(e1, p.aLf, LIMB.f)]); setPts(this.arms[1], [N, e2, add(e2, p.aRf, LIMB.f)]);
    setPts(this.legs[0], [P, k1, add(k1, p.lLf, LIMB.sh)]); setPts(this.legs[1], [P, k2, add(k2, p.lRf, LIMB.sh)]);
    this.headC = Hc; this.crownDir = p.torso + p.head;
  }
}
// Angles: 0 points up, positive turns left. Right-side limbs use the negative range so they never swing across the body.
const STAND = {x: .9, y: .76, torso: 0, head: 0, aLu: PI - .42, aLf: PI - .22, aRu: -PI + .42, aRf: -PI + .22, lLu: PI - .2, lLf: PI - .1, lRu: -PI + .2, lRf: -PI + .1};
const HURT = {...STAND, torso: .06, head: -.2, aLu: .95, aLf: -.35, aRu: -.95, aRf: .35, lLu: PI - .26, lLf: PI - .13};
const SIT = {x: .55, y: .84, torso: .14, head: -.1, aLu: PI - .5, aLf: PI - .3, aRu: -PI - .28, aRf: -PI - .12, lLu: 1.5 * PI - .06, lLf: PI + .04, lRu: -.5 * PI - .02, lRf: -PI + .08};
const LIE = {x: .25, y: .86, torso: .5 * PI, head: 0, aLu: 1.5 * PI - .12, aLf: 1.5 * PI - .05, aRu: -.5 * PI - .18, aRf: -.5 * PI - .06, lLu: 1.5 * PI, lLf: 1.5 * PI + .02, lRu: -.5 * PI + .03, lRf: -.5 * PI};
const mix = (a, b, k) => { const o = {}; for (const n in a) o[n] = lerp(a[n], b[n], k); return o; };

// ---------------------------------------------------------------- the world
const BED_TOP = .78, PIVOT_Y = .84;
const figure = new Figure(C.ink, 6); figure.pivot = [0, PIVOT_Y]; scene.add(figure.g);

// S1 props: the corner of a room, a speech bubble, pain marks
const room = new THREE.Group(); scene.add(room);
{
  const Cn = V(.9, 0, -2.0), d1 = V(-.7071, 0, .7071), d2 = V(.7071, 0, .7071);
  for (const d of [d1, d2]) room.add(stroke([Cn, Cn.clone().addScaledVector(d, 5)], C.quiet, 2, {opacity: .55}));
  room.add(stroke([Cn, V(.9, 3.2, -2.0)], C.quiet, 2, {opacity: .55}));
}
const bubble = new THREE.Group(); scene.add(bubble);
const BUB = (() => { const p = []; for (let i = 0; i <= 80; i++) { const a = i / 80 * 2 * PI, c = Math.cos(a), s = Math.sin(a);
  p.push([.36 + .25 * Math.sign(c) * Math.pow(Math.abs(c), .6), 1.92 + .13 * Math.sign(s) * Math.pow(Math.abs(s), .6), .05]); } return p; })();
const bubLine = stroke(BUB, C.ink, 4), bubTail = stroke([[.46, 1.79, .05], [.58, 1.66, .05], [.55, 1.8, .05]], C.ink, 4);
const bubWaves = [0, 1].map(j => stroke(Array.from({length: 25}, (_, i) => [.2 + i * .013, 1.96 - j * .08 + .012 * Math.sin(i * .9), .05]), C.ink, 3));
bubble.add(bubLine, bubTail, ...bubWaves);
const bolts = new THREE.Group(); scene.add(bolts);
const bolt = (x, y, s) => stroke([[x, y], [x - .05 * s, y - .09 * s], [x + .03 * s, y - .1 * s], [x - .03 * s, y - .2 * s]].map(p => [p[0], p[1], .05]), C.amber, 6);
bolts.add(bolt(1.27, 1.98, 1), bolt(1.4, 1.83, .8));
const vein = new THREE.Group(); scene.add(vein);
for (let k = 0; k < 4; k++) { const a = k * PI / 2 + PI / 4; vein.add(stroke(circ(Math.cos(a) * .055, Math.sin(a) * .055, .035, 12, a + PI * .75, a + PI * 1.25).map(p => [p[0], p[1], .06]), C.rose, 4)); }

// The table that becomes the MRI bed
const bed = new THREE.Group(); scene.add(bed);
{
  const mat = new THREE.MeshStandardMaterial({color: 0x1a2330, roughness: .75, metalness: .1});
  const top = new THREE.Mesh(new THREE.BoxGeometry(2.0, .08, .7), mat); top.position.set(-.2, BED_TOP - .04, 0);
  const foot = new THREE.Mesh(new THREE.BoxGeometry(.4, BED_TOP - .08, .4), mat); foot.position.set(.3, (BED_TOP - .08) / 2, 0);
  bed.add(top, foot);
  for (const m of [top, foot]) { const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({color: 0x5a6878, transparent: true})); e.position.copy(m.position); bed.add(e); }
}

// The MRI scanner: a ring around the x axis, opening towards the bed
const mri = new THREE.Group(); scene.add(mri);
{
  const prof = []; const ri = .42, ro = 1.0, d = .45, rr = .08;
  const corner = (cx, cy, a0) => { for (let i = 0; i <= 6; i++) { const a = a0 + i / 6 * PI / 2; prof.push(new THREE.Vector2(cx + rr * Math.cos(a), cy + rr * Math.sin(a))); } };
  corner(ri + rr, -d + rr, PI); corner(ro - rr, -d + rr, 1.5 * PI); corner(ro - rr, d - rr, 0); corner(ri + rr, d - rr, .5 * PI); prof.push(prof[0].clone());
  const shell = new THREE.Mesh(new THREE.LatheGeometry(prof, 96), new THREE.MeshStandardMaterial({color: 0xd5dbe3, roughness: .35, metalness: 0, envMapIntensity: .7}));
  shell.rotation.z = -PI / 2; mri.add(shell);
  const glow = new THREE.Mesh(new THREE.TorusGeometry(ri + .01, .012, 12, 128), new THREE.MeshBasicMaterial({color: C.teal, transparent: true}));
  glow.rotation.y = PI / 2; glow.position.x = d + .005; mri.add(glow); mri.userData.glow = glow;
  mri.position.set(-1.75, 1.0, 0);
}

// The scan screen floating beside the scanner (S3)
const panel = new THREE.Group(); scene.add(panel);
const PW = 1.7, PH = 1.05;
panel.add(new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), new THREE.MeshBasicMaterial({color: 0x0a1019, transparent: true, opacity: .94, depthWrite: false})));
const frame = (w, h, z = 0) => [[-w / 2, h / 2, z], [w / 2, h / 2, z], [w / 2, -h / 2, z], [-w / 2, -h / 2, z], [-w / 2, h / 2, z]];
const panelEdge = stroke(frame(PW, PH, .002), C.quiet, 3); panel.add(panelEdge);
const scanBrain = new Brain2D(.6, 3, C.pink, .004); scanBrain.g.position.set(0, .02, 0); panel.add(scanBrain.g);
const scanLine = stroke([[-PW / 2, 0, .006], [PW / 2, 0, .006]], C.rose, 4); panel.add(scanLine);
const hatch = new THREE.Group(); panel.add(hatch);
for (let k = 0; k < 5; k++) { const x = CUT[0] * .6 - .07 + k * .03, y = CUT[1] * .6 + .02; hatch.add(stroke([[x, y + .05, .007], [x + .04, y - .03, .007]], C.teal, 4)); }
const ARROW = [[-.25, .5, .007], [.12, .32, .007]];
const arrow = stroke(ARROW, C.teal, 4), arrowHead = stroke([[.07, .37, .007], [.12, .32, .007], [.06, .3, .007]], C.teal, 4);
hatch.add(arrow, arrowHead);
const CHECK = [[.58, -.36, .007], [.63, -.41, .007], [.73, -.29, .007]];
const check = stroke(CHECK, C.teal, 5); panel.add(check);
const leaders = [stroke([[0, 0], [1, 1]], C.quiet, 2, {opacity: .7}), stroke([[0, 0], [1, 1]], C.quiet, 2, {opacity: .7})];
scene.add(...leaders);

// The operating room (S4): lamp, light cone, two surgeons
const lamp = new THREE.Group(); scene.add(lamp);
{
  const dish = new THREE.Mesh(new THREE.LatheGeometry([0, .3, .46, .5].map((r, i) => new THREE.Vector2(r, [.24, .17, .05, 0][i])), 64),
    new THREE.MeshStandardMaterial({color: 0xc9d0d8, roughness: .4, metalness: .3, side: THREE.DoubleSide}));
  const disc = new THREE.Mesh(new THREE.CircleGeometry(.42, 64), new THREE.MeshBasicMaterial({color: 0xfff6e6, transparent: true}));
  disc.rotation.x = PI / 2; disc.position.y = .02;
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, 3, 12), new THREE.MeshStandardMaterial({color: 0x8a96a3, roughness: .5}));
  arm.position.y = 1.7;
  const cone = new THREE.Mesh(new THREE.ConeGeometry(.75, 1.5, 64, 1, true), new THREE.MeshBasicMaterial({color: 0xfff1d6, transparent: true, opacity: .07,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide}));
  cone.position.y = -.75;
  lamp.add(dish, disc, arm, cone);
}
function surgeon() {
  const g = new THREE.Group();
  g.add(stroke(circ(0, 1.62, .2, 72), C.ink, 6));
  g.add(stroke(circ(0, 1.0, .4, 48, 0, PI, .3), C.ink, 6));
  return g;
}
const docs = [surgeon(), surgeon()]; docs[0].position.set(-.4, 0, .95); docs[1].position.set(-.4, 0, -.95); scene.add(...docs);

// The exposed brain on the head and the 2D tools (end of S4), drawn in the figure's plane
const cap = new THREE.Group(); figure.g.add(cap);
const capLine = stroke([[0, 0], [1, 0]], C.pink, 5), capCurls = [0, 1, 2].map(() => stroke([[0, 0], [1, 0]], C.pink, 3));
cap.add(capLine, ...capCurls);
const tools2D = new THREE.Group(); figure.g.add(tools2D);
const scis = [stroke([[0, 0], [1, 0]], 0xa7b0bb, 4), stroke([[0, 0], [1, 0]], 0xa7b0bb, 4), stroke([[0, 0], [1, 0]], 0xa7b0bb, 3), stroke([[0, 0], [1, 0]], 0xa7b0bb, 3)];
const retr = stroke([[0, 0], [1, 0]], 0xa7b0bb, 5);
tools2D.add(...scis, retr);

// The 3D brain for the close-up (S5). Built on a sphere whose poles point front and back.
const brain3 = new THREE.Group(); scene.add(brain3);
const HEAD = V(-.5, PIVOT_Y, -.02);                 // where the lying figure's head ends up (LIE pose, laid flat)
brain3.position.copy(HEAD).add(V(0, .05, 0)); brain3.scale.setScalar(.2); brain3.rotation.y = 0;
const brainGeo = new THREE.SphereGeometry(1, 260, 170); brainGeo.rotateZ(PI / 2);
const basePos = brainGeo.attributes.position.array.slice();
function brainPoint(x, y, z) {
  let X = x * 1.25, Y = y * (y < 0 ? .62 : .95), Z = z;
  const fiss = .14 * Math.exp(-(z * z) / .004) * clamp(y * 2.5 + .2);
  const g = Math.sin(6.2 * X + 1.8 * Math.sin(3.9 * Z + .4) + 1.3 * Math.sin(4.7 * Y)) * Math.cos(5.8 * Z + 1.6 * Math.sin(4.3 * X + 1.1) + .9 * Math.sin(3.1 * Y));
  const k = 1 - .06 * Math.exp(-(g * g) / .035) - fiss;
  return [X * k, Y * k, Z * k];
}
for (let i = 0; i < basePos.length; i += 3) { const p = brainPoint(basePos[i], basePos[i + 1], basePos[i + 2]); basePos[i] = p[0]; basePos[i + 1] = p[1]; basePos[i + 2] = p[2]; }
brainGeo.attributes.position.array.set(basePos); brainGeo.computeVertexNormals();
const brainMat = new THREE.MeshPhysicalMaterial({color: 0xe0a19c, roughness: .42, metalness: 0, clearcoat: .45, clearcoatRoughness: .3,
  sheen: .5, sheenColor: new THREE.Color(0xffc6bd), envMapIntensity: .45, transparent: true});
const brainMesh = new THREE.Mesh(brainGeo, brainMat); brain3.add(brainMesh);
const onSurface = d => { d = d.clone().normalize(); const p = brainPoint(d.x, d.y, d.z); return V(...p); };
const CONTACTS = [V(.38, .85, .3), V(-.3, .9, -.26)].map(d => { const p = onSurface(d); return {p, n: p.clone().normalize(), A: .17, B: .15, s: .42}; });
const _d = V(0, 0, 0), _t = V(0, 0, 0);
function push3(p, ks, out) {
  out.copy(p);
  CONTACTS.forEach((c, i) => {
    const k = ks[i]; if (k <= 0) return;
    _d.subVectors(p, c.p); const e = Math.exp(-_d.lengthSq() / (c.s * c.s)); const dn = _d.dot(c.n);
    _t.copy(_d).addScaledVector(c.n, -dn);
    out.addScaledVector(c.n, -c.A * e * k).addScaledVector(_t, c.B * e * k / c.s);
  });
  return out;
}
let lastKs = '';
function deformBrain(ks) {
  const sig = ks.map(k => k.toFixed(4)).join(); if (sig === lastKs) return; lastKs = sig;
  const pos = brainGeo.attributes.position.array, p = V(0, 0, 0), o = V(0, 0, 0);
  for (let i = 0; i < pos.length; i += 3) { p.set(basePos[i], basePos[i + 1], basePos[i + 2]); push3(p, ks, o); pos[i] = o.x; pos[i + 1] = o.y; pos[i + 2] = o.z; }
  brainGeo.attributes.position.needsUpdate = true; brainGeo.computeVertexNormals();
}
// Landmarks on the surface: where they are now (rose) and where the scan put them (grey ghosts)
const MARK3 = [V(.6, .75, .12), V(.18, .9, .45), V(.02, .92, .4), V(-.72, .62, .2), V(-.15, .93, -.5)].map(onSurface);
const ringGeo = new THREE.TorusGeometry(.075, .011, 10, 56);
const rings = MARK3.map(() => new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({color: C.rose, transparent: true})));
const ghosts = MARK3.map(() => new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({color: 0x9aa4b2, transparent: true, opacity: .8})));
const Z = V(0, 0, 1);
MARK3.forEach((p, i) => { const n = p.clone().normalize(); ghosts[i].position.copy(p).addScaledVector(n, .015); ghosts[i].quaternion.setFromUnitVectors(Z, n); });
brain3.add(...rings, ...ghosts);
// Surgical tools: a retractor and scissors, in brain units
const metal = new THREE.MeshStandardMaterial({color: 0xd6dce3, metalness: 1, roughness: .22, transparent: true});
function retractor() {
  const g = new THREE.Group();
  const blade = new THREE.Mesh(new THREE.BoxGeometry(.2, .95, .035), metal); blade.position.y = .475;
  const lip = new THREE.Mesh(new THREE.BoxGeometry(.2, .035, .16), metal); lip.position.set(0, .02, .06);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .8, 16), metal); handle.rotation.x = PI / 2; handle.position.set(0, .95, -.38);
  g.add(blade, lip, handle); return g;
}
function scissors() {
  const g = new THREE.Group(); g.userData.blades = [];
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    const b = new THREE.Mesh(new THREE.BoxGeometry(.045, .9, .02), metal); b.position.y = .45;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.1, .018, 10, 40), metal); ring.position.set(s * .1, 1.0, 0);
    arm.add(b, ring); g.add(arm); g.userData.blades.push(arm);
  }
  return g;
}
const tool1 = retractor(), tool2 = scissors(); brain3.add(tool1, tool2);
function placeTool(tool, c, approach, k, tilt) {
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), c.n);
  q.multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), tilt));
  tool.quaternion.copy(q);
  tool.position.copy(c.p).addScaledVector(c.n, lerp(1.3, .015, approach) - c.A * k);
}

// ---------------------------------------------------------------- the before / after panels (S6, in the HUD)
const PANEL6 = {w: 800, h: 540, x: 455, y: -20, sc: 300};
function panel2D(cx) {
  const g = new THREE.Group(); g.position.set(cx, PANEL6.y, 0);
  g.add(Object.assign(new THREE.Mesh(new THREE.PlaneGeometry(PANEL6.w, PANEL6.h), new THREE.MeshBasicMaterial({color: 0x0a1019, transparent: true, depthTest: false})), {renderOrder: 2}));
  const edge = stroke(frame(PANEL6.w, PANEL6.h), C.quiet, 3, {depthTest: false, order: 3}); g.add(edge); g.userData.edge = edge;
  const b = new Brain2D(PANEL6.sc, 3, C.pink); b.g.traverse(o => { if (o.material) { o.material.depthTest = false; o.renderOrder = 4; } }); g.add(b.g); g.userData.brain = b;
  hud.add(g); return g;
}
const before = panel2D(-PANEL6.x), after = panel2D(PANEL6.x);
const labBefore = textSprite('before', 30, '#9aa4b2'), labAfter = textSprite('after', 30, '#9aa4b2');
labBefore.position.set(-PANEL6.x, PANEL6.y + PANEL6.h / 2 + 34, 0); labAfter.position.set(PANEL6.x, PANEL6.y + PANEL6.h / 2 + 34, 0);
hud.add(labBefore, labAfter);
const hatch6 = new THREE.Group(); before.add(hatch6);
for (let k = 0; k < 5; k++) { const x = CUT[0] * PANEL6.sc - 22 + k * 10, y = CUT[1] * PANEL6.sc + 8; hatch6.add(stroke([[x, y + 16], [x + 12, y - 10]], C.teal, 4, {depthTest: false, order: 5})); }
const mk = (p, c, px) => stroke(circ(p[0] * PANEL6.sc, p[1] * PANEL6.sc, 17, 40), c, px, {depthTest: false, order: 6});
const ringsBefore = MARKS.map(p => mk(p, C.rose, 4)); before.add(...ringsBefore);
const ghostsAfter = MARKS.map(p => mk(p, 0x6f7a89, 2)); after.add(...ghostsAfter);
const ringsAfter = MARKS.map(p => mk(shift2D(p, 1), C.rose, 4)); after.add(...ringsAfter);
const drift = MARKS.map(p => { const a = p.map(v => v * PANEL6.sc), b = shift2D(p, 1).map(v => v * PANEL6.sc);
  return {a, b, line: stroke([a, b], C.amber, 3, {depthTest: false, order: 7})}; });
after.add(...drift.map(d => d.line));

// ---------------------------------------------------------------- camera path
const KEYS = [
  [0, [1.45, 1.5, 3.3], [.9, 1.3, 0]],
  [4.4, [1.2, 1.45, 2.6], [.9, 1.32, 0]],
  [6.6, [.7, 1.5, 5.3], [.15, 1.0, 0]],
  [9.4, [.9, 1.55, 5.4], [-.1, 1.0, 0]],
  [11.8, [2.6, 1.85, 5.0], [-.35, 1.25, 0]],
  [16.4, [2.4, 1.8, 4.7], [-.3, 1.25, 0]],
  [20.0, [3.3, 3.0, .35], [-.4, .85, 0]],
  [21.6, [2.7, 2.6, .3], [-.45, .85, 0]],
  [23.4, [HEAD.x + .66, HEAD.y + 1.0, .24], [HEAD.x, HEAD.y + .04, 0]],
  [28.4, [HEAD.x + .32, HEAD.y + .98, .72], [HEAD.x, HEAD.y + .04, 0]],
  [DURATION, [HEAD.x + .3, HEAD.y + 1.0, .78], [HEAD.x, HEAD.y + .04, 0]],
];
function cameraAt(t) {
  let i = 0; while (i < KEYS.length - 2 && t > KEYS[i + 1][0]) i++;
  const [t0, p0, g0] = KEYS[i], [t1, p1, g1] = KEYS[i + 1], k = prog(t, t0, t1);
  camera.position.set(lerp(p0[0], p1[0], k), lerp(p0[1], p1[1], k), lerp(p0[2], p1[2], k));
  camera.lookAt(lerp(g0[0], g1[0], k), lerp(g0[1], g1[1], k), lerp(g0[2], g1[2], k));
}
// Panel placement is fixed to the camera at 11.8 s, so it faces the viewer during the scan.
panel.position.set(.98, 1.92, -.46);
panel.lookAt(2.6, 1.85, 5.0);

// ---------------------------------------------------------------- one frame
function update(t) {
  cameraAt(t);

  // S1 -> S2: hurt, stand, sit, lie
  const wob = Math.sin(t * 5.2) * .05 * (1 - prog(t, 4.0, 5.2));
  let pose = {...HURT, torso: HURT.torso + wob, head: HURT.head - wob * 1.5};
  pose = mix(pose, STAND, prog(t, 4.4, 5.8));
  pose = mix(pose, SIT, prog(t, 6.2, 7.8));
  pose = mix(pose, LIE, prog(t, 8.0, 9.6));
  figure.update(pose);
  alpha(figure.g, prog(t, 0, .7, sm));

  alpha(room, win(t, 0, .8, 5.6, 7.0));
  const bubK = prog(t, .9, 1.7, outc);
  setPts(bubLine, part(BUB, bubK)); setPts(bubTail, part(bubTail.userData.p ||= [[.46, 1.79, .05], [.58, 1.66, .05], [.55, 1.8, .05]], prog(t, 1.5, 1.8)));
  bubWaves.forEach((w, j) => { w.userData.p ||= Array.from({length: 25}, (_, i) => [.2 + i * .013, 1.96 - j * .08 + .012 * Math.sin(i * .9 + t * 3), .05]);
    setPts(w, part(w.userData.p, prog(t, 1.7 + j * .2, 2.3 + j * .2))); });
  alpha(bubble, win(t, .9, 1.0, 4.0, 4.6));
  const flash = .55 + .45 * Math.abs(Math.sin(t * 6.5));
  alpha(bolts, win(t, 1.0, 1.3, 4.0, 4.5) * flash);
  bolts.position.y = .02 * Math.sin(t * 13);
  vein.position.set(figure.headC[0] - .1, figure.headC[1] + PIVOT_Y + .09, 0); vein.scale.setScalar(1 + .15 * Math.sin(t * 9));
  alpha(vein, win(t, 1.2, 1.5, 4.0, 4.5));

  // bed and scanner
  const bedX = lerp(0, -1.4, prog(t, 10.0, 11.8)) * (1 - prog(t, 16.6, 18.0));
  bed.position.x = bedX; alpha(bed, prog(t, 5.0, 6.0, sm));
  const flatK = prog(t, 17.6, 19.8);
  figure.g.position.set(bedX, PIVOT_Y, 0); figure.g.rotation.x = -PI / 2 * flatK;
  mri.position.x = lerp(-5.5, -1.75, prog(t, 8.6, 10.2, outc)) + lerp(0, -4, prog(t, 16.8, 18.4));
  alpha(mri, win(t, 8.6, 9.6, 17.2, 18.4));
  const scanning = win(t, 12.6, 12.9, 14.4, 14.9);
  alpha(mri.userData.glow, .15 + .85 * scanning * (.6 + .4 * Math.sin(t * 14)));

  // scan screen
  const pin = win(t, 11.6, 12.3, 16.4, 17.0);
  panel.scale.setScalar(lerp(.85, 1, prog(t, 11.6, 12.3, outc))); alpha(panel, pin);
  const ys = lerp(.75, -.8, prog(t, 12.6, 14.6, sm));
  scanBrain.update(0, t < 12.6 ? .76 : ys);
  setPts(scanLine, [[-PW / 2, ys * .6 + .02, .006], [PW / 2, ys * .6 + .02, .006]]);
  scanLine.visible = pin > 0 && t > 12.5 && t < 14.8;
  const hk = prog(t, 14.6, 15.4);
  hatch.children.forEach((h, i) => { if (h !== arrow && h !== arrowHead) h.visible = hk > i / 6 && pin > 0; });
  setPts(arrow, part(ARROW, prog(t, 14.9, 15.5))); arrowHead.visible = t > 15.5 && pin > 0;
  setPts(check, part(CHECK, prog(t, 15.6, 16.1, outc)));
  check.visible = t > 15.6 && pin > 0;
  panelEdge.material.color.set(C.quiet).lerp(new THREE.Color(C.teal), win(t, 15.6, 15.9, 16.0, 16.4));
  scene.updateMatrixWorld();
  const corners = [V(-PW / 2, PH / 2, 0), V(-PW / 2, -PH / 2, 0)].map(v => panel.localToWorld(v));
  const from = [V(-1.3, 1.95, .2).add(V(mri.position.x + 1.75, 0, 0)), V(-1.3, 1.45, .85).add(V(mri.position.x + 1.75, 0, 0))];
  leaders.forEach((l, i) => { setPts(l, part([from[i], corners[i]].map(v => [v.x, v.y, v.z]), prog(t, 11.9, 12.5))); alpha(l, pin * .7); });

  // operating room
  lamp.position.set(-.6, lerp(4.4, 2.35, prog(t, 18.2, 19.8, outc)), 0);
  alpha(lamp, prog(t, 18.0, 18.8, sm)); lamp.children[3].material.opacity = .07 * prog(t, 19.4, 20.2);
  lampLight.position.set(-.6, 2.3, 0); lampLight.target.position.copy(HEAD);
  lampLight.intensity = 6 * prog(t, 19.2, 20.2);
  docs.forEach((d, i) => { d.rotation.set(0, Math.atan2(camera.position.x - d.position.x, camera.position.z - d.position.z), 0); d.scale.setScalar(lerp(.9, 1, prog(t, 18.8 + i * .2, 19.8 + i * .2, outc)));
    alpha(d, win(t, 18.8 + i * .2, 19.6 + i * .2, 22.0, 22.8)); });
  key.intensity = lerp(1.6, .7, prog(t, 18, 20)); rim.intensity = 1.2 * prog(t, 21, 23);

  // exposed brain and tools, drawn on the head (end of S4)
  const H0 = figure.headC, cd = figure.crownDir, capK = prog(t, 20.0, 20.9);
  const capPts = []; for (let i = 0; i <= 80; i++) { const a = cd + PI / 2 - 1.25 + 2.5 * i / 80, r = .205 + .028 * Math.abs(Math.sin(i * .55));
    capPts.push([H0[0] + r * Math.cos(a), H0[1] + r * Math.sin(a), .004]); }
  setPts(capLine, part(capPts, capK));
  capCurls.forEach((c, j) => { const a = cd + PI / 2 - .6 + j * .6, cx = H0[0] + .14 * Math.cos(a), cy = H0[1] + .14 * Math.sin(a);
    setPts(c, part(circ(cx, cy, .035, 16, a, a + 1.6 * PI).map(p => [p[0], p[1], .004]), prog(t, 20.4 + j * .1, 20.9 + j * .1))); });
  alpha(cap, win(t, 20.0, 20.2, 22.4, 23.0));
  const tin = prog(t, 20.6, 21.6, outc), cx = H0[0] - .25 - .5 * (1 - tin), up = .05;
  const sc = [[cx - .25, H0[1] + .3 + up], [cx + .02, H0[1] + .04], [cx - .25, H0[1] - .2 - up], [cx + .02, H0[1] + .12]];
  setPts(scis[0], [[sc[0][0], sc[0][1], .004], [sc[1][0], sc[1][1], .004]]);
  setPts(scis[1], [[sc[2][0], sc[2][1], .004], [sc[3][0], sc[3][1], .004]]);
  setPts(scis[2], circ(sc[0][0] - .05, sc[0][1] + .03, .045, 20).map(p => [p[0], p[1], .004]));
  setPts(scis[3], circ(sc[2][0] - .05, sc[2][1] - .03, .045, 20).map(p => [p[0], p[1], .004]));
  const rx = H0[0] - .1 - .45 * (1 - tin);
  setPts(retr, [[rx - .3, H0[1] - .35, .004], [rx - .05, H0[1] - .35, .004], [rx + .02, H0[1] - .15, .004]]);
  alpha(tools2D, win(t, 20.6, 21.0, 22.2, 22.8));
  figure.head.material.opacity *= 1 - prog(t, 22.4, 23.0);

  // the close-up: tools press, the brain moves under them
  const bin = prog(t, 22.0, 23.0, sm); alpha(brain3, bin); brainMat.transparent = bin < .999; brainMat.depthWrite = true;
  const ap = prog(t, 22.8, 24.2, outc), k1 = prog(t, 24.2, 26.8), k2 = prog(t, 24.8, 27.2);
  deformBrain([k1, k2]);
  placeTool(tool1, CONTACTS[0], ap, k1, -.35);
  placeTool(tool2, CONTACTS[1], ap, k2, .3);
  tool2.userData.blades.forEach((b, i) => { b.rotation.z = (i ? 1 : -1) * (.12 + .06 * Math.sin(t * 5)); });
  alpha(tool1, bin * (1 - prog(t, 27.6, 28.4) * 0)); alpha(tool2, bin);
  const o = V(0, 0, 0);
  MARK3.forEach((p, i) => { push3(p, [k1, k2], o); const n = o.clone().normalize(); rings[i].position.copy(o).addScaledVector(n, .02); rings[i].quaternion.setFromUnitVectors(Z, n);
    alpha(rings[i], bin * prog(t, 23.2 + i * .1, 23.8 + i * .1)); alpha(ghosts[i], bin * prog(t, 24.6, 25.4) * .9); });

  // before / after
  veil.material.opacity = prog(t, 28.4, 29.2, sm);
  const p6 = prog(t, 29.0, 29.8, outc);
  const slide = prog(t, 31.8, 33.2);
  const centre = -PANEL6.x * prog(t, 33.6, 35.0, sm);   // the outdated scan and the real brain end in the middle
  before.position.x = -PANEL6.x + 2 * PANEL6.x * slide + centre;
  after.position.x = PANEL6.x + centre;
  for (const [g, d] of [[before, 0], [after, .25]]) {
    const k = prog(t, 29.0 + d, 29.8 + d, outc);
    setPts(g.userData.edge, part(frame(PANEL6.w, PANEL6.h), k));
    g.children[0].material.opacity = k * (g === before ? 1 - slide : 1);
    g.userData.edge.material.opacity = g === before ? 1 - slide : 1;
    alpha(g.userData.brain.g, prog(t, 29.4 + d, 30.2 + d));
    g.visible = t > 28.9;
  }
  before.userData.brain.update(0); after.userData.brain.update(1);
  const fadeScan = prog(t, 33.4, 34.8);
  const flick = fadeScan > 0 && fadeScan < 1 ? .65 + .35 * Math.sin(t * 47) : 1;
  before.userData.brain.color(new THREE.Color(C.pink).lerp(new THREE.Color(C.teal), slide).lerp(new THREE.Color(0x56606d), fadeScan));
  alpha(before.userData.brain.g, prog(t, 29.4, 30.2) * (1 - fadeScan) * flick * (1 - .25 * slide));
  alpha(hatch6, prog(t, 30.0, 30.4) * (1 - fadeScan));
  ringsBefore.forEach(r => { r.material.opacity = prog(t, 30.1, 30.5) * (1 - slide); r.visible = r.material.opacity > 0; });
  ghostsAfter.forEach(r => { r.material.opacity = prog(t, 30.4, 30.8) * .9; r.visible = r.material.opacity > 0; });
  ringsAfter.forEach(r => { r.material.opacity = prog(t, 30.4, 30.8); r.visible = r.material.opacity > 0; });
  drift.forEach((d, i) => { setPts(d.line, part([d.a, d.b], prog(t, 30.8 + i * .12, 31.4 + i * .12))); d.line.visible = t > 30.8 + i * .12; });
  labBefore.material.opacity = win(t, 29.4, 30.0, 31.6, 32.2); labAfter.material.opacity = win(t, 29.6, 30.2, 31.6, 32.2);

}

function render() {
  renderer.clear(); renderer.render(scene, camera); renderer.clearDepth(); renderer.render(hud, hudCam);
}
window.DURATION = DURATION;
window.frame = t => { update(t); render(); return renderer.domElement.toDataURL('image/png'); };
window.show = t => { update(t); render(); };
window.ready = false;
document.fonts.ready.then(() => { window.show(0); window.ready = true; });
