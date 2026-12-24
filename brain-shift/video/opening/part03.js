// Part 3 (drawing a volume), all 3D, 60 s, timed to the narration's words (lines/part03.json).
// The volume is the real RESECT Case 1 T1 (24 slices, Xiao et al. 2017, CC BY 4.0); rays are marched through those
// real values. Sample spacing is drawn wider than the app's 0.75 mm so the beads can be seen (illustration).
import * as THREE from 'three';
import * as O from './opening.js';
import {G, TEAL, AMBER, WHITE, GREY, basic, rod, bead, glow, block, C0, BOX, val, intensity, toLocal, sliceY, SL, TILE,
  kitReady, hideWorld, cameraBody, rng} from './kit.js';
const {V, prog, win, sm, io, outc, alpha} = O;
const PI = Math.PI, lerp = (a, b, k) => a + (b - a) * k;
const THR = 70, STEP = .02;
let S = {};                                                          // everything built once in build()

function label(txt, h, color = '#e6edf3', w = 3) {                   // a text sprite, h = height in world units
  const c = document.createElement('canvas'); c.width = 64 * w; c.height = 64; const x = c.getContext('2d');
  x.font = '600 40px "Segoe UI","DejaVu Sans",Arial'; x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 32 * w, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({map: t, transparent: true, depthTest: false, toneMapped: false})); s.scale.set(h * w, h, 1); s.renderOrder = 14; return s;
}
function pop(obj, k, base = 1) { obj.scale.setScalar(Math.max(.0001, base * k * (1 + .4 * Math.sin(PI * Math.min(1, k)) * (k < 1 ? 1 : 0)))); obj.visible = k > 0; }

// the screen: a shader that shows a pixelated picture with grid lines; cells and fill are animated
const screenMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
  uniforms: {map: {value: null}, cells: {value: 8}, fill: {value: 0}, lit: {value: V(-1, -1, 0)}, litA: {value: 0}, opacity: {value: 0}, gridA: {value: 1}},
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: `uniform sampler2D map; uniform float cells, fill, litA, opacity, gridA; uniform vec3 lit; varying vec2 vUv;
    void main(){
      vec2 cell = floor(vUv * cells), c = (cell + .5) / cells;
      float order = (cells - 1. - cell.y) * cells + cell.x;               // fills row by row from the top
      float shown = step(order, fill * cells * cells - .5);
      vec3 col = vec3(.04, .063, .094) * .9;
      col = mix(col, texture2D(map, c).rgb, shown);
      vec2 g = abs(fract(vUv * cells) - .5) * 2.;
      float line = smoothstep(1. - 2.5 * cells / 512., 1., max(g.x, g.y)) * gridA;
      col = mix(col, vec3(.63, .69, .75), line * .55);
      if (cell.x == lit.x && cell.y == lit.y) col = mix(col, vec3(1.), litA);
      gl_FragColor = vec4(col, opacity * (.6 + .4 * shown));
    }`,
});

