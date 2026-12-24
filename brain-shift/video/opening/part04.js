// Part 4 (warping it), all 3D, 60 s, timed to lines/part04.json. The slice is the real RESECT Case 1 T1
// (Xiao et al. 2017, CC BY 4.0). The lookup field is a compactly supported radial blend (Wendland 1995 weights)
// of landmark offsets: an illustration of the method, drawn on one slice. The bright feature is added for clarity.
import * as THREE from 'three';
import * as O from './opening.js';
import {G, TEAL, AMBER, WHITE, basic, rod, arrow, bead, glow, C0, BOX, val, sliceY, SL, kitReady, hideWorld, cameraBody, rng} from './kit.js';
import * as K from './kit.js';
const {V, prog, win, sm, io, outc, alpha} = O;
const PI = Math.PI, lerp = (a, b, k) => a + (b - a) * k, Y = sliceY(SL), RAD = .2;
let S = {}, KEYS;

const phi = r => r >= 1 ? 0 : Math.pow(1 - r, 4) * (4 * r + 1);        // Wendland C2, support 1
function field(p) {                                                    // lookup offset at p (world, y ignored)
  let sx = 0, sz = 0, sw = 0;
  for (const q of S.pairs) { const w = phi(Math.hypot(p.x - q.T.x, p.z - q.T.z) / RAD); sx += w * (q.A.x - q.T.x); sz += w * (q.A.z - q.T.z); sw += w; }
  const k = sw > 0 ? Math.min(1, sw) / sw : 0; return V(sx * k, 0, sz * k);
}

const sliceMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
  uniforms: {map: {value: null}, off: {value: new THREE.Vector2()}, rep: {value: new THREE.Vector2(1 / 6, 1 / 4)}, t: {value: 0}, opacity: {value: 0},
    T: {value: Array.from({length: 8}, () => new THREE.Vector2())}, D: {value: Array.from({length: 8}, () => new THREE.Vector2())}, n: {value: 0},
    blob: {value: new THREE.Vector2()}, blobA: {value: 0}, c0: {value: new THREE.Vector2()}, box: {value: new THREE.Vector2()}, rad: {value: RAD}},
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: `uniform sampler2D map; uniform vec2 off, rep, T[8], D[8], blob, c0, box; uniform float t, opacity, blobA, rad; uniform int n; varying vec2 vUv;
    float phi(float r){ return r >= 1. ? 0. : pow(1. - r, 4.) * (4. * r + 1.); }
    void main(){
      vec2 P = vec2(c0.x + (vUv.x - .5) * box.x, c0.y - (vUv.y - .5) * box.y);
      vec2 s = vec2(0.); float sw = 0.;
      for (int i = 0; i < 8; i++) { if (i >= n) break; float w = phi(length(P - T[i]) / rad); s += w * D[i]; sw += w; }
      vec2 Q = P + t * (sw > 0. ? s * min(1., sw) / sw : vec2(0.));
      vec2 uv = vec2((Q.x - c0.x) / box.x + .5, -(Q.y - c0.y) / box.y + .5);
      float g = texture2D(map, off + clamp(uv, .002, .998) * rep).r;
      float b = blobA * exp(-dot(Q - blob, Q - blob) / .00045);
      vec3 col = vec3(g * .72) * vec3(.93, .97, 1.) + b * vec3(1., .93, .8);
      gl_FragColor = vec4(col, opacity * clamp(g * 1.6 + b, .0, 1.) * .92);
    }`,
});

function ring(p, r, color) { const m = new THREE.Mesh(new THREE.TorusGeometry(r, r * .12, 10, 48), basic(color)); m.rotation.x = PI / 2; m.position.copy(p).setY(Y + .004); return m; }
function dashed(p, r) {
  const g = new THREE.Group(); for (let k = 0; k < 40; k += 2) { const a0 = k / 40 * 2 * PI, a1 = (k + 1) / 40 * 2 * PI;
    g.add(rod(p.clone().add(V(r * Math.cos(a0), .003, r * Math.sin(a0))), p.clone().add(V(r * Math.cos(a1), .003, r * Math.sin(a1))), .0012, basic(0xbfe9ff, .8))); }
  return g;
}

