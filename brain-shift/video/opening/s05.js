// Part 5, 15-75 s: the viewer's sensitivity view (real renders, frames/), timed to lines/part05.json (page t = part t - 15.0).
// Spread of the 12 leave-one-out refits and the effect of omitting pair 9 (sensitivity.py; SENSITIVITY.md: 2.807 mm spread,
// 10.155 mm omission effect, 0.198 mm nested spread). Data: RESECT Case 1 (Xiao et al. 2017, CC BY 4.0).
import {Panel, Text, Bar, tex, json, start, look, V, sm, win, lerp, fmt, TEAL, AMBER, ROSE, WHITE, GREY, YEL} from './screens.js';
const T0 = 15.0, at = s => s - T0;                    // part clock -> page clock
const seq = (n, k) => Array.from({length: k}, (_, i) => tex(`frames/${n}/${i}.jpg`));
const spread = seq('sens_spread', 10), effect = seq('sens_effect', 10), marks = seq('marks9', 2), pre = tex('frames/pre_off/0.jpg');
const main = new Panel(2.6, 2.6), side = new Panel(1.5, 1.5);
const title = new Text('', 34, WHITE, {ax: .5}).at(0, 470), sub = new Text('', 26, GREY).at(0, 428);
const cap = new Text('', 30, WHITE, {ax: .5}).at(-330, -470), big = new Text('', 92, YEL, {weight: 700});
const unitTx = new Text('', 30, GREY);
const bars = Array.from({length: 12}, (_, i) => new Bar(i === 8 ? YEL : 0x5d6776, .16, .16));
const blabels = Array.from({length: 12}, (_, i) => new Text(String(i + 1), 22, GREY, {world: true, unit: .0045}));
const cmp = [new Bar(YEL, .42, .42), new Bar(0x22d3c5, .42, .42), new Bar(ROSE, .42, .42)];
const cmpL = [0, 1, 2].map(() => new Text('', 24, WHITE, {world: true, unit: .0045}));
let M;
function update(t) {
  const p = t + T0;                                     // narration times below are on the part clock
  // camera: slow push-in, a little drift
  look(V(lerp(.35, .15, sm(0, 60, t)) + .12 * Math.sin(t * .11), .2, lerp(6.3, 5.8, sm(0, 60, t))), V(.15, .05, 0));
  // --- main panel: spread sweep (15.4-30), effect of omitting pair 9 (30.4-44), then it steps back
  const sweep = k => Math.round(9 * k);
  const showEffect = p > 30.4;
  const k1 = sm(16.2, 21, p), k2 = sm(30.6, 34, p);
  main.set(showEffect ? effect[sweep(k2)] : spread[sweep(k1)]);
  const mainIn = sm(15, 15.8, p) * (1 - sm(43.6, 44.4, p) * .0);
  main.alpha(mainIn); main.position.set(lerp(-1.1, -1.25, sm(44, 46, p)), lerp(.05, .25, sm(44, 46, p)), 0);
  main.scale.setScalar(lerp(1, .62, sm(44, 46, p))); main.rotation.y = lerp(.12, .22, sm(44, 46, p));
  main.highlight(win(21, 24.5, p) + win(37.8, 44, p), win(37.8, 44, p) > 0 ? ROSE : YEL);
  // --- bars: one per refit's spread at the US point (the viewer's sensitivity data)
  const barsIn = sm(15.6, 18, p) * (1 - sm(30.0, 30.8, p));
  bars.forEach((b, i) => {
    const h = M ? M.after.spread[i] * .42 * sm(15.8 + i * .18, 16.6 + i * .18, p) : 0;
    b.position.set(.75 + i * .2, -1.0, 0); b.set(h, barsIn * (i === 8 ? 1 : lerp(1, .35, sm(24.2, 25, p))));
    blabels[i].position.set(.75 + i * .2, -1.12, .1); blabels[i].alpha(barsIn * .9);
  });
  // --- side panel: the MRI keeps all twelve pairs (33.2-37.8), then the landmark rings at pair 9 (37.8-44)
  side.position.set(1.6, .25, .2); side.rotation.y = -.18;
  side.set(p < 37.6 ? pre : marks[0]); side.alpha(win(33.0, 44.2, p, .6));
  side.highlight(win(37.8, 44, p), ROSE);
  // --- comparison bars (44.5-75): spread with all pairs, nested spread without pair 9, the miss of that prediction
  const cIn = sm(44.6, 45.6, p);
  const vals = M ? [M.after.spread[8], .198, M.after.held[8]] : [0, 0, 0];
  const grow = [sm(44.8, 46, p), sm(50.4, 52, p), sm(55, 57, p)];
  cmp.forEach((b, i) => {
    b.position.set(.35 + i * 1.15, -1.1, .3); b.set(vals[i] * .19 * grow[i], cIn * (grow[i] > 0 ? 1 : 0));
    cmpL[i].position.set(.35 + i * 1.15, -1.1 + vals[i] * .19 * grow[i] + .16, .4);
    cmpL[i].text([`${fmt(vals[0], 1)} mm\nspread, 12 refits`, `${fmt(vals[1], 2)} mm\nspread without pair 9`, `${fmt(vals[2], 1)} mm\nmiss without pair 9`][i], i === 2 ? '#ff8aa0' : WHITE);
    cmpL[i].alpha(cIn * sm(.2, .6, grow[i]));
  });
  // --- words
  const tl = p < 30.4 ? ['Sensitivity · 12 refits after resection', 'leave one pair out, refit, repeat'] :
    p < 44.5 ? ['Sensitivity · pair 9 left out', 'the MRI itself still uses all 12 pairs'] : ['Similar predictions can be wrong together', 'pair 9 kept out of every fit, then one more dropped'];
  title.text(tl[0]); sub.text(tl[1]);
  const ta = sm(15.2, 16, p) * (1 - win(29.9, 30.9, p, .5) * 0) ; title.alpha(ta); sub.alpha(ta * .9);
  cap.text(p < 21 ? 'warp 0 → 100%' : p < 30.4 ? 'yellow: the refits disagree most' : p < 37.8 ? 'colour: change when pair 9 is omitted' : 'held-out prediction vs MRI point');
  cap.alpha(sm(16, 16.8, p) * (1 - sm(43.8, 44.4, p)));
  cap.position.set(-330 * (1 - sm(44, 46, p)), -470, 0);
  // the one number of each beat
  let bn = '', bc = YEL, ba = 0;
  if (p > 24.2 && p < 30.2) { bn = M ? fmt(M.after.spread[8], 1) : ''; ba = win(24.2, 30.2, p); bc = YEL; }
  else if (p > 37.8 && p < 44.3) { bn = M ? fmt(M.after.held[8], 1) : ''; ba = win(37.8, 44.3, p); bc = ROSE; }
  const bx = p < 31 ? 560 : 640, by = p < 31 ? 120 : -300;
  big.text(bn, bc).alpha(ba).at(bx, by); unitTx.text(p < 31 ? 'mm spread at pair 9' : 'held-out miss · mm from the MRI point').alpha(ba).at(bx, by - 70);
}
start(60, update, json('frames/index.json').then(j => { M = j.meta; }));
