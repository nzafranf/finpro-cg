// Footage for the HyperFrames film (Sean, 23 Dec). Same machinery as capture_video.mjs, 15 fps.
//   node video/capture_video.mjs [shot ...]    writes video/frames/<shot>/<frame>.png
// Every frame is a picture the viewer draws; nothing is painted over it here.
// Then run `python -B video/make_video.py`. Set CHROME to use another browser binary.
import {spawn} from 'node:child_process';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const here=fileURLToPath(new URL('.',import.meta.url));
const FPS=15;   // film footage: the camera moves slowly, so 15 fps doubled to 30 looks the same
const ease=x=>.5-.5*Math.cos(Math.PI*Math.min(1,Math.max(0,x)));
// A slow side-to-side orbit, like a camera path. Radians around the default cutaway view.
const sway=(i,n,width=.32)=>width*Math.sin(2*Math.PI*i/n);

// Each shot: number of frames and the viewer state for frame i.
// stage: 'before' | 'after'; pair: 1-based landmark pair; t: warp amount 0..1;
// compare: 'off' | 'diff' | 'hidden'; plane: oblique MRI/MRI/ultrasound planes instead of the cutaway.
const shots={
  // Part 1, opening: the warp plays on the best cutaway (after resection, pair 9).
  'f-open':    {n:30*FPS,state:i=>({stage:'after',pair:9,t:ease((i-3*FPS)/(14*FPS)),yaw:sway(i,30*FPS,.3),pitch:.05,size:960})},
  // Part 2, problem and data (same states as capture_video.mjs).
  'p2-preop':  {n:10*FPS,state:i=>({stage:'after',pair:9,t:0,yaw:sway(i,10*FPS),pitch:.06,size:960})},
  'p2-shift':  {n:12*FPS,state:i=>({stage:'after',pair:9,t:ease((i-1.5*FPS)/(8*FPS)),yaw:0,size:960})},
  'p2-planes-9':{n:1,state:()=>({stage:'after',pair:9,t:1,plane:true,marks:true,size:600})},
  'p2-planes-3':{n:1,state:()=>({stage:'after',pair:3,t:1,plane:true,marks:true,size:600})},
  'p2-planes-b':{n:1,state:()=>({stage:'before',pair:6,t:1,plane:true,marks:true,size:600})},
  'p2-points': {n:12*FPS,state:i=>({stage:'after',pair:9,t:1,marks:true,yaw:sway(i,12*FPS,.28),size:960})},
  // Part 5, task A: sensitivity colours on the warped pane, all refits, then pair 9 omitted, then the warp to zero.
  'p5-spread': {n:15*FPS,state:i=>({stage:'after',pair:9,t:1,band:'sensitivity',yaw:sway(i,15*FPS,.22),size:960})},
  'p5-omit':   {n:14*FPS,state:i=>({stage:'after',pair:9,t:1,band:'sensitivity',omit:true,yaw:sway(i,14*FPS,.22),size:960})},
  'p5-scrub':  {n:9*FPS,state:i=>({stage:'after',pair:9,t:1-ease((i-FPS)/(6*FPS)),band:'sensitivity',omit:true,size:960})},
  // Part 6, task B.
  'p6-off':    {n:8*FPS,state:i=>({stage:'after',pair:9,t:1,skip:false,yaw:sway(i,8*FPS,.25),size:800})},
  'p6-on':     {n:8*FPS,state:i=>({stage:'after',pair:9,t:1,skip:true,yaw:sway(i,8*FPS,.25),size:800})},
  'p6-count-off':{n:1,state:()=>({stage:'after',pair:9,t:1,skip:false,cp:2,size:640})},
  'p6-count-on': {n:1,state:()=>({stage:'after',pair:9,t:1,skip:true,cp:2,size:640})},
  // Part 8, task D (capture_video.mjs states, shorter).
  'p8-pair':   {n:12*FPS,state:i=>({stage:'after',pair:9,t:ease((i-1.5*FPS)/(8*FPS)),size:880})},
  'p8-hidden': {n:14*FPS,state:i=>({stage:'after',pair:9,t:1,compare:'hidden',yaw:sway(i,14*FPS,.3),size:880})},
  'p8-stage-before':{n:12*FPS,state:i=>({stage:'before',pair:9,t:1,compare:'hidden',yaw:sway(i,12*FPS,.25),size:880})},
  'p8-stage-after': {n:12*FPS,state:i=>({stage:'after',pair:9,t:1,compare:'hidden',yaw:sway(i,12*FPS,.25),size:880})},
  'p8-diff':   {n:6*FPS,state:i=>({stage:'after',pair:9,t:1,compare:'diff',yaw:sway(i,12*FPS,.3),size:880})},
  'p8-arrows-off':{n:8*FPS,state:i=>({stage:'after',pair:9,t:1,arrows:true,hideBehind:false,arrowScale:3,mag:200,yaw:sway(i,8*FPS,.35),size:880})},
  'p8-arrows-on': {n:8*FPS,state:i=>({stage:'after',pair:9,t:1,arrows:true,hideBehind:true,arrowScale:3,mag:200,yaw:sway(i,8*FPS,.35),size:880})},
  'p8-all':    {n:6*FPS,state:i=>({stage:'after',pair:9,t:1,compare:'hidden',arrows:true,arrowScale:3,yaw:sway(i,12*FPS,.3)+.3,size:880})},
  // Part 11, limits: the warped cutaway with the points, slowly turning.
  'p11-end':   {n:20*FPS,state:i=>({stage:'after',pair:9,t:1,marks:true,yaw:-.35+.7*i/(20*FPS),pitch:.04,size:960})},
};