function build() {
  const R = rng(11);
  hideWorld();
  // the slice, the frame of the block, camera and ray (as in part 3)
  const sl = new THREE.Mesh(new THREE.PlaneGeometry(BOX.x, BOX.z), sliceMat); sl.rotation.x = -PI / 2; sl.position.set(C0.x, Y, C0.z); G.add(sl);
  const u = sliceMat.uniforms; u.map.value = K.sliceTex; u.off.value.set((SL % 6) / 6, 1 - (Math.floor(SL / 6) + 1) / 4);
  u.c0.value.set(C0.x, C0.z); u.box.value.set(BOX.x, BOX.z);
  S.frame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(BOX.x, BOX.y, BOX.z)), new THREE.LineBasicMaterial({color: 0x7d8799, transparent: true, opacity: .5}));
  S.frame.position.copy(C0); G.add(S.frame);
  S.cam = V(2.3, Y, -.05); S.camBody = cameraBody(S.cam, V(0, Y, -.05)); G.add(S.camBody);
  const dir = V(-1, 0, .03).normalize(); S.dir = dir;
  let hit = null; for (let k = 0; k < 200; k++) { const q = V(.6, Y, -.05 + .03 * (2.3 - .6)).addScaledVector(dir, k * .01); if (val(q) > 70) { hit = q; break; } }
  S.T = hit.clone().addScaledVector(dir, .14); S.A = S.T.clone().add(V(-.06, 0, .075));
  S.ray = rod(S.cam, S.T.clone().addScaledVector(dir, .25), .002, basic(WHITE, .8)); G.add(S.ray);
  S.beads = []; for (let k = -6; k <= 6; k++) { const p = S.T.clone().addScaledVector(dir, k * .035); const b = bead(p, k === 0 ? .007 : .0042, 0xb7c0cb); G.add(b); S.beads.push({b, p, k}); }
  // landmark pairs: the main one on the ray, five more around it (within the support radius of each other)
  S.pairs = [{T: S.T, A: S.A}];
  const spots = [[.13, .1], [-.12, .14], [.05, -.16], [-.16, -.07], [.2, -.04]];
  for (const [dx, dz] of spots) { const T = S.T.clone().add(V(dx, 0, dz)), a = R() * 2 * PI, m = .03 + .05 * R(); S.pairs.push({T, A: T.clone().add(V(m * Math.cos(a), 0, m * Math.sin(a)))}); }
  S.pairs.forEach((q, i) => { u.T.value[i].set(q.T.x, q.T.z); u.D.value[i].set(q.A.x - q.T.x, q.A.z - q.T.z); });
  u.n.value = S.pairs.length; u.blob.value.set(S.A.x, S.A.z);
  S.pm = S.pairs.map((q, i) => {
    const g = {am: ring(q.A, .014, AMBER), tm: ring(q.T, .014, TEAL), ag: glow(q.A.clone().setY(Y + .005), .06, AMBER, .5), tg: glow(q.T.clone().setY(Y + .005), .06, TEAL, .5),
      ar: arrow(q.T.clone().setY(Y + .01), q.A.clone().setY(Y + .01), .0022, basic(WHITE)), rad: dashed(q.T.clone().setY(Y), RAD)};
    Object.values(g).forEach(o => G.add(o)); return g;
  });
  S.ghost = glow(S.A.clone().setY(Y + .006), .09, WHITE, .0); G.add(S.ghost);
  // the field: a grid of small lookup arrows on the slice, then layers of them through the block
  S.grid = []; S.grid3 = [];
  for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) {
    const p = S.T.clone().add(V(i * .045, .008, j * .045)), d = field(p); if (d.length() < .002) continue;
    const a = arrow(p, p.clone().add(d.clone().multiplyScalar(.8)), .0011, basic(0xbfe9ff, .9)); a.userData.d = Math.hypot(i, j); G.add(a); S.grid.push(a);
  }
  for (const dy of [-.16, -.08, .08, .16]) for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
    const p = S.T.clone().add(V(i * .065, dy, j * .065)), d = field(p).multiplyScalar(1 - Math.abs(dy) * 2.5); if (d.length() < .003) continue;
    const a = arrow(p, p.clone().add(d.clone().multiplyScalar(.8)), .001, basic(0xbfe9ff, .7)); a.userData.layer = dy; G.add(a); S.grid3.push(a);
  }
  // a sample between landmarks, with links to the matches near it (thicker = more influence)
  S.sp = S.T.clone().add(V(.07, .008, .1)); S.spB = bead(S.sp, .006, WHITE); G.add(S.spB);
  S.links = S.pairs.map(q => { const w = phi(Math.hypot(S.sp.x - q.T.x, S.sp.z - q.T.z) / RAD); const l = rod(S.sp, q.T.clone().setY(Y + .008), .0004 + .0035 * w, basic(w > 0 ? 0xffe04a : 0x5d6776, w > 0 ? .9 : .35)); l.userData.w = w; G.add(l); return l; });
  // reads: from each ray sample near the feature, a thin line to where it reads the scan
  S.reads = S.beads.map(({p}) => { const l = rod(p, p.clone().add(V(0, 0, .0001)), .0009, basic(AMBER, .9)); G.add(l); return l; });
  // the slider in the HUD
  const W = 1920, H = 1080;
  S.track = new THREE.Mesh(new THREE.PlaneGeometry(360, 4), new THREE.MeshBasicMaterial({color: 0x7d8799, transparent: true, depthTest: false}));
  S.track.position.set(0, -H / 2 + 90, 0); S.fillBar = new THREE.Mesh(new THREE.PlaneGeometry(1, 4), new THREE.MeshBasicMaterial({color: 0x22d3c5, transparent: true, depthTest: false}));
  S.knob = new THREE.Mesh(new THREE.CircleGeometry(11, 32), new THREE.MeshBasicMaterial({color: 0xffffff, transparent: true, depthTest: false}));
  S.sLab = O.textSprite('warp', 20, '#cdd6e0'); S.sLab.position.set(-230, -H / 2 + 90, 0);
  [S.track, S.fillBar, S.knob].forEach(m => { m.renderOrder = 21; O.hud.add(m); }); O.hud.add(S.sLab);
}

