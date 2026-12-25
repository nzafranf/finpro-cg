// "Screens" pages of the film: real frames of our viewer (frames/, made by film_capture.mjs) on floating 3D panels,
// with labels, counters and bars in the opening's style. Pure function of t (s): window.frame(t) returns a PNG.
// No "illustration" note here: every picture on a panel is a real render of the viewer, every number is measured.
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
const PI = Math.PI, W = 1920, H = 1080;
const S = +(new URLSearchParams(location.search).get('scale') || 1);
export const TEAL = '#22d3c5', AMBER = '#ffb23e', ROSE = '#ff5f7e', WHITE = '#e6edf3', GREY = '#8b95a5', YEL = '#ffe04a';
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
const ss = x => x * x * (3 - 2 * x);
export const sm = (a, b, t) => ss(clamp((t - a) / (b - a)));          // 0 -> 1 between a and b
export const win = (a, b, t, f = .5) => sm(a, a + f, t) * (1 - sm(b - f, b, t));   // in over [a, a+f], out over [b-f, b]

const renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
renderer.setPixelRatio(1); renderer.setSize(W * S, H * S); renderer.autoClear = false;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
document.body.appendChild(renderer.domElement);
export const scene = new THREE.Scene(); scene.background = new THREE.Color(0x05080d);
scene.fog = new THREE.Fog(0x05080d, 9, 22);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
scene.environmentIntensity = .35;
export const camera = new THREE.PerspectiveCamera(32, W / H, .05, 60);
scene.add(new THREE.HemisphereLight(0xcfdcff, 0x0c1016, .6));
const key = new THREE.DirectionalLight(0xfff2e4, 1.6); key.position.set(3, 6, 5); scene.add(key);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({color: 0x0d1218, roughness: .32, metalness: .2}));
floor.rotation.x = -PI / 2; floor.position.y = -1.9; scene.add(floor);
const hud = new THREE.Scene(), hudCam = new THREE.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, -10, 10);

// ---------------------------------------------------------------- textures
const loader = new THREE.TextureLoader(), pending = [];
export function tex(url) {
  let t; pending.push(new Promise((res, rej) => { t = loader.load(url, res, undefined, () => rej(Error('cannot load ' + url))); }));
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
export const json = url => fetch(url).then(r => { if (!r.ok) throw Error('cannot load ' + url); return r.json(); });

// ---------------------------------------------------------------- a floating screen
const frameMat = new THREE.MeshStandardMaterial({color: 0x1a222c, roughness: .35, metalness: .6});
export class Panel extends THREE.Group {
  constructor(w = 2, h = 2) {
    super(); this.w = w; this.h = h;
    this.box = new THREE.Mesh(new THREE.BoxGeometry(w + .08, h + .08, .06), frameMat.clone()); this.box.position.z = -.035;
    this.mat = new THREE.MeshBasicMaterial({toneMapped: false, transparent: true});
    this.face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.mat);
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(w + .24, h + .24), new THREE.MeshBasicMaterial({color: 0x22d3c5, transparent: true, opacity: 0, depthWrite: false, toneMapped: false}));
    this.glow.position.z = -.08;
    this.add(this.glow, this.box, this.face); scene.add(this);
  }
  set(t) { if (this.mat.map !== t) { this.mat.map = t; this.mat.needsUpdate = true; } return this; }
  alpha(a) {
    this.visible = a > .003; this.mat.opacity = a;
    this.box.material.transparent = a < .999; this.box.material.opacity = a; return this;
  }
  highlight(a, color = TEAL) { this.glow.material.color.set(color); this.glow.material.opacity = .13 * a; return this; }
  // world position of a point given in panel uv (0..1, v from the top)
  at(u, v) { return this.localToWorld(V((u - .5) * this.w, (.5 - v) * this.h, .01)); }
}

// ---------------------------------------------------------------- text: HUD (screen pixels) and world (3D sprites)
function canvasText(txt, px, color, weight = 600) {
  const c = document.createElement('canvas'), x = c.getContext('2d'), font = `${weight} ${px * S}px "Segoe UI","DejaVu Sans",Arial,sans-serif`;
  x.font = font; const lines = String(txt).split('\n');
  c.width = Math.ceil(Math.max(...lines.map(l => x.measureText(l).width))) + 12; c.height = Math.ceil(px * S * 1.32 * lines.length + 8);
  x.font = font; x.fillStyle = color; x.textBaseline = 'top';
  lines.forEach((l, i) => x.fillText(l, 6, 4 + i * px * S * 1.32));
  return c;
}
export class Text extends THREE.Sprite {
  // world=false: px is screen pixels and position is in screen pixels (origin centre); world=true: px per world unit = 1/scale
  constructor(txt, px = 36, color = WHITE, {world = false, ax = .5, ay = .5, weight = 600, unit = .004} = {}) {
    super(new THREE.SpriteMaterial({transparent: true, depthTest: !world ? false : true, depthWrite: false, toneMapped: false}));
    Object.assign(this, {px, color, world, weight, unit, txt: null}); this.center.set(ax, ay); this.renderOrder = 30;
    (world ? scene : hud).add(this); this.text(txt);
  }
  text(txt, color = this.color) {
    if (txt === this.txt && color === this.color) return this;
    this.txt = txt; this.color = color;
    const c = canvasText(txt, this.px, color, this.weight);
    this.material.map?.dispose(); this.material.map = new THREE.CanvasTexture(c); this.material.map.colorSpace = THREE.SRGBColorSpace; this.material.needsUpdate = true;
    const k = this.world ? this.unit / S : 1 / S; this.scale.set(c.width * k, c.height * k, 1); return this;
  }
  alpha(a) { this.material.opacity = a; this.visible = a > .003; return this; }
  at(x, y, z = 0) { this.position.set(x, y, z); return this; }
}