function build() {
  const R = rng(3);
  S.vol = block(); G.add(S.vol);
  S.one = block({only: SL, opacity: .55}); G.add(S.one);
  // a triangle mesh of a brain-like blob, to say "no triangles"
  const ico = new THREE.IcosahedronGeometry(.36, 3), p = ico.attributes.position;
  for (let i = 0; i < p.count; i++) { const v = V(p.getX(i), p.getY(i), p.getZ(i)); v.multiply(V(1.15, .78, 1.0)); v.multiplyScalar(1 + .06 * Math.sin(v.x * 18) * Math.cos(v.z * 15)); p.setXYZ(i, v.x, v.y, v.z); }
  S.tri = new THREE.LineSegments(new THREE.WireframeGeometry(ico), new THREE.LineBasicMaterial({color: 0xbfe9ff, transparent: true, opacity: .55}));
  S.tri.position.copy(C0).add(V(0, .02, 0)); G.add(S.tri);

  // the camera, the screen, the lit pixel and its ray
  const y = sliceY(SL);
  S.cam = V(3.05, y, -.05); S.scr = V(1.8, y, -.05); S.size = .5;
  S.camBody = cameraBody(S.cam, S.scr.clone().setX(0)); G.add(S.camBody);
  S.screen = new THREE.Mesh(new THREE.PlaneGeometry(S.size, S.size), screenMat); S.screen.position.copy(S.scr); S.screen.rotation.y = PI / 2; G.add(S.screen);
  const px = (i, j, n = 8) => V(S.scr.x, S.scr.y - S.size / 2 + (j + .5) * S.size / n, S.scr.z + S.size / 2 - (i + .5) * S.size / n);   // i: column (uv.x), j: row
  S.px = px; S.litCell = [3, 4]; screenMat.uniforms.lit.value.set(3, 4, 0);
  const through = px(3, 4), dir = through.clone().sub(S.cam).normalize();
  const tEnter = (BOX.x / 2 + C0.x - S.cam.x) / dir.x, enter = S.cam.clone().addScaledVector(dir, tEnter);
  S.beads = []; S.dir = dir;
  for (let k = 0; k < 80; k++) { const q = enter.clone().addScaledVector(dir, k * STEP); const hit = val(q) > THR; S.beads.push({p: q, hit}); if (hit) break; }
  S.hit = S.beads[S.beads.length - 1].p; S.prev = S.beads[S.beads.length - 2].p;
  S.ray = rod(S.cam, S.hit, .0022, basic(WHITE, .9)); S.ray.userData.a = S.cam.clone(); S.ray.userData.d = S.hit.clone().sub(S.cam); G.add(S.ray);
  S.beadM = S.beads.map(b => { const m = bead(b.p, b.hit ? .0075 : .0042, b.hit ? TEAL : 0x8f99a6); G.add(m); return m; });
  S.hitGlow = glow(S.hit, .09, TEAL, .7); G.add(S.hitGlow);

  // the real surface outline on that slice: where the brightness crosses the threshold
  const n = TILE, c = document.createElement('canvas'); c.width = c.height = n * 2; const x = c.getContext('2d'); x.fillStyle = '#ffb23e';
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const a = intensity(SL, i / n, j / n) > THR, r = intensity(SL, (i + 1) / n, j / n) > THR, u = intensity(SL, i / n, (j + 1) / n) > THR;
    if (a !== r || a !== u) x.fillRect(i * 2, (n - 1 - j) * 2, 2.4, 2.4);
  }
  const ot = new THREE.CanvasTexture(c); ot.colorSpace = THREE.SRGBColorSpace;
  S.outline = new THREE.Mesh(new THREE.PlaneGeometry(BOX.x, BOX.z), new THREE.MeshBasicMaterial({map: ot, transparent: true, depthWrite: false, toneMapped: false, opacity: 0}));
  S.outline.rotation.x = -PI / 2; S.outline.position.set(C0.x, y + .002, C0.z); G.add(S.outline);

  // the voxel patch around where the ray enters the brain: one cube per value, brightness as colour and height
  const [hu, , hv] = toLocal(S.hit), cell = BOX.x / n;
  S.patch = new THREE.Group(); S.cubes = []; G.add(S.patch);
  const ci = Math.round(hu * n), cj = Math.round(hv * n);
  for (let i = -9; i <= 9; i++) for (let j = -9; j <= 9; j++) {
    const v = intensity(SL, (ci + i + .5) / n, (cj + j + .5) / n) / 255, g = .15 + .85 * v;
    const m = new THREE.Mesh(new THREE.BoxGeometry(cell * .86, 1, cell * .86), new THREE.MeshStandardMaterial({color: new THREE.Color(g, g, g * 1.03), roughness: .6, transparent: true}));
    m.position.set(C0.x - BOX.x / 2 + (ci + i + .5) * cell, y, C0.z + BOX.z / 2 - (cj + j + .5) * cell); m.userData.v = v; m.userData.ij = [i, j];
    S.patch.add(m); S.cubes.push(m);
  }
  S.P = V(C0.x - BOX.x / 2 + (ci + .5) * cell, y, C0.z + BOX.z / 2 - (cj + .5) * cell); S.cell = cell;
  S.nums = []; for (const i of [-3, -1, 1]) for (const j of [-3, -1, 1]) {
    const m = S.cubes.find(c => c.userData.ij[0] === i && c.userData.ij[1] === j), s = label(m.userData.v.toFixed(2), cell * .95, '#e6edf3', 2.2);
    s.userData.base = m.position.clone(); s.userData.cube = m; G.add(s); S.nums.push(s);
  }
  // "one millimetre apart": a dimension line between two neighbouring values
  const a = S.P.clone().add(V(-cell * 2.5, .012, cell * 2.6)), b = a.clone().add(V(cell, 0, 0));
  S.dim = new THREE.Group(); S.dim.add(rod(a, b, .0006, basic(WHITE)), rod(a.clone().add(V(0, -.003, 0)), a.clone().add(V(0, .003, 0)), .0005, basic(WHITE)),
    rod(b.clone().add(V(0, -.003, 0)), b.clone().add(V(0, .003, 0)), .0005, basic(WHITE)));
  const dl = label('1 mm', cell * .9, '#ffffff', 2.4); dl.position.copy(a.clone().lerp(b, .5)).add(V(0, .009, 0)); S.dim.add(dl); G.add(S.dim);

  // bisection: five midpoints between the last empty sample and the first bright one
  S.bis = []; let lo = S.prev.clone(), hi = S.hit.clone();
  for (let k = 0; k < 5; k++) { const m = lo.clone().lerp(hi, .5), inside = val(m) > THR; S.bis.push({m, lo: lo.clone(), hi: hi.clone(), inside}); if (inside) hi = m; else lo = m; }
  S.final = hi.clone();
  S.bisM = S.bis.map((b, k) => { const g = bead(b.m, .0016, k === 4 ? TEAL : 0xdfe6ee); G.add(g); return g; });
  S.seg = rod(S.prev, S.hit, .0011, basic(AMBER, .95)); G.add(S.seg);
  S.finalGlow = glow(S.final, .03, TEAL, .9); G.add(S.finalGlow);

  // every pixel: one ray per cell of the 8 x 8 screen, marched through the real values
  S.rays = []; for (let j = 7; j >= 0; j--) for (let i = 0; i < 8; i++) {
    const thr = px(i, j), d = thr.clone().sub(S.cam).normalize(); let end = S.cam.clone().addScaledVector(d, 3.2), hitp = null;
    for (let k = 0; k < 200; k++) { const q = S.cam.clone().addScaledVector(d, .5 + k * .02); if (Math.abs(q.x - C0.x) < BOX.x / 2 && Math.abs(q.z - C0.z) < BOX.z / 2 && Math.abs(q.y - C0.y) < BOX.y / 2 && val(q) > THR) { hitp = q; break; } }
    if (hitp) end = hitp;
    const r = rod(S.cam, end, .0011, basic(WHITE, .55)); G.add(r); const h = hitp ? bead(hitp, .006, TEAL) : null; if (h) G.add(h); S.rays.push({r, h});
  }
  S.fan = []; for (let k = 0; k < 160; k++) {                          // a denser, fainter fan for "eight hundred thousand"
    const t = S.scr.clone().add(V(0, (R() - .5) * S.size, (R() - .5) * S.size)), d = t.clone().sub(S.cam).normalize();
    const r = rod(S.cam, S.cam.clone().addScaledVector(d, 1.9 + .5 * R()), .0006, basic(WHITE, .18)); G.add(r); S.fan.push(r);
  }
}