function camAt(t) {
  let i = 0; while (i < KEYS.length - 2 && t > KEYS[i + 1][0]) i++;
  const [ta, pa, la] = KEYS[i], [tb, pb, lb] = KEYS[i + 1], k = sm((t - ta) / (tb - ta));
  O.camera.position.copy(pa).lerp(pb, k); O.camera.lookAt(la.clone().lerp(lb, k));
}

function update(t) {
  O.update(26.45); hideWorld(); O.veil.material.opacity = 0;
  const T = S.T, A = S.A, M = T.clone().lerp(A, .5);
  if (!KEYS) KEYS = [[0, V(2.45, 1.72, 1.05), V(.45, Y, 0)], [3.4, V(2.2, 1.66, .85), T.clone().add(V(.2, 0, 0))],
    [6.6, T.clone().add(V(.35, .45, .5)), M], [10.5, V(2.05, 1.48, .3), T],
    [12.6, T.clone().add(V(.12, .42, .34)), M], [22.5, T.clone().add(V(.1, .36, .3)), M],
    [27.5, T.clone().add(V(.3, .75, .65)), T.clone().add(V(.02, 0, .02))], [34.8, T.clone().add(V(.25, .62, .55)), T.clone().add(V(.04, 0, .04))],
    [36.2, S.sp.clone().add(V(.12, .34, .3)), S.sp], [41.8, T.clone().add(V(.35, .62, .6)), T],
    [43.5, C0.clone().add(V(1.5, .95, 1.65)), T.clone().lerp(C0, .4)], [46.6, C0.clone().add(V(1.3, .8, 1.4)), T.clone().lerp(C0, .3)],
    [48.2, T.clone().add(V(.32, .4, .48)), T.clone().add(V(-.02, 0, .03))], [53.0, T.clone().add(V(.16, .36, .3)), M], [60, T.clone().add(V(.13, .3, .26)), M]];
  camAt(t);
  const u = sliceMat.uniforms;
  u.opacity.value = 1; S.frame.material.opacity = .5;
  // the feature, and its shift
  u.blobA.value = .9 * prog(t, 4.3, 4.9);
  S.ghost.material.opacity = .55 * win(t, 5.4, 5.8, 9.0, 10.5) * (.7 + .3 * Math.sin(t * 7));
  S.ghost.position.copy(A.clone().lerp(T, prog(t, 5.45, 6.6, io))).setY(Y + .006);
  // the ray and its samples stay; the one at the feature flashes on "look" and on "here"
  alpha(S.camBody, 1 - prog(t, 41, 43)); S.ray.material.opacity = .8;
  S.beads.forEach(({b, k}) => { const f = k === 0 ? Math.max(win(t, 8.0, 8.3, 9.3, 9.8), win(t, 19.5, 19.8, 21.0, 21.6), win(t, 48.2, 48.5, 49.4, 49.8)) : 0;
    b.material.color.set(f > .5 ? TEAL : 0xb7c0cb); b.scale.setScalar(1 + .8 * f); });
  // the pairs: the main one named, then the others
  S.pm.forEach((g, i) => {
    const first = i === 0, aOn = first ? prog(t, 12.3, 12.7, outc) : prog(t, 27.3 + i * .25, 27.6 + i * .25, outc);
    const tOn = first ? prog(t, 15.5, 15.9, outc) : prog(t, 27.45 + i * .25, 27.75 + i * .25, outc);
    const arOn = first ? prog(t, 20.9, 21.6, outc) : prog(t, 28.1 + i * .2, 28.6 + i * .2, outc);
    g.am.scale.setScalar(Math.max(.001, aOn)); g.am.visible = aOn > 0; g.tm.scale.setScalar(Math.max(.001, tOn)); g.tm.visible = tOn > 0;
    const pulseA = first ? 1 + .6 * win(t, 13.6, 13.8, 14.2, 14.6) : 1, pulseT = first ? 1 + .6 * win(t, 17.1, 17.3, 17.7, 18.1) : 1;
    g.ag.material.opacity = .5 * aOn; g.ag.scale.setScalar(.06 * pulseA); g.tg.material.opacity = .5 * tOn; g.tg.scale.setScalar(.06 * pulseT);
    alpha(g.ar, arOn * (1 - .6 * prog(t, 33, 34)));                  // arrows are built in world space, so they fade rather than scale
    alpha(g.rad, win(t, 38.5 + i * .08, 39.0 + i * .08, 42.0, 43.0) * (1 + .3 * Math.sin(t * 8) * win(t, 39.8, 40.0, 40.6, 41.0)));
  });
  // the smooth field, then the 3D grid of offsets
  S.grid.forEach(a => alpha(a, prog(t, 33.0 + a.userData.d * .05, 33.5 + a.userData.d * .05) * (1 - .55 * win(t, 35.5, 36.2, 41.5, 42.5)) * (1 - .5 * prog(t, 46.5, 48))));
  S.grid3.forEach((a, k) => alpha(a, win(t, 44.4 + (k % 9) * .03, 45.2 + (k % 9) * .03, 46.5, 47.8)));
  S.spB.visible = t > 36.0 && t < 42.5; S.spB.scale.setScalar(Math.max(.001, prog(t, 36.0, 36.3, outc)));
  S.links.forEach((l, k) => { const a = win(t, 36.4 + k * .06, 36.8 + k * .06, 41.8, 42.4) * (l.userData.w > 0 ? 1 : prog(t, 38.4, 38.9)); l.visible = a > .01;
    l.material.opacity = (l.userData.w > 0 ? .9 : .35) * a; l.material.transparent = true; });
  // the slider: the ray stays put, each sample reads farther along its arrow, the feature moves to the teal point
  const w = prog(t, 47.3, 55.6, x => sm(x)); u.t.value = w;
  [S.track, S.fillBar, S.knob].forEach(m => m.material.opacity = win(t, 46.6, 47.1, 59.9, 60.1));
  S.sLab.material.opacity = win(t, 46.6, 47.1, 59.9, 60.1);
  S.knob.position.set(-180 + 360 * w, -1080 / 2 + 90, 0); S.fillBar.scale.x = Math.max(.001, 360 * w); S.fillBar.position.set(-180 + 180 * w, -1080 / 2 + 90, 0);
  S.reads.forEach((l, k) => { const p = S.beads[k].p, d = field(p).multiplyScalar(w); const L = d.length(); l.visible = L > .002 && t > 49.6 && t < 59.9;
    if (l.visible) { l.position.copy(p).addScaledVector(d, .5); l.quaternion.setFromUnitVectors(V(0, 1, 0), d.clone().normalize()); l.scale.set(1, L / .0001, 1); } });
}

window.DURATION = 60;
window.frame = t => { update(t); O.render(); return O.renderer.domElement.toDataURL('image/png'); };
window.show = t => { if (S.T) update(t); O.render(); };
kitReady.then(() => { build(); window.ready = true; }).catch(e => { window.__error = String(e); });
