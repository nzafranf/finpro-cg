// Part 11, 30-45 s (page t = part t - 29.7): credits over the viewer orbiting the warped scan (frames/orbit_tissue).
import {Panel, Text, tex, start, look, V, sm, win, lerp, TEAL, AMBER, WHITE, GREY, YEL} from './screens.js';
const T0 = 29.7;
const orb = Array.from({length: 36}, (_, i) => tex(`frames/orbit_tissue/${i}.jpg`));
const P = new Panel(2.6, 2.6);
const title = new Text('Brain shift: showing where the brain may have moved', 30, WHITE).at(390, 330);
const team = [
  ['Muhammad Aldo Fahrezy', '2406423055', 'warp from matched points · sensitivity'],
  ['Naufal Zafran Fadil', '2406402542', 'empty-space skipping'],
  ['Sean Marcello Maheron', '2406401792', 'shading · step size and accuracy'],
  ['Ganesha Taqwa', '2406425640', 'comparison panes · arrows'],
].map(([n, id, w], i) => [new Text(n, 34, WHITE).at(390, 210 - i * 105), new Text(`${id} · ${w}`, 24, GREY).at(390, 170 - i * 105)]);
const data = new Text('Data: RESECT Case 1 (Xiao et al. 2017), CC BY 4.0\nCSCE604029 Computer Graphics · Universitas Indonesia · 2026', 22, GREY).at(390, -260);
const thanks = new Text('Thank you.', 96, TEAL, {weight: 700}).at(0, 0);
function update(t) {
  const p = t + T0;
  look(V(0, .15, 6.2), V(0, .05, 0));
  const k = Math.min(35, Math.floor(sm(29.7, 44.8, p) * 35.99));
  const out = sm(40.0, 40.8, p);
  P.set(orb[k]); P.position.set(lerp(-1.6, 0, out), .1, lerp(0, -2.5, out)); P.rotation.y = lerp(.28, 0, out);
  P.alpha(sm(29.7, 30.4, p) * (1 - .8 * out));
  title.alpha(sm(30.2, 31, p) * (1 - out));
  team.forEach(([a, b], i) => { const v = sm(31.0 + i * .9, 31.8 + i * .9, p) * (1 - out); a.alpha(v); b.alpha(v * .9); });
  data.alpha(sm(35, 35.8, p) * (1 - out));
  thanks.alpha(sm(40.5, 41.1, p));
}
start(15.3, update);
