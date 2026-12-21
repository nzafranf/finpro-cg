// Renders the frames for the video clips from the real viewer, in installed Chrome.
//   node video/capture_video.mjs [shot ...]    writes video/frames/<shot>/<frame>.png
// Every frame is a picture the viewer draws; nothing is painted over it here.
// Then run `python -B video/make_video.py`. Set CHROME to use another browser binary.
import {spawn} from 'node:child_process';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const here=fileURLToPath(new URL('.',import.meta.url));
const FPS=30;
const ease=x=>.5-.5*Math.cos(Math.PI*Math.min(1,Math.max(0,x)));
// A slow side-to-side orbit, like a camera path. Radians around the default cutaway view.
const sway=(i,n,width=.32)=>width*Math.sin(2*Math.PI*i/n);

// Each shot: number of frames and the viewer state for frame i.
// stage: 'before' | 'after'; pair: 1-based landmark pair; t: warp amount 0..1;
// compare: 'off' | 'diff' | 'hidden'; plane: oblique MRI/MRI/ultrasound planes instead of the cutaway.
const shots={
  // Part 2, problem and data.
  'p2-preop':  {n:10*FPS,state:i=>({stage:'after',pair:9,t:0,yaw:sway(i,10*FPS),pitch:.06,size:960})},
  'p2-shift':  {n:12*FPS,state:i=>({stage:'after',pair:9,t:ease((i-1.5*FPS)/(8*FPS)),yaw:0,size:960})},
  'p2-planes-9':{n:1,state:()=>({stage:'after',pair:9,t:1,plane:true,marks:true,size:600})},
  'p2-planes-3':{n:1,state:()=>({stage:'after',pair:3,t:1,plane:true,marks:true,size:600})},
  'p2-planes-b':{n:1,state:()=>({stage:'before',pair:6,t:1,plane:true,marks:true,size:600})},
  'p2-points': {n:12*FPS,state:i=>({stage:'after',pair:9,t:1,marks:true,yaw:sway(i,12*FPS,.28),size:960})},
  // Part 8, seeing the difference.
  'p8-pair':   {n:14*FPS,state:i=>({stage:'after',pair:9,t:ease((i-2*FPS)/(9*FPS)),size:880})},
  'p8-hidden': {n:20*FPS,state:i=>({stage:'after',pair:9,t:1,compare:'hidden',yaw:sway(i,20*FPS,.3),size:600})},
  'p8-stage-before':{n:16*FPS,state:i=>({stage:'before',pair:9,t:1,compare:'hidden',yaw:sway(i,16*FPS,.25),size:880})},
  'p8-stage-after': {n:16*FPS,state:i=>({stage:'after',pair:9,t:1,compare:'hidden',yaw:sway(i,16*FPS,.25),size:880})},
  'p8-diff':   {n:7*FPS,state:i=>({stage:'after',pair:9,t:1,compare:'diff',yaw:sway(i,14*FPS,.3),size:600})},
  'p8-arrows-off':{n:11*FPS,state:i=>({stage:'after',pair:9,t:1,arrows:true,hideBehind:false,arrowScale:3,mag:200,yaw:sway(i,11*FPS,.35),size:740})},
  'p8-arrows-on': {n:11*FPS,state:i=>({stage:'after',pair:9,t:1,arrows:true,hideBehind:true,arrowScale:3,mag:200,yaw:sway(i,11*FPS,.35),size:740})},
  'p8-all':    {n:7*FPS,state:i=>({stage:'after',pair:9,t:1,compare:'hidden',arrows:true,arrowScale:3,yaw:sway(i,14*FPS,.3)+.3,size:600})},
  // Part 1, opening: the shift playing back and forth.
  'p1-open':   {n:28*FPS,state:i=>({stage:'after',pair:9,t:ease(.5-.5*Math.cos(2*Math.PI*i/(14*FPS))),
    yaw:sway(i,28*FPS,.3),pitch:.05,mag:120,size:1000})},
  // Part 5, task A: sensitivity, all refits and pair 9 left out.
  'p5-spread': {n:18*FPS,state:i=>({stage:'after',pair:9,t:1,band:'sensitivity',yaw:sway(i,18*FPS,.28),size:880})},
  'p5-effect': {n:16*FPS,state:i=>({stage:'after',pair:9,t:1,band:'sensitivity',effect:true,yaw:sway(i,16*FPS,.28),size:880})},
  'p5-scrub':  {n:12*FPS,state:i=>({stage:'after',pair:9,t:1-ease((i-2*FPS)/(8*FPS)),band:'sensitivity',effect:true,size:880})},
  // Part 7, task C: the shading ladder, one shot per rung.
  ...Object.fromEntries([3,2,1,0].map(k=>['p7-shade-'+k,{n:14*FPS,state:i=>({stage:'after',pair:9,t:1,
    shading:k,yaw:sway(i,14*FPS,.3),size:450})}])),
  // Part 10, results: before and after resection, and the overlays.
  'p10-before':{n:12*FPS,state:i=>({stage:'before',pair:9,t:1,yaw:sway(i,12*FPS,.3),size:880})},
  'p10-after': {n:12*FPS,state:i=>({stage:'after',pair:9,t:1,yaw:sway(i,12*FPS,.3),size:880})},
  ...Object.fromEntries([['tissue',{band:'tissue'}],['motion',{band:'motion'}],['sens',{band:'sensitivity'}],
    ['hidden',{compare:'hidden'}]].map(([k,o])=>['p10-'+k,{n:16*FPS,state:i=>({stage:'after',pair:9,t:1,...o,
    yaw:sway(i,16*FPS,.3),size:450})}])),
  // Part 11, limits: the wider view, slowly turning.
  'p11-wide':  {n:24*FPS,state:i=>({stage:'after',pair:9,t:1,mag:100,yaw:-.45+.9*i/(24*FPS),pitch:.08,size:1000})},
  // Title strip: stills from different views.
  'title-strip':{n:8,state:i=>({stage:i<4?'after':'before',pair:[9,9,3,5,6,9,2,11][i],t:1,
    band:['off','tissue','sensitivity','motion','off','tissue','off','sensitivity'][i],
    compare:i===6?'hidden':'off',yaw:[0,-.3,.25,-.15,.3,0,-.2,.2][i],pitch:[.0,.12,-.05,.1,0,.08,0,-.1][i],size:640})},
};

