// Renders the real viewer (../../index.html#benchmark) into still frames for the film's "screens" pages.
// Every picture here is drawn by the viewer itself; nothing is painted by hand.
//   node film_capture.mjs [out dir]       writes frames/<sequence>/<k>.jpg and frames/index.json
// Set CHROME to the browser binary (the Kaggle job passes a wrapper with the llvmpipe flags).
import {spawn} from 'node:child_process';
import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.argv[2] || join(here, 'frames');
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
mkdirSync(out, {recursive: true});

// Installed once in the page: state setter, pane readback, sample-count heat map, image difference.
function install() {
  const by = id => document.getElementById(id);
  const B = window.benchCase;
  const {gl, display, draw, orbit, set, quality} = B;
  const choose = s => { by('stage').value = s; by('stage').dispatchEvent(new Event('change')); };
  // Apply a state. Order matters: stage, view, pair (each resets later fields), then the rest.
  function state(s) {
    choose(s.stage || 'after');
    if (s.plane) by('planeView').click(); else by('cutView').click();
    by('pairs').children[s.pair ?? 8].click();
    by('mag').value = s.mag ?? 100; by('clip').value = s.clip ?? 0;
    orbit(...(s.orbit || [0, 0]));
    quality(s.quality || {});
    by('compareMode').value = s.compare || 'off';
    by('arrows').checked = !!s.arrows; by('hideBehind').checked = s.hide ?? true;
    by('arrowScale').value = s.arrowScale ?? 1.5;
    by('skip').checked = !!s.skip;
    by('marks').checked = !!s.marks;
    if (s.effect) by('effect').click(); else by('spread').click();
  }
  function read() {
    const d = new Uint8Array(display.width * display.height * 4);
    gl.readPixels(0, 0, display.width, display.height, gl.RGBA, gl.UNSIGNED_BYTE, d);
    if (gl.getError() || gl.isContextLost()) throw Error('Invalid render');
    return d;
  }
  // draw with optional scissor tiles (tiny steps take long per draw), return the whole canvas readback
  function render(mode, t, px, tiles = 1) {
    draw(mode, t, px);
    if (tiles === 1) return read();
    const w = display.width, h = display.height, d = new Uint8Array(w * h * 4);
    gl.enable(gl.SCISSOR_TEST);
    const tw = w / tiles, th = h / tiles;
    for (let y = 0; y < tiles; y++) for (let x = 0; x < tiles; x++) {
      gl.scissor(x * tw, y * th, tw, th); draw(mode, t, px);
      const part = new Uint8Array(tw * th * 4);
      gl.readPixels(x * tw, y * th, tw, th, gl.RGBA, gl.UNSIGNED_BYTE, part);
      for (let r = 0; r < th; r++) d.set(part.subarray(r * tw * 4, (r + 1) * tw * 4), ((y * th + r) * w + x * tw) * 4);
    }
    gl.disable(gl.SCISSOR_TEST);
    return d;
  }
  const pane = (d, px, which) => {             // RGBA rows top-down of one pane
    const w = display.width, o = new Uint8ClampedArray(px * px * 4);
    for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) {
      const i = 4 * ((px - 1 - y) * w + which * px + x), j = 4 * (y * px + x);
      o[j] = d[i]; o[j + 1] = d[i + 1]; o[j + 2] = d[i + 2]; o[j + 3] = 255;
    }
    return o;
  };
  const jpg = (rgba, px, size = px, q = .9) => {
    const c = document.createElement('canvas'); c.width = c.height = px;
    c.getContext('2d').putImageData(new ImageData(rgba, px, px), 0, 0);
    if (size === px) return c.toDataURL('image/jpeg', q);
    const s = document.createElement('canvas'); s.width = s.height = size;
    const x = s.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, size, size);
    return s.toDataURL('image/jpeg', q);
  };
  // one pane as JPEG
  window.F_shot = (s, mode, t, px, which, tiles = 1) => { state(s); return jpg(pane(render(mode, t, px, tiles), px, which), px); };
  // main-march samples per pixel of the warped pane as a heat map (0 .. 160, magma-like), plus the mean
  window.F_counts = (s, px) => {
    state(s); set('checkPoint', 2); const d = render('off', 1, px); set('checkPoint', 0);
    const w = display.width, o = new Uint8ClampedArray(px * px * 4); let sum = 0;
    const ramp = [[0, 0, 4], [40, 11, 84], [101, 21, 110], [159, 42, 99], [212, 72, 66], [245, 125, 21], [250, 193, 39], [252, 255, 164]];
    for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) {
      const i = 4 * ((px - 1 - y) * w + px + x), n = d[i] * 256 + d[i + 1]; sum += n;
      const k = Math.min(1, n / 160) * (ramp.length - 1), a = Math.floor(Math.min(k, ramp.length - 2)), f = k - a, j = 4 * (y * px + x);
      for (let c = 0; c < 3; c++) o[j + c] = ramp[a][c] + (ramp[a + 1][c] - ramp[a][c]) * f;
      o[j + 3] = 255;
    }
    return {img: jpg(o, px), mean: sum / (px * px)};
  };
  // a test view of check-skipping.mjs: the cutaway without and with skipping, pixels compared over both panes
  window.F_skipPair = (v, px, thumb) => {
    choose(v.stage); by('pairs').children[v.pair].click();
    if (v.gain !== window.__gain) { B.exaggerate(v.gain); window.__gain = v.gain; }
    quality(v.step === .75 ? {} : {step: v.step});
    by('mag').value = 100; by('compareMode').value = 'off'; by('arrows').checked = false; by('marks').checked = false;
    orbit(v.yaw, v.pitch); by('clip').value = v.clip;
    by('skip').checked = false; const a = render(v.mode, v.t, px);
    by('skip').checked = true; const b = render(v.mode, v.t, px);
    let n = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) n++;
    return {different: n, plain: jpg(pane(a, px, 1), px, thumb, .85), skip: jpg(pane(b, px, 1), px, thumb, .85)};
  };
  // difference against a reference pane: pixels whose colour moved by more than `tol` levels go red
  window.F_refDiff = (refUrl, url, tol) => new Promise(res => {
    const A = new Image(), Bm = new Image(); let k = 0;
    const go = () => {
      if (++k < 2) return;
      const px = A.width, c = document.createElement('canvas'); c.width = c.height = px; const x = c.getContext('2d');
      x.drawImage(A, 0, 0); const r = x.getImageData(0, 0, px, px).data;
      x.drawImage(Bm, 0, 0); const im = x.getImageData(0, 0, px, px), d = im.data; let n = 0, lit = 0;
      for (let i = 0; i < d.length; i += 4) {
        const diff = Math.max(Math.abs(d[i] - r[i]), Math.abs(d[i + 1] - r[i + 1]), Math.abs(d[i + 2] - r[i + 2]));
        if (r[i] + r[i + 1] + r[i + 2] > 60) lit++;
        if (diff > tol) { n++; d[i] = 255; d[i + 1] = 40; d[i + 2] = 40; } else { d[i] *= .45; d[i + 1] *= .45; d[i + 2] *= .45; }
      }
      x.putImageData(im, 0, 0); res({img: c.toDataURL('image/jpeg', .9), wrong: n, lit});
    };
    A.onload = Bm.onload = go; A.src = refUrl; Bm.src = url;
  });
  window.F_meta = () => {
    const m = {};
    for (const s of ['before', 'after']) {
      const b = RESECT[s];
      m[s] = {offsets: b.points.map(p => Math.hypot(p[3] - p[0], p[4] - p[1], p[5] - p[2])), held: b.held,
        spread: sensitivityData[s].points};
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    m.renderer = gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
    m.bands = [...by('bands').options].map(o => o.value);
    return m;
  };
  return 'ok';
}