// camera path: [t, position, target]
let KEYS;
function camAt(t) {
  let i = 0; while (i < KEYS.length - 2 && t > KEYS[i + 1][0]) i++;
  const [ta, pa, la] = KEYS[i], [tb, pb, lb] = KEYS[i + 1], k = sm((t - ta) / (tb - ta));
  O.camera.position.copy(pa).lerp(pb, k); O.camera.lookAt(la.clone().lerp(lb, k));
}

function update(t) {
  O.update(26.45); hideWorld(); O.veil.material.opacity = 0;
  if (!KEYS) {
    const P = S.P, H = S.hit;
    KEYS = [[0, V(2.4, 2.35, 2.5), C0], [3.0, V(2.0, 2.15, 2.7), C0.clone().add(V(.15, 0, 0))],
      [4.6, P.clone().add(V(.1, .11, .14)), P], [9.6, P.clone().add(V(.12, .12, .17)), P],
      [12.6, V(3.8, 2.2, 1.95), V(1.5, 1.25, 0)], [16.5, V(3.3, 1.9, 1.4), V(1.45, C0.y, 0)],
      [21.5, V(2.05, 1.62, .78), H.clone().add(V(.35, 0, 0))], [26.5, H.clone().add(V(.22, .17, .28)), H],
      [31.5, H.clone().add(V(.16, .12, .2)), H], [33.6, H.clone().add(V(.045, .05, .065)), S.prev.clone().lerp(H, .5)],
      [41.5, H.clone().add(V(.035, .055, .07)), S.final], [45.2, V(4.0, 2.0, 2.0), V(1.4, 1.22, 0)],
      [50.5, V(3.7, 1.6, 1.05), V(1.7, 1.25, -.02)], [60, V(3.4, 1.42, .45), V(1.8, 1.27, -.05)]];
  }
  camAt(t);
  // volume, triangles, single slice
  alpha(S.vol, (1 - .85 * win(t, 3.6, 4.6, 9.4, 12.0)) * (1 - .6 * win(t, 24.5, 27.0, 44, 45.5)) * (1 - .8 * win(t, 30.5, 32.5, 42, 45)));
  alpha(S.one, win(t, 30.5, 32.5, 42, 45));
  const td = prog(t, 1.85, 2.7, x => Math.min(1, Math.max(0, x)));
  alpha(S.tri, prog(t, .2, 1.0) * (1 - td)); S.tri.scale.setScalar(1 + .25 * td);
  // the voxel patch: values, numbers, 1 mm, brightness as height
  const patchA = win(t, 3.3, 4.0, 10.4, 11.6), rise = prog(t, 6.5, 7.9, io);
  S.cubes.forEach(m => { const h = lerp(.0012, .003 + .05 * m.userData.v, rise); m.scale.set(1, h, 1); m.position.y = sliceY(SL) + h / 2; m.material.opacity = patchA; m.visible = patchA > .01; });
  S.nums.forEach((s, k) => { const a = win(t, 3.75 + k * .04, 4.1 + k * .04, 9.2, 10.0); s.material.opacity = a; s.visible = a > .01;
    s.position.copy(s.userData.base).setY(sliceY(SL) + s.userData.cube.scale.y + .006); });
  alpha(S.dim, win(t, 4.6, 5.0, 6.6, 7.2));
  // camera body and screen
  alpha(S.camBody, prog(t, 10.9, 11.6));
  const u = screenMat.uniforms; u.opacity.value = prog(t, 11.0, 11.7);
  u.litA.value = win(t, 15.1, 15.4, 46.6, 47.2) * (.75 + .25 * Math.sin(t * 6));
  // the single ray and its samples
  const rayK = prog(t, 16.2, 16.9, outc), dvec = S.ray.userData.d;
  const thin = 1 - .8 * win(t, 30.5, 32.5, 43.5, 45.0);
  S.ray.scale.set(thin, Math.max(.001, rayK), thin); S.ray.position.copy(S.cam).addScaledVector(dvec, .5 * Math.max(.001, rayK));
  S.ray.visible = rayK > 0 && t < 46.6; S.ray.material.opacity = .9 * (1 - prog(t, 44.5, 46.2));
  const nB = S.beads.length, tb0 = 18.0, tb1 = 23.2;
  S.beadM.forEach((m, k) => { const tk = k === nB - 1 ? 23.9 : tb0 + (tb1 - tb0) * k / Math.max(1, nB - 2);
    pop(m, prog(t, tk, tk + .22, outc), 1 - .7 * win(t, 31.0, 33.0, 43.5, 45.0)); m.material.opacity = 1 - prog(t, 44.5, 46.2); m.material.transparent = true; if (t > 46.2) m.visible = false; });
  S.hitGlow.material.opacity = .7 * win(t, 23.9, 24.3, 31.0, 33.0);
  S.outline.material.opacity = win(t, 24.95, 25.6, 44.5, 46.0);
  // the last step, halved five times
  S.seg.visible = t > 33.4 && t < 44.5;
  if (S.seg.visible) { const k = Math.min(4, Math.max(-1, Math.floor((t - 36.3) / .55))); const lo = k < 0 ? S.prev : S.bis[k].inside ? S.bis[k].lo : S.bis[k].m, hi = k < 0 ? S.hit : S.bis[k].inside ? S.bis[k].m : S.bis[k].hi;
    const d = hi.clone().sub(lo); S.seg.position.copy(lo).addScaledVector(d, .5); S.seg.scale.set(1, Math.max(.001, d.length() / S.hit.distanceTo(S.prev)), 1);
    S.seg.material.opacity = .95 * prog(t, 33.4, 33.9); }
  S.bisM.forEach((m, k) => { pop(m, prog(t, 36.3 + k * .55, 36.55 + k * .55, outc)); if (t > 44.5) m.visible = false; });
  S.finalGlow.material.opacity = .9 * win(t, 38.9, 39.4, 43.5, 44.5);
  // every pixel: rays sweep in, the picture fills, then the grid refines
  S.rays.forEach(({r, h}, k) => { const tk = 46.9 + k * .016, a = prog(t, tk, tk + .25); r.material.opacity = .45 * a; r.visible = a > 0;
    if (h) { pop(h, a); h.material.transparent = true; h.material.opacity = 1 - .7 * prog(t, 52.2, 53.2); } });
  u.fill.value = prog(t, 47.5, 48.9, x => Math.min(1, Math.max(0, x)));
  u.cells.value = t < 52.1 ? 8 : t < 52.7 ? 16 : t < 53.2 ? 32 : t < 53.8 ? 64 : 128;
  u.gridA.value = t < 53.8 ? 1 : 1 - prog(t, 53.8, 54.6);
  S.fan.forEach((r, k) => { const a = win(t, 52.2 + k * .004, 52.6 + k * .004, 57.5, 59.0); r.visible = a > .01; r.material.opacity = .18 * a; });
}