// Runs inside the page once. Defines window.__frame(state), which returns the whole canvas as PNG.
function install(){
  const by=id=>document.getElementById(id);
  const {gl,display,draw,orbit}=window.benchCase;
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
    by('skip').checked=true;          // same picture, faster (task B, checked by check-skipping.mjs)
    if(s.band==='sensitivity')by(s.effect?'effect':'spread').click();
    window.benchCase.quality(s.shading===undefined?{}:{shading:s.shading});
    by('mag').value=s.mag||(s.plane?100:135);
    by('clip').value=s.clip||0;
    orbit(s.yaw||0,s.pitch||0);
    draw(s.band||'off',s.t,s.size);
    const w=display.width,h=display.height,data=new Uint8Array(w*h*4);
    gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data);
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
  const url=pathToFileURL(join(here,'..','index.html')).href+'#benchmark';
  const {targetId}=await call('Target.createTarget',{url});
  const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
  const evaluate=async expression=>{
    const {result,exceptionDetails}=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true},sessionId);
    if(exceptionDetails)throw Error(exceptionDetails.exception?.description||exceptionDetails.text);
    return result.value;
  };
  while(!(await evaluate('document.readyState==="complete"&&!!window.benchCase')))await pause(200);
  await evaluate(`(${install})()`);
  writeFileSync(join(here,'pairs.json'),JSON.stringify(await evaluate('window.__pairs()')));
  for(const name of names){
    const dir=join(here,'frames',name);mkdirSync(dir,{recursive:true});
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