// ------------------------------------------------------------------ what to render
const PX = 512, A9 = {stage: 'after', pair: 8, mag: 135};
const steps = n => Array.from({length: n}, (_, k) => k / (n - 1));
const seqs = [];
const seq = (name, list) => seqs.push({name, list});
// warp sweeps of the cutaway, pair 9 after resection (the view of the report's figures)
seq('sweep_off', steps(16).map(t => ({kind: 'shot', s: A9, mode: 'off', t, which: 1})));
seq('sweep_tissue', steps(16).map(t => ({kind: 'shot', s: A9, mode: 'tissue', t, which: 1})));
seq('pre_off', [{kind: 'shot', s: A9, mode: 'off', t: 1, which: 0}]);
// a slow orbit with tissue colours, for the credits background
seq('orbit_tissue', steps(36).map(k => ({kind: 'shot', s: {...A9, mag: 110, orbit: [-.6 + 1.2 * k, .15 * Math.sin(k * 6.283)]}, mode: 'tissue', t: 1, which: 1})));
// part 2: the oblique plane through a pair, MRI left, ultrasound right, landmark rings on
for (const [nm, st, pair] of [['plane_after9', 'after', 8], ['plane_after_small', 'after', -1], ['plane_before_big', 'before', -2]])
  seq(nm, [0, 2].map(which => ({kind: 'shot', s: {stage: st, pair, plane: true, marks: true}, mode: 'off', t: 1, which})));
