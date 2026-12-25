// Part 7, 20-75 s (page t = part t - 20.0), timed to lines/part07.json.
// The viewer's shading rungs (unlit, diffuse, + highlight, + shadows; Phong 1975 highlight, shadow ray of 6 taps)
// and the ray step against a 0.05 mm reference, rendered by film_capture.mjs. Red: pixels that differ from the
// reference in this view. Percentages: surface pixels wrong over the 12 views of check-accuracy.mjs (accuracy.json).
// Times: medians on one test laptop (accuracy-times.json).
import {Panel, Text, Bar, tex, json, start, look, V, sm, win, lerp, fmt, TEAL, AMBER, ROSE, WHITE, GREY, YEL} from './screens.js';
const T0 = 20.0;
const shade = [0, 1, 2, 3].map(i => tex(`frames/shading/${i}.jpg`));
const step = [0, 1, 2, 3, 4, 5].map(i => tex(`frames/steps/${i}.jpg`));
const err = [1, 2, 3, 4, 5].map(i => tex(`frames/steps_err/${i}.jpg`));
const SZ = 1.3;
const sp = shade.map(t => new Panel(SZ, SZ).set(t));
const sl = ['plain colour', '+ diffuse light', '+ highlight', '+ shadows'].map(s => new Text(s, 24, WHITE, {world: true, unit: .0042}));
const A = new Panel(2.15, 2.15), B = new Panel(1.9, 1.9), R = new Panel(2.15, 2.15);
const AL = new Text('', 26, WHITE, {world: true, unit: .0042}), BL = new Text('', 26, WHITE, {world: true, unit: .0042}), RL = new Text('reference · 0.05 mm steps', 26, GREY, {world: true, unit: .0042});
const pct = new Text('', 40, ROSE, {weight: 700}), pctU = {at() { return this; }, alpha() {}};
const head = new Text('', 34, WHITE).at(0, 470), sub = new Text('', 26, GREY).at(0, 428);
const taps = new Text('6 samples toward the light · the strongest shadow wins', 28, YEL);
const bars = [new Bar(0x5d6776, .5, .5), new Bar(0x22d3c5, .5, .5)], barL = [0, 1].map(() => new Text('', 24, WHITE, {world: true, unit: .0045}));
const ACC = 1, WRONG = {6: 16.974, .75: .953, .1875: .188};     // accuracy.json, steps[].visiblePercent
const wrong = s => WRONG[s];
function update(t) {
  const p = t + T0;
  look(V(.12 * Math.sin(t * .1), .25, 6.0), V(0, .05, 0));
  // shading ladder 20.2-35.4: each rung arrives on its word
  const on = [23.5, 24.7, 27.4, 28.8], ladderOut = sm(35.2, 36, p);
  sp.forEach((P, i) => {
    const a = lerp(.22 * sm(20.0, 20.8, p), 1, sm(on[i] - .3, on[i] + .3, p)) * (1 - ladderOut);
    const zoom = i === 3 ? sm(30.3, 31.2, p) * (1 - sm(34.6, 35.4, p)) : 0;
    P.position.set(lerp((i - 1.5) * (SZ + .15), 0, zoom), lerp(.1, .05, zoom), lerp(0, 1.2, zoom)); P.scale.setScalar(lerp(1, 1.25, zoom));
    P.alpha(a * (i === 3 ? 1 : 1 - .85 * sm(30.3, 31, p))); P.highlight(i === 3 ? win(30.6, 35, p) : 0, YEL);
    sl[i].position.set((i - 1.5) * (SZ + .15), .1 - SZ / 2 - .14, 0); sl[i].alpha(sm(on[i] - .3, on[i] + .3, p) * (1 - sm(30.3, 30.8, p)));
  });
  taps.at(0, -420).alpha(win(31.6, 35.2, p));
  // step sizes 35.6-55.4: 6 mm vs reference, then 0.75 mm vs reference; errors in red
  const s1 = sm(35.8, 36.6, p) * (1 - sm(55.2, 56, p));
  const showStd = p > 47.0, errOn = p > 41.5 && p < 46.8 || p > 50.5;
  A.position.set(-1.2, .12, 0); A.rotation.y = .1; R.position.set(1.2, .12, 0); R.rotation.y = -.1;
  A.set(showStd ? (errOn ? err[3] : step[4]) : (errOn ? err[0] : step[1])); A.alpha(s1 * (1 - win(46.6, 47.4, p, .4)));
  R.set(step[0]); R.alpha(s1);
  AL.position.set(-1.2, .12 - 1.24, .05); AL.text(showStd ? '0.75 mm steps (standard)' : '6 mm steps', showStd ? '#7fe6dc' : '#ff8aa0').alpha(s1);
  RL.position.set(1.2, .12 - 1.24, .05); RL.alpha(s1 * .9);
  const pv = showStd ? wrong(.75) : wrong(6), pa = (p > 42.6 && p < 46.8 ? win(42.6, 46.8, p) : 0) + (p > 50.2 ? win(50.2, 55.4, p) : 0);
  pct.text(`${fmt(pv, pv < 2 ? 2 : 1)}% of the surface looks wrong · 12 test views`, showStd ? '#7fe6dc' : '#ff8aa0').at(0, -488).alpha(pa); pctU.at(0, -420).alpha(pa * .9);
  // cost 55.6-75: frame time and error, the standard step vs four times finer with skipping
  const c = sm(55.8, 56.6, p);
  B.position.set(-1.6, .55, -.3); B.rotation.y = .2; B.set(err[4]); B.alpha(c * sm(59.5, 60.5, p));
  BL.position.set(-1.6, .55 - 1.12, -.2); BL.text(ACC ? `0.1875 mm + skipping · ${fmt(wrong(.1875), 2)}% wrong` : '').alpha(B.mat.opacity);
  const ms = [54.7, 47.4], gb = [sm(56, 57, p), sm(62.2, 63.4, p)];
  bars.forEach((b, i) => {
    const h = ms[i] * .036 * gb[i]; b.position.set(.7 + i * 1.05, -1.25, .4); b.set(h, c * (gb[i] > 0 ? 1 : 0));
    barL[i].position.set(.7 + i * 1.05, -1.25 + h + .22, .6);
    barL[i].text(i ? `${fmt(ms[1], 1)} ms\n0.1875 mm, skipping` : `${fmt(ms[0], 1)} ms\n0.75 mm, original`, i ? '#7fe6dc' : WHITE).alpha(c * sm(.3, .8, gb[i]));
  });
  head.text(p < 35.6 ? 'Lighting, one term at a time' : p < 55.6 ? 'How big should each step be?' : 'Finer steps, paid for by skipping');
  sub.text(p < 35.6 ? 'the same view, four shading rungs' : p < 55.6 ? 'red: differs from the reference in this view' : 'frame time on one test laptop · error vs the reference');
  head.alpha(sm(20, 20.8, p)); sub.alpha(sm(20.2, 21, p) * .9);
}
start(55, update);
