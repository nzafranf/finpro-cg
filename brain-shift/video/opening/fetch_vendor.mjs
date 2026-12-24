// Downloads three.js (MIT) into vendor/ for the opening animation. Run once: node fetch_vendor.mjs
import {mkdirSync, writeFileSync, existsSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const V = '0.170.0', base = `https://unpkg.com/three@${V}/`;
const files = {
  'three.module.js': 'build/three.module.js',
  'addons/lines/Line2.js': 'examples/jsm/lines/Line2.js',
  'addons/lines/LineSegments2.js': 'examples/jsm/lines/LineSegments2.js',
  'addons/lines/LineGeometry.js': 'examples/jsm/lines/LineGeometry.js',
  'addons/lines/LineSegmentsGeometry.js': 'examples/jsm/lines/LineSegmentsGeometry.js',
  'addons/lines/LineMaterial.js': 'examples/jsm/lines/LineMaterial.js',
  'addons/environments/RoomEnvironment.js': 'examples/jsm/environments/RoomEnvironment.js',
};
for (const [to, from] of Object.entries(files)) {
  const out = join(here, 'vendor', to);
  if (existsSync(out)) continue;
  const r = await fetch(base + from);
  if (!r.ok) throw Error(`${from}: HTTP ${r.status}`);
  mkdirSync(dirname(out), {recursive: true});
  writeFileSync(out, await r.text());
  console.log('fetched', to);
}