window.DURATION = 60;
window.frame = t => { update(t); O.render(); return O.renderer.domElement.toDataURL('image/png'); };
window.show = t => { if (S.vol) update(t); O.render(); };          // the opening calls show(0) before build()
// the picture on the screen: rendered here from the same real volume, one ray per pixel, simple diffuse light
function picture(N = 128) {
  const c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), img = x.createImageData(N, N);
  const L = V(.6, .7, .4).normalize();
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const d = S.px(i, j, N).sub(S.cam).normalize(); let col = [10, 16, 24];
    for (let k = 0; k < 260; k++) {
      const q = S.cam.clone().addScaledVector(d, .4 + k * .009);
      if (Math.abs(q.x - C0.x) > BOX.x / 2 || Math.abs(q.z - C0.z) > BOX.z / 2 || Math.abs(q.y - C0.y) > BOX.y / 2) continue;
      if (val(q) > THR) {
        const e = .012, ey = BOX.y / 23;
        const n = V(val(q.clone().add(V(e, 0, 0))) - val(q.clone().add(V(-e, 0, 0))), (val(q.clone().add(V(0, ey, 0))) - val(q.clone().add(V(0, -ey, 0)))) * .5,
          val(q.clone().add(V(0, 0, e))) - val(q.clone().add(V(0, 0, -e)))).multiplyScalar(-1);
        const lam = n.length() > 1e-6 ? Math.max(0, n.normalize().dot(L)) : .5, b = .45 + .55 * lam;
        col = [235 * b, 150 * b, 135 * b]; break;
      }
    }
    const o = ((N - 1 - j) * N + i) * 4; img.data[o] = col[0]; img.data[o + 1] = col[1]; img.data[o + 2] = col[2]; img.data[o + 3] = 255;
  }
  x.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; return t;
}
kitReady.then(() => { build(); screenMat.uniforms.map.value = picture(); window.ready = true; }).catch(e => { window.__error = String(e); });