// part 5: sensitivity, spread of the 12 refits and the effect of leaving pair 9 out, over the warp
seq('sens_spread', steps(10).map(t => ({kind: 'shot', s: A9, mode: 'sensitivity', t, which: 1})));
seq('sens_effect', steps(10).map(t => ({kind: 'shot', s: {...A9, effect: true}, mode: 'sensitivity', t, which: 1})));
seq('marks9', [{kind: 'shot', s: {...A9, marks: true}, mode: 'off', t: 1, which: 1}, {kind: 'shot', s: {...A9, marks: true}, mode: 'off', t: 1, which: 0}]);
// part 6: samples per pixel without and with skipping (view of check-skipping's load test: pair 1, cut 0)
seq('counts', [false, true].map(skip => ({kind: 'counts', s: {stage: 'after', pair: 0, skip}})));
// part 7: the shading ladder (unlit, diffuse, + highlight, + shadows) and the step sizes vs the reference
const V7 = {stage: 'after', pair: 0, clip: 85};
seq('shading', [3, 2, 1, 0].map(sh => ({kind: 'shot', s: {...V7, quality: {shading: sh}}, mode: 'off', t: 1, which: 1})));
seq('steps', [['ref', {step: .05, refine: 8}, false, 8], ['6', {step: 6}, false, 1], ['3', {step: 3}, false, 1], ['1.5', {step: 1.5}, false, 1],
  ['0.75', {step: .75}, false, 1], ['0.1875', {step: .1875}, true, 4]].map(([n, q, skip, tiles]) => ({kind: 'shot', s: {...V7, quality: q, skip}, mode: 'off', t: 1, which: 1, tiles, tag: n})));
// part 8: the third pane (hidden motion, image difference) and arrows with/without the depth test
seq('hidden_sweep', steps(12).map(t => ({kind: 'shot', s: {...A9, compare: 'hidden'}, mode: 'off', t, which: 2})));
seq('hidden_before', [{kind: 'shot', s: {...A9, stage: 'before', pair: -2, compare: 'hidden'}, mode: 'off', t: 1, which: 2}]);
seq('diff', [{kind: 'shot', s: {...A9, compare: 'diff'}, mode: 'off', t: 1, which: 2}]);
seq('arrows', [true, false].map(hide => ({kind: 'shot', s: {...A9, arrows: true, hide, arrowScale: 3}, mode: 'off', t: 1, which: 1})));
// part 10: the 1,024 views of check-skipping.mjs, each drawn without and with skipping and compared pixel by pixel
const views = [], orbits = [[0, 0], [-.5, 1.6], [2.1, -1], [1.1, .4]], clips = [-25, 0, 30, 85];
for (const stage of ['before', 'after']) for (const pair of ['first', 'mid'])
  for (const [yaw, pitch] of orbits) for (const clip of clips) for (const t of [0, .37, 1]) for (const mode of ['tissue', 'motion', 'sensitivity', 'off'])
    views.push({stage, pair, gain: 1, step: .75, yaw, pitch, clip, t, mode});
for (const step of [3, .1875]) for (const stage of ['before', 'after'])
  for (const [yaw, pitch] of orbits) for (const clip of [0, 85]) for (const t of [0, 1]) for (const mode of ['off', 'tissue'])
    views.push({stage, pair: 'first', gain: 1, step, yaw, pitch, clip, t, mode});
for (const stage of ['before', 'after']) for (const [yaw, pitch] of orbits) for (const clip of [0, 85]) for (const t of [.37, 1])
  for (const mode of ['tissue', 'motion', 'sensitivity', 'off']) views.push({stage, pair: 'first', gain: 4, step: .75, yaw, pitch, clip, t, mode});

// ------------------------------------------------------------------ Chrome over DevTools
const binary = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome'].find(p => p && existsSync(p));
const profile = mkdtempSync(join(tmpdir(), 'film-'));
const chrome = spawn(binary, ['--headless=new', '--no-first-run', '--disable-background-networking', '--remote-debugging-port=0',
  '--window-size=1500,1100', '--user-data-dir=' + profile, 'about:blank'], {stdio: 'ignore'});
