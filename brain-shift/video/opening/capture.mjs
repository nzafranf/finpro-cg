// Renders the opening animation to PNG frames with headless Chrome, then to an MP4 with ffmpeg.
//   node fetch_vendor.mjs                      once, downloads three.js into vendor/
//   node capture.mjs --stills 2,8,14           a few stills into stills/ (add --scale 0.5 for a quick look)
//   node capture.mjs                           every frame at 30 fps into frames/, then opening.mp4
// Set CHROME to the browser binary (on Linux without a GPU, a wrapper with the llvmpipe flags).
import {spawn, spawnSync} from 'node:child_process';
import {createServer} from 'node:http';
import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, extname, join, normalize} from 'node:path';
import {fileURLToPath} from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const arg = (name, fallback) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : fallback; };
const scale = +arg('scale', 1), fps = 30, stills = arg('stills', ''), page = arg('page', 'index.html'), out = arg('out', 'opening.mp4');

const types = {'.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg'};
const server = createServer((req, res) => {
  const path = normalize(join(here, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
  if (!path.startsWith(here) || !existsSync(path)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, {'content-type': types[extname(path)] || 'application/octet-stream'}); res.end(readFileSync(path));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const binary = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => p && existsSync(p));
if (!binary) throw Error('Chrome not found. Set CHROME to its path.');
const profile = mkdtempSync(join(tmpdir(), 'opening-'));
const chrome = spawn(binary, ['--headless=new', '--no-first-run', '--disable-background-networking', '--hide-scrollbars',
  '--remote-debugging-port=0', `--window-size=${Math.round(1920 * scale)},${Math.round(1080 * scale)}`, '--user-data-dir=' + profile, 'about:blank'], {stdio: 'ignore'});
const pause = ms => new Promise(r => setTimeout(r, ms));
let socket;
try {
  const portFile = join(profile, 'DevToolsActivePort'); let address;
  for (let i = 0; i < 150 && !address; i++) {
    await pause(200);
    const lines = existsSync(portFile) ? readFileSync(portFile, 'utf8').split('\n') : [];
    if (lines[1]) address = `ws://127.0.0.1:${lines[0].trim()}${lines[1].trim()}`;
  }
  if (!address) throw Error('Chrome did not start');
  socket = new WebSocket(address);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = () => reject(Error('No DevTools connection')); });
  const pending = new Map(); let id = 0;
  socket.onmessage = ({data}) => { const m = JSON.parse(data), w = pending.get(m.id); if (!w) return;
    pending.delete(m.id); m.error ? w.reject(Error(m.error.message)) : w.resolve(m.result); };
  const call = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    pending.set(++id, {resolve, reject}); socket.send(JSON.stringify({id, method, params, sessionId})); });
  const {targetId} = await call('Target.createTarget', {url: `http://127.0.0.1:${port}/${page}?scale=${scale}`});
  const {sessionId} = await call('Target.attachToTarget', {targetId, flatten: true});
  await call('Runtime.enable', {}, sessionId);
  const evaluate = async expression => {
    const {result, exceptionDetails} = await call('Runtime.evaluate', {expression, returnByValue: true, awaitPromise: true}, sessionId);
    if (exceptionDetails) throw Error(exceptionDetails.exception?.description || exceptionDetails.text);
    return result.value;
  };
  let ok = false;
  for (let i = 0; i < 300 && !ok; i++) { await pause(200); try { ok = await evaluate('window.ready === true'); } catch {} }
  if (!ok) throw Error('The page did not get ready: ' + await evaluate('String(window.__error || "no error caught")').catch(e => e.message));
  console.log('renderer:', await evaluate(`(() => { const gl = document.querySelector('canvas').getContext('webgl2');
    const d = gl.getExtension('WEBGL_debug_renderer_info'); return d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'unknown'; })()`));
  const save = async (t, file) => writeFileSync(file, Buffer.from((await evaluate(`window.frame(${t})`)).split(',')[1], 'base64'));
  if (stills) {
    mkdirSync(join(here, 'stills'), {recursive: true});
    for (const t of stills.split(',').map(Number)) { await save(t, join(here, 'stills', `t${t.toFixed(1).padStart(5, '0')}.png`)); console.log('still', t); }
  } else {
    const dir = join(here, 'frames'); mkdirSync(dir, {recursive: true});
    const n = Math.round((await evaluate('window.DURATION')) * fps), began = Date.now();
    for (let i = 0; i < n; i++) {
      await save(i / fps, join(dir, String(i).padStart(5, '0') + '.png'));
      if (i % 90 === 0) console.log('frame', i, 'of', n, ((Date.now() - began) / 1000).toFixed(0) + ' s');
    }
    const ff = process.env.FFMPEG || 'ffmpeg';
    const r = spawnSync(ff, ['-v', 'error', '-y', '-framerate', String(fps), '-i', join(dir, '%05d.png'),
      '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo', '-shortest', '-c:v', 'libx264', '-crf', '16', '-preset', 'slow',
      '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', join(here, out)], {stdio: 'inherit'});
    if (r.status) throw Error('ffmpeg failed');
    console.log('wrote', out, n, 'frames');
  }
} finally {
  socket?.close(); chrome.kill(); server.close(); await pause(500);
  try { rmSync(profile, {recursive: true, force: true, maxRetries: 5, retryDelay: 300}); } catch {}
}