// ---------------------------------------------------------------- simple 3D marks
export const basic = (c, o = 1) => new THREE.MeshBasicMaterial({color: c, transparent: true, opacity: o, toneMapped: false, depthWrite: o > .99});
export class Ring extends THREE.Mesh {
  constructor(r = .12, color = YEL, w = .018) { super(new THREE.RingGeometry(r - w, r, 48), basic(color)); this.renderOrder = 10; scene.add(this); }
  alpha(a) { this.material.opacity = a; this.visible = a > .003; return this; }
}
export class Bar extends THREE.Group {                 // a 3D bar of height h (world units), with a value label
  constructor(color, w = .32, d = .32) {
    super(); this.m = new THREE.Mesh(new THREE.BoxGeometry(w, 1, d).translate(0, .5, 0), new THREE.MeshStandardMaterial({color, roughness: .4, metalness: .1, emissive: color, emissiveIntensity: .25, transparent: true}));
    this.add(this.m); scene.add(this);
  }
  set(h, a = 1) { this.m.scale.y = Math.max(h, 1e-3); this.m.material.opacity = a; this.visible = a > .003; return this; }
}
export const fmt = (x, d = 1) => x.toLocaleString('en-US', {minimumFractionDigits: d, maximumFractionDigits: d});

// ---------------------------------------------------------------- camera helper and the page contract
export function look(pos, target) { camera.position.copy(pos); camera.lookAt(target); }
export function start(duration, update, extra = Promise.resolve()) {
  window.DURATION = duration;
  window.frame = t => { update(t); renderer.clear(); renderer.render(scene, camera); renderer.clearDepth(); renderer.render(hud, hudCam); return renderer.domElement.toDataURL('image/png'); };
  window.show = t => { window.frame(t); };
  extra.then(() => Promise.all(pending)).then(() => { update(0); window.ready = true; }).catch(e => { window.__error = String(e); });
}

// ---------------------------------------------------------------- the 1,024 skipping test views as an accelerating slideshow
// views: index.json's list (check-skipping.mjs's views, drawn by film_capture.mjs without and with skipping, compared exactly).
// The difference pane is black where the two renders match; `different` is the exact count of changed pixels.
export class Slides {
  constructor(views, {x = 0, y = 0, size = 1.45, gap = .22} = {}) {
    this.views = views;
    this.a = views.map((_, k) => tex(`frames/views/${k}a.jpg`)); this.b = views.map((_, k) => tex(`frames/views/${k}b.jpg`));
    this.p = [0, 1, 2].map(i => { const P = new Panel(size, size); P.position.set(x + (i - 1) * (size + gap), y, 0); return P; });
    this.p[2].mat.color.set(0x000000); this.p[2].set(this.a[0]);
    this.heads = ['without skipping', 'with skipping', 'difference'].map((s, i) => new Text(s, 22, GREY, {world: true, unit: .0042}));
    this.heads.forEach((h, i) => h.position.set(x + (i - 1) * (size + gap), y + size / 2 + .13, 0));
    this.count = new Text('', 30, WHITE, {world: true, unit: .0042}); this.count.position.set(x, y - size / 2 - .2, 0);
    this.diff = new Text('', 26, TEAL, {world: true, unit: .0042}); this.diff.position.set(x + size + gap, y, .02);
  }
  // index shown at time s after the start: dwell 0.7 s first, shrinking geometrically to one view per frame and faster
  static index(s, n) {
    let k = 0, t = 0, d = .7;
    while (t + d <= s && k < n - 1) { t += d; k++; d = Math.max(d * .8, 1 / 30 / 8); }
    return k;
  }
  update(s, a) {
    const n = this.views.length, k = Slides.index(Math.max(0, s), n), v = this.views[k];
    this.p[0].set(this.a[k]); this.p[1].set(this.b[k]);
    this.p.forEach(P => P.alpha(a)); this.heads.forEach(h => h.alpha(a * .9));
    const bad = this.views.slice(0, k + 1).reduce((c, x) => c + (x.different > 0), 0);
    this.count.text(`test view ${fmt(k + 1, 0)} of ${fmt(n, 0)} · ${v.stage} resection · ${v.mode === 'off' ? 'MRI only' : v.mode} · warp ${Math.round(v.t * 100)}%`).alpha(a);
    this.diff.text(v.different ? `${fmt(v.different, 0)} pixels differ` : '0 pixels differ', v.different ? ROSE : TEAL).alpha(a);
    return {k, bad, done: k === n - 1};
  }
}