const pause = ms => new Promise(r => setTimeout(r, ms));
let socket;
const t0 = Date.now(), log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s]`, ...a);
try {
  const portFile = join(profile, 'DevToolsActivePort'); let address;
  for (let i = 0; i < 150 && !address; i++) {
    await pause(200);
    const l = existsSync(portFile) ? readFileSync(portFile, 'utf8').split('\n') : [];
    if (l[1]) address = `ws://127.0.0.1:${l[0].trim()}${l[1].trim()}`;
  }
  socket = new WebSocket(address);
  await new Promise((res, rej) => { socket.onopen = res; socket.onerror = () => rej(Error('No DevTools connection')); });
  const pending = new Map(); let id = 0;
  socket.onmessage = ({data}) => { const m = JSON.parse(data), w = pending.get(m.id); if (!w) return; pending.delete(m.id); m.error ? w.reject(Error(m.error.message)) : w.resolve(m.result); };
  const call = (method, params = {}, sessionId) => new Promise((res, rej) => { pending.set(++id, {resolve: res, reject: rej}); socket.send(JSON.stringify({id, method, params, sessionId})); });
  const url = pathToFileURL(join(here, '..', '..', 'index.html')).href + '#benchmark';
  const {targetId} = await call('Target.createTarget', {url});
  const {sessionId} = await call('Target.attachToTarget', {targetId, flatten: true});
  const ev = async expression => {
    const {result, exceptionDetails} = await call('Runtime.evaluate', {expression, returnByValue: true, awaitPromise: true}, sessionId);
    if (exceptionDetails) throw Error(exceptionDetails.exception?.description || exceptionDetails.text);
    return result.value;
  };
  while (!(await ev('!!window.benchCase'))) await pause(300);
  await ev(`(${install})()`);
  const meta = await ev('F_meta()'); log(meta.renderer);
  // pair -1 = smallest offset, -2 = largest
  const pairIx = (st, p) => p >= 0 ? p : (o => o.indexOf(p === -1 ? Math.min(...o) : Math.max(...o)))(meta[st].offsets);
  const save = (dir, name, dataUrl) => { mkdirSync(join(out, dir), {recursive: true}); writeFileSync(join(out, dir, name), Buffer.from(dataUrl.split(',')[1], 'base64')); };
  const index = {meta, seqs: {}};
  for (const {name, list} of seqs) {
    if (only && !only.includes(name)) continue;
    const info = [];
    for (const [k, f] of list.entries()) {
      const s = {...f.s, pair: pairIx(f.s.stage || 'after', f.s.pair ?? 8)};
      if (f.kind === 'counts') { const r = await ev(`F_counts(${JSON.stringify(s)},${PX})`); save(name, `${k}.jpg`, r.img); info.push({mean: r.mean, skip: s.skip}); }
      else { save(name, `${k}.jpg`, await ev(`F_shot(${JSON.stringify(s)},${JSON.stringify(f.mode)},${f.t},${PX},${f.which},${f.tiles || 1})`)); info.push({t: f.t, tag: f.tag, pair: s.pair, stage: s.stage || 'after'}); }
    }
    index.seqs[name] = info; log(name, list.length);
  }
  if (!only || only.includes('steps')) {         // red = pixels that differ from the reference
    const file = n => 'data:image/jpeg;base64,' + readFileSync(join(out, 'steps', n + '.jpg')).toString('base64');
    for (let k = 1; k < 6; k++) {
      const r = await ev(`F_refDiff(${JSON.stringify(file(0))},${JSON.stringify(file(k))},24)`);
      save('steps_err', `${k}.jpg`, r.img); index.seqs.steps[k].wrong = r.wrong; index.seqs.steps[k].lit = r.lit;
    }
    log('steps_err');
  }
  if (!only || only.includes('views')) {
    const pairsOf = {before: meta.before.offsets.length, after: meta.after.offsets.length}, vi = [];
    for (const [k, v] of views.entries()) {
      const q = {...v, pair: v.pair === 'first' ? 0 : Math.floor(pairsOf[v.stage] / 2)};
      const r = await ev(`F_skipPair(${JSON.stringify(q)},320,${k < 24 ? 320 : 160})`);
      save('views', `${k}a.jpg`, r.plain); save('views', `${k}b.jpg`, r.skip); vi.push({...q, different: r.different});
      if (k % 64 === 63) log('views', k + 1, 'differing so far', vi.filter(x => x.different).length);
    }
    index.views = vi;
  }
  writeFileSync(join(out, 'index.json'), JSON.stringify(index));
  log('done');
} finally {
  socket?.close(); chrome.kill(); await pause(500);
  try { rmSync(profile, {recursive: true, force: true, maxRetries: 5, retryDelay: 300}); } catch {}
}
