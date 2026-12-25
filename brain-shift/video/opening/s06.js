// Part 6, 67-90 s: what empty-space skipping buys (page t = part t - 66.7), timed to lines/part06.json.
// Heat maps: the viewer's own sample counter (checkPoint 2) for one view, without and with skipping (frames/counts).
// 110.5 -> 6.0 samples per pixel: mean of the 12 views of check-accuracy.mjs (accuracy.json). 54.7 -> 22.6 ms: one test laptop.
// Then the 1,024 test views of check-skipping.mjs, rendered again by film_capture.mjs and compared pixel by pixel.
import {Panel, Text, Bar, Slides, tex, json, start, look, V, sm, win, lerp, fmt, TEAL, AMBER, ROSE, WHITE, GREY, YEL} from './screens.js';
const T0 = 66.7;
const heat = [tex('frames/counts/0.jpg'), tex('frames/counts/1.jpg')];
const P = heat.map(t => new Panel(2.1, 2.1).set(t));
const PL = [0, 1].map(() => new Text('', 24, WHITE, {world: true, unit: .0042}));
const head = new Text('', 34, WHITE).at(0, 470), sub = new Text('', 26, GREY).at(0, 428);
const avg = new Text('', 64, YEL, {weight: 700}).at(0, -400), avgU = new Text('samples per pixel · mean of 12 test views', 26, GREY).at(0, -455);
const ramp = new Text('0 ──── 160 checks along the ray', 22, GREY).at(0, 380);
const bars = [new Bar(0x5d6776, .55, .55), new Bar(0x22d3c5, .55, .55)];
const BL = [0, 1].map(() => new Text('', 26, WHITE, {world: true, unit: .0045}));
let M, S;
function update(t) {
  const p = t + T0;
  look(V(.15 * Math.sin(t * .13), .2, lerp(6.4, 6.1, sm(0, 23, t))), V(0, .05, 0));
  // heat maps, 67.0-79.6
  const hIn = sm(66.8, 67.6, p), hOut = sm(72.4, 73.4, p), gone = sm(79.4, 80.0, p);
  P.forEach((Q, i) => {
    Q.position.set((i ? 1 : -1) * lerp(1.25, 2.2, hOut), lerp(.05, .45, hOut), lerp(0, -1.2, hOut)); Q.rotation.y = (i ? -1 : 1) * lerp(.1, .3, hOut);
    Q.alpha(hIn * (1 - gone)); Q.highlight(i ? win(69.5, 72.6, p) : 0, TEAL);
    PL[i].position.copy(Q.position).add(V(0, -1.22, .1));
    PL[i].text(M ? `${i ? 'with' : 'without'} skipping · ${fmt(M[i].mean, 1)} per pixel in this view` : '').alpha(hIn * (1 - hOut));
  });
  const n = lerp(110.5, 6.0, sm(68.4, 71.0, p));
  avg.text(`${fmt(110.5, 1)} → ${fmt(n, 1)}`).alpha(hIn * (1 - hOut)); avgU.alpha(hIn * (1 - hOut) * .9);
  ramp.alpha(hIn * (1 - hOut) * .8);
  // frame time, 72.8-79.8
  const bIn = sm(72.9, 73.6, p) * (1 - gone), ms = [54.7, 22.6];
  bars.forEach((b, i) => {
    const g = sm(73.2 + i * 1.4, 74.4 + i * 1.4, p), h = ms[i] * .036 * g;
    b.position.set((i ? .55 : -.55), -1.15, .6); b.set(h, bIn);
    BL[i].position.set(b.position.x, -1.15 + h + .2, .8);
    BL[i].text(`${fmt(ms[i], 1)} ms\n${i ? 'with skipping' : 'original renderer'}`, i ? '#7fe6dc' : WHITE).alpha(bIn * sm(.3, .8, g));
  });
  // the 1,024 views, 79.8-90
  const sA = sm(79.6, 80.2, p);
  const r = S ? S.update((p - 80.0) * 1.35, sA) : null;
  head.text(p < 72.8 ? 'Checks per pixel' : p < 79.8 ? 'Frame time · one test laptop' : 'Same pictures?');
  sub.text(p < 72.8 ? 'each sample along a ray is one check' : p < 79.8 ? 'the cutaway, median of repeated frames' :
    r && r.done ? `${fmt(M.views.length, 0)} test views · ${fmt(r.bad, 0)} with any changed pixel` : 'every view drawn twice and compared pixel by pixel');
  head.alpha(sm(66.8, 67.6, p) * (1 - win(72.5, 73.1, p, .3) * .0)); sub.alpha(sm(67, 67.8, p) * .9);
}
start(23.3, update, json('frames/index.json').then(j => {
  M = j.seqs.counts; M.views = j.views;
  S = new Slides(j.views, {y: -.05, size: 1.55});
}));
