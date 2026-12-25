// Part 10's two screens sections. Page clock q: 0-7.5 = part 13.3-20.8, 7.5-27.8 = part 54.7-75 (see edl/part10.json).
// 13.3-20.8: the 1,024 test views of check-skipping.mjs, drawn again by film_capture.mjs without and with skipping and
//            compared pixel by pixel, as an accelerating slideshow that ends on the count.
// 54.7-75:   pair 9 after resection: the largest offset, and the worst held-out prediction (RESECT Case 1, Xiao et al. 2017).
import {Panel, Text, Bar, Slides, tex, json, start, look, V, sm, win, lerp, fmt, TEAL, AMBER, ROSE, WHITE, GREY, YEL} from './screens.js';
const seq = (n, k) => Array.from({length: k}, (_, i) => tex(`frames/${n}/${i}.jpg`));
const tis = seq('sweep_tissue', 16), marks = seq('marks9', 2);
const head = new Text('', 34, WHITE).at(0, 470), sub = new Text('', 26, GREY).at(0, 428);
const fin = new Text('', 54, TEAL, {weight: 700}).at(0, -400);
const MP = new Panel(2.3, 2.3), ML = new Text('', 24, GREY, {world: true, unit: .0042});
const off = Array.from({length: 12}, (_, i) => new Bar(i === 8 ? YEL : 0x5d6776, .13, .13));
const held = Array.from({length: 12}, (_, i) => new Bar(i === 8 ? 0xff5f7e : 0x3c4654, .13, .13));
const nl = Array.from({length: 12}, (_, i) => new Text(String(i + 1), 20, GREY, {world: true, unit: .0042}));
const lgO = new Text('offset MRI → ultrasound', 22, YEL, {world: true, unit: .0042}), lgH = new Text('miss when left out of the fit', 22, '#ff8aa0', {world: true, unit: .0042});
const msg = new Text('', 26, WHITE, {world: true, unit: .0042});
let M, S;
function update(q) {
  const p = q < 7.5 ? q + 13.3 : q - 7.5 + 54.7;                   // part clock
  // ---------------- slideshow
  if (p < 30) {
    look(V(0, .15, 6.3), V(0, .02, 0));
    const a = sm(13.3, 13.7, p);
    const r = S ? S.update((p - 13.5) * 1.15, a) : null;
    head.text('Speed: with and without skipping'); sub.text('every test view drawn twice and compared pixel by pixel');
    head.alpha(a); sub.alpha(a * .9);
    fin.text(r && r.done ? `${fmt(M.views.length, 0)} test views · ${fmt(M.views.reduce((s, v) => s + v.different, 0), 0)} pixels changed` : '', r && r.bad ? ROSE : TEAL)
      .alpha(r && r.done ? sm(0, .3, p - 19.6) : 0);
    [MP, ML, ...off, ...held, ...nl, lgO, lgH, msg].forEach(o => o.visible = false);
    return;
  }
  if (S) S.update(0, 0);
  fin.alpha(0);
  // ---------------- pair 9
  look(V(.12 * Math.sin(p * .1), .2, 6.3), V(.2, .05, 0));
  const a = sm(54.6, 55.2, p);
  MP.visible = ML.visible = msg.visible = true;
  MP.set(p < 66.5 ? marks[0] : tis[Math.round(15 * sm(66.7, 69.5, p))]).alpha(a); MP.position.set(-1.35, .15, 0); MP.rotation.y = .14;
  MP.highlight(win(66.7, 70, p), WHITE);
  ML.position.set(-1.35, .15 - 1.3, .05); ML.text(p < 66.5 ? 'pair 9 · rings: MRI and ultrasound points' : 'warp 0 → 100%, tissue colours').alpha(a * .9);
  const og = sm(59.8, 61.2, p), hg = sm(61.9, 63.8, p);
  for (let i = 0; i < 12; i++) {
    const x = .45 + i * .22;
    off[i].position.set(x - .035, -1.0, 0); off[i].set(M ? M.after.offsets[i] * .12 * og : 0, a * (og > 0 ? 1 : 0) * (i === 8 ? 1 : .8));
    held[i].position.set(x + .035, -1.0, .15); held[i].set(M ? M.after.held[i] * .12 * hg : 0, a * (hg > 0 ? 1 : 0));
    nl[i].position.set(x, -1.12, .2); nl[i].alpha(a * sm(59.8, 60.4, p) * .9);
  }
  lgO.position.set(1.3, 1.05, 0); lgO.alpha(a * og); lgH.position.set(1.3, .9, 0); lgH.alpha(a * hg);
  // the viewer's own sentence for the held-out pair (landmark-view.js)
  msg.position.set(-1.35, -1.5, .05);
  msg.text(M ? `With pair 9 left out, the fit misses its MRI point by ${M.after.held[8].toFixed(2)} mm.` : '', '#ff8aa0').alpha(a * sm(70.0, 70.8, p));
  head.text(p < 66.7 ? 'The point in most of our pictures' : 'A convincing picture isn’t proof');
  sub.text(p < 66.7 ? 'after resection, pair 9: it moves the most, and it is predicted worst' : 'so the viewer shows the error next to it');
  head.alpha(a); sub.alpha(a * .9);
}
start(27.8, update, json('frames/index.json').then(j => { M = j.meta; M.views = j.views; S = new Slides(j.views, {y: -.05, size: 1.55}); }));