// Runs inside the page once. Defines window.__frame(state), which returns the whole canvas as PNG.
function install(){
  const by=id=>document.getElementById(id);
  const {gl,display,draw,orbit,quality,set}=window.benchCase;
  let current={};
  window.__frame=function(s){
    if(s.plane!==current.plane){by(s.plane?'planeView':'cutView').click();current={plane:s.plane}}
    if(s.stage!==current.stage){by('stage').value=s.stage;by('stage').dispatchEvent(new Event('change'))}
    if(s.stage!==current.stage||s.pair!==current.pair)by('pairs').children[s.pair-1].click();
    current={...s};
    by('compareMode').value=s.compare||'off';
    by('arrows').checked=!!s.arrows;
    by('hideBehind').checked=s.hideBehind!==false;
    by('arrowScale').value=s.arrowScale||1;
    by('marks').checked=!!s.marks;
    by('skip').checked=s.skip!==false; // same picture, faster (task B, checked by check-skipping.mjs)
    if(s.band==='sensitivity')by(s.omit?'effect':'spread').click();
    by('mag').value=s.mag||(s.plane?100:135);
    by('clip').value=s.clip||0;
    quality(s.q||{});
    orbit(s.yaw||0,s.pitch||0);
    if(s.cp)set('checkPoint',s.cp);
    draw(s.band||'off',s.t,s.size);
    const w=display.width,h=display.height,data=new Uint8Array(w*h*4);
    gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data);
    if(s.cp)set('checkPoint',0);
    if(gl.getError()||gl.isContextLost())throw Error('Invalid render');
    const c=document.createElement('canvas');c.width=w;c.height=h;
    const ctx=c.getContext('2d'),img=ctx.createImageData(w,h);
    for(let y=0;y<h;y++)img.data.set(data.subarray((h-1-y)*w*4,(h-y)*w*4),y*w*4);  // bottom row first
    for(let k=3;k<img.data.length;k+=4)img.data[k]=255;
    ctx.putImageData(img,0,0);
    return c.toDataURL('image/png');
  };
  window.__pairs=()=>({before:RESECT.before.points.length,after:RESECT.after.points.length,
    mm:Object.fromEntries(['before','after'].map(s=>[s,RESECT[s].points.map(p=>Math.hypot(p[3]-p[0],p[4]-p[1],p[5]-p[2]))]))});
  return true;
}

const wanted=process.argv.slice(2);
const names=wanted.length?wanted:Object.keys(shots);
for(const n of names)if(!shots[n])throw Error('Unknown shot '+n);

const binary=[process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome','/usr/bin/chromium'].find(p=>p&&existsSync(p));
if(!binary)throw Error('Chrome not found. Set CHROME to its path.');
const profile=mkdtempSync(join(tmpdir(),'video-'));
const chrome=spawn(binary,['--headless=new','--no-first-run','--disable-background-networking',
  '--remote-debugging-port=0','--window-size=1500,1100','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
const pause=ms=>new Promise(r=>setTimeout(r,ms));
let socket;
try{
  const portFile=join(profile,'DevToolsActivePort');let address;
  for(let i=0;i<150&&!address;i++){
    await pause(200);
    const lines=existsSync(portFile)?readFileSync(portFile,'utf8').split('\n'):[];
    if(lines[1])address=`ws://127.0.0.1:${lines[0].trim()}${lines[1].trim()}`;
  }
  if(!address)throw Error('Chrome did not start');
  socket=new WebSocket(address);
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=()=>reject(Error('No DevTools connection'))});
  const pending=new Map();let id=0;
  socket.onmessage=({data})=>{
    const m=JSON.parse(data),waiting=pending.get(m.id);if(!waiting)return;
    pending.delete(m.id);m.error?waiting.reject(Error(m.error.message)):waiting.resolve(m.result);
  };
  const call=(method,params={},sessionId)=>new Promise((resolve,reject)=>{
    pending.set(++id,{resolve,reject});socket.send(JSON.stringify({id,method,params,sessionId}))});
  const url=pathToFileURL(join(here,'..','..','index.html')).href+'#benchmark';
  const {targetId}=await call('Target.createTarget',{url});
  const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
  const evaluate=async expression=>{
    const {result,exceptionDetails}=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true},sessionId);
    if(exceptionDetails)throw Error(exceptionDetails.exception?.description||exceptionDetails.text);
    return result.value;
  };
  while(!(await evaluate('document.readyState==="complete"&&!!window.benchCase')))await pause(200);
  await evaluate(`(${install})()`);
  writeFileSync(join(here,'frames-film','pairs.json'),JSON.stringify(await evaluate('window.__pairs()')));
  for(const name of names){
    const dir=join(here,'frames-film',name);mkdirSync(dir,{recursive:true});
    const began=Date.now(),{n,state}=shots[name];
    for(let i=0;i<n;i++){
      const png=await evaluate(`window.__frame(${JSON.stringify(state(i))})`);
      writeFileSync(join(dir,String(i).padStart(5,'0')+'.png'),Buffer.from(png.split(',')[1],'base64'));
    }
    console.log(name.padEnd(18),n,'frames',((Date.now()-began)/1000).toFixed(1)+' s');
  }
}finally{
  socket?.close();chrome.kill();await pause(500);
  try{rmSync(profile,{recursive:true,force:true,maxRetries:5,retryDelay:300})}catch{}
}
