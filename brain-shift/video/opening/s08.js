// Part 8, 14-75 s (page t = part t - 14.0), timed to lines/part08.json. Real viewer renders (frames/):
// the third pane in "hidden motion" mode over the warp, before resection, and 3D arrows with and without the depth test.
// Limits and shares: compare.json (moved >= 1 mm, changed < 8 of 255 levels; arrow pixels 648 -> 773 without the test).
import {Panel, Text, tex, json, start, look, V, sm, win, lerp, fmt, TEAL, AMBER, ROSE, WHITE, GREY, YEL} from './screens.js';
const T0 = 14.0;
const seq = (n, k) => Array.from({length: k}, (_, i) => tex(`frames/${n}/${i}.jpg`));
const pre = tex('frames/pre_off/0.jpg'), warp = seq('sweep_off', 16), hid = seq('hidden_sweep', 12), hidB = tex('frames/hidden_before/0.jpg'), arr = seq('arrows', 2);
const SZ = 1.55, P = [0, 1, 2].map(() => new Panel(SZ, SZ));
const PL = ['before (MRI)', 'warped · estimate', 'third pane'].map(s => new Text(s, 24, GREY, {world: true, unit: .0042}));
const BP = new Panel(1.3, 1.3), BPL = new Text('before resection', 22, GREY, {world: true, unit: .0042});
const AP = new Panel(2.55, 2.55), APL = new Text('', 26, WHITE, {world: true, unit: .0042});
const head = new Text('', 34, WHITE).at(0, 470), sub = new Text('', 26, GREY).at(0, 428);
const kT = new Text('■ teal: moved, and you can see it', 30, TEAL), kA = new Text('■ amber: moved ≥ 1 mm, the pictures hardly differ', 30, AMBER);
const share = new Text('amber ≈ 1/3 of the moved surface after resection · more than 2/5 before', 28, WHITE);
const lim = new Text('two limits we chose: moved ≥ 1 mm · changed < 8 of 255 levels\na measure of the pictures, not of what a person would notice', 26, GREY);
const cost = new Text('cost: at most about\na quarter more frame time\non one test laptop', 28, WHITE);
const back = new Text('', 64, AMBER, {weight: 700});
function update(t) {
  const p = t + T0;
  look(V(.12 * Math.sin(t * .09), .25, 6.1), V(0, .05, 0));
  // three panes 14.2-50.2
  const tri = sm(14.1, 14.9, p) * (1 - sm(49.8, 50.6, p));
  const third = sm(14.6, 15.6, p);
  const k = Math.round(11 * sm(17.4, 22.2, p));
  P[0].set(pre); P[1].set(warp[15]); P[2].set(hid[k]);
  const focus = sm(22.6, 23.6, p) * (1 - sm(49.5, 50.2, p));
  P.forEach((Q, i) => {
    const x = (i - 1) * (SZ + .2);
    Q.position.set(lerp(x, i === 2 ? .35 : x - 2.2, focus), lerp(.15, i === 2 ? .2 : .15, focus), lerp(i === 2 ? -1.5 * (1 - third) : 0, i === 2 ? .8 : -.8, focus));
    Q.rotation.y = lerp(0, i === 2 ? -.05 : .3, focus);
    Q.alpha(tri * (i === 2 ? third : 1) * (i === 2 ? 1 : 1 - .75 * focus)); Q.highlight(i === 2 ? win(17, 23, p) : 0, TEAL);
    PL[i].position.copy(Q.position).add(V(0, -SZ / 2 - .13, .05)); PL[i].alpha(Q.mat.opacity * .9);
  });
  // before resection beside it, 34.6-42.2
  BP.set(hidB).alpha(win(34.6, 50.2, p, .6)); BP.position.set(2.0, .45, .4); BP.rotation.y = -.25;
  BPL.position.set(2.0, .45 - .78, .45); BPL.alpha(BP.mat.opacity * .9);
  kT.at(0, -380).alpha(win(23.0, 50.2, p)); kA.at(0, -425).alpha(win(26.6, 50.2, p));
  share.at(0, -470).alpha(win(34.8, 42.3, p)); lim.at(0, -470).alpha(win(42.4, 50.2, p));
  // arrows 50.4-75
  const a = sm(50.3, 51.1, p), off = p > 63.0;
  AP.set(arr[off ? 1 : 0]).alpha(a); AP.position.set(-.75, -.02, 0); AP.rotation.y = .08;
  AP.highlight(win(58.4, 62.8, p) * .8 + win(63.1, 68.4, p), off ? AMBER : TEAL);
  APL.position.set(-.75, -.02 - 1.42, .05);
  APL.text(off ? 'depth test off: hidden parts come back' : p > 58.4 ? 'parts behind the surface in front are hidden' : 'each arrow: a 3D segment, from where the tissue was to where it is', off ? AMBER : WHITE).alpha(a);
  back.text('≈ 1 in 7').at(560, 80).alpha(win(64.2, 68.4, p)); cost.at(600, -120).alpha(sm(68.6, 69.4, p));
  head.text(p < 50.4 ? 'A third pane: hidden motion' : 'Arrows show the direction');
  sub.text(p < 50.4 ? 'for every pixel: how far that spot moved, and whether the picture changed' : 'after resection, pair 9 · arrows ×3');
  head.alpha(sm(14.1, 14.8, p) * (1 - win(50, 50.8, p, .4))); sub.alpha(head.material.opacity * .9);
}
start(61, update);
