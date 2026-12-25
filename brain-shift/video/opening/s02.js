// Part 2, 6-24 s (page t = part t - 6.0), timed to tts.py's part02 lines. The viewer's oblique plane through a landmark
// pair (frames/plane_*: MRI left, ultrasound right, rings on the marked points), then every pair's offset as bars.
// Data: RESECT Case 1, expert landmarks in MRI and intra-operative ultrasound (Xiao et al. 2017, CC BY 4.0).
import {Panel, Text, Bar, tex, json, start, look, V, sm, win, lerp, fmt, TEAL, AMBER, ROSE, WHITE, GREY, YEL} from './screens.js';
const T0 = 6.0;
const big = [tex('frames/plane_after9/0.jpg'), tex('frames/plane_after9/1.jpg')], small = [tex('frames/plane_after_small/0.jpg'), tex('frames/plane_after_small/1.jpg')];
const SZ = 2.0, L = new Panel(SZ, SZ), R = new Panel(SZ, SZ);
const LL = new Text('pre-operative MRI', 26, AMBER, {world: true, unit: .0042}), RL = new Text('ultrasound during surgery', 26, TEAL, {world: true, unit: .0042});
const head = new Text('', 34, WHITE).at(0, 470), sub = new Text('', 26, GREY).at(0, 428);
const num = new Text('', 40, YEL, {weight: 700}), numU = {text() { return this; }, at() { return this; }, alpha() {}};
const bB = Array.from({length: 15}, () => new Bar(0xffb23e, .12, .12)), bA = Array.from({length: 12}, () => new Bar(0x22d3c5, .12, .12));
const tB = new Text('15 pairs before resection', 24, AMBER, {world: true, unit: .0042}), tA = new Text('12 after', 24, TEAL, {world: true, unit: .0042});
let M;
function update(t) {
  const p = t + T0;
  look(V(.1 * Math.sin(t * .2), .2, lerp(6.2, 5.9, sm(6, 24, p))), V(0, .05, 0));
  const a = sm(6.0, 6.6, p), barsOn = sm(19.2, 20.0, p);
  const sm2 = p > 16.5;
  L.set(sm2 ? small[0] : big[0]); R.set(sm2 ? small[1] : big[1]);
  [L, R].forEach((P, i) => {
    P.position.set((i ? 1 : -1) * lerp(1.12, 1.9, barsOn), lerp(.15, .75, barsOn), lerp(0, -1.6, barsOn)); P.rotation.y = (i ? -1 : 1) * lerp(.06, .35, barsOn);
    P.alpha(a * (1 - .6 * barsOn) * (1 - win(16.2, 16.8, p, .3) * .7)); P.highlight(win(13.4, 16.3, p) * .7 + win(16.7, 19.2, p) * .7, YEL);
  });
  LL.position.copy(L.position).add(V(0, -SZ / 2 - .14, .05)); RL.position.copy(R.position).add(V(0, -SZ / 2 - .14, .05));
  LL.alpha(a * (1 - barsOn)); RL.alpha(a * (1 - barsOn));
  if (M) {
    const after = M.after.offsets, i9 = 8, iS = after.indexOf(Math.min(...after));
    const k = p < 16.6 ? i9 : iS;
    num.text(`${fmt(after[k], 1)} mm apart · pair ${k + 1} after resection`).at(0, -480).alpha(win(13.6, 19.2, p) * (1 - win(16.3, 16.9, p, .3)));
    numU.text(`pair ${k + 1} after resection · MRI point to ultrasound point`).at(0, -425).alpha(num.material.opacity * .9);
    const all = [...M.before.offsets.map((v, i) => [v, 0, i]), ...M.after.offsets.map((v, i) => [v, 1, i])];
    all.forEach(([v, s, i], j) => {
      const b = s ? bA[i] : bB[i], x = -2.0 + j * .15 + s * .3, g = sm(19.4 + j * .05, 20.0 + j * .05, p);
      b.position.set(x, -1.15, .6); b.set(v * .11 * g, barsOn);
    });
    tB.position.set(-2.0 + 7 * .15, -1.35, .7); tA.position.set(-2.0 + 21 * .15 + .3, -1.35, .7);
  }
  tB.alpha(barsOn); tA.alpha(barsOn);
  head.text('Matched points: the same spot, marked twice'); sub.text('RESECT Case 1 · experts marked each point in the MRI and in the ultrasound');
  head.alpha(a); sub.alpha(a * .9);
}
start(18.5, update, json('frames/index.json').then(j => { M = j.meta; }));
