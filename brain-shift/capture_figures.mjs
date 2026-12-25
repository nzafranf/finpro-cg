// Renders every panel used by the report figures, in installed Chrome.
//   node capture_figures.mjs        writes figures/raw/*.png and figures/raw/samples.json
// Then run `python -B make_figures.py`. Set CHROME to use another browser binary.
import {spawn} from 'node:child_process';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const here=fileURLToPath(new URL('.',import.meta.url));
const out=join(here,'figures','raw');
mkdirSync(out,{recursive:true});

// Runs inside the page. Returns PNG data URLs of single panes, and sample counts.
async function capture(){
  while(!window.benchCase)await new Promise(r=>setTimeout(r,200));
  const by=id=>document.getElementById(id);
  const {gl,display,draw,orbit,set,quality}=window.benchCase;
  const choose=stage=>{by('stage').value=stage;by('stage').dispatchEvent(new Event('change'))};
  const reset=()=>{quality({});by('compareMode').value='off';by('arrows').checked=false;by('hideBehind').checked=true;
    by('arrowScale').value=1.5;by('skip').checked=false};

  // Draw, in tiles when one draw could be long enough for a GPU watchdog, and return
  // pane `which` as a PNG data URL. The canvas holds the panes side by side.
  function shot(mode,t,px,which,tiles=1){
    draw(mode,t,px);                       // sizes the canvas
    const width=display.width,data=new Uint8Array(width*px*4);
    if(tiles>1)gl.enable(gl.SCISSOR_TEST);
    const tw=width/tiles,th=px/tiles;
    for(let y=0;y<tiles;y++)for(let x=0;x<tiles;x++){
      if(tiles>1){gl.scissor(x*tw,y*th,tw,th);draw(mode,t,px)}
      const part=new Uint8Array(tw*th*4);
      gl.readPixels(x*tw,y*th,tw,th,gl.RGBA,gl.UNSIGNED_BYTE,part);
      for(let r=0;r<th;r++)data.set(part.subarray(r*tw*4,(r+1)*tw*4),((y*th+r)*width+x*tw)*4);
    }
    gl.disable(gl.SCISSOR_TEST);
    if(gl.getError()||gl.isContextLost())throw Error('Invalid render');
    const c=document.createElement('canvas');c.width=c.height=px;
    const ctx=c.getContext('2d'),img=ctx.createImageData(px,px);
    for(let y=0;y<px;y++)for(let x=0;x<px;x++){
      const i=4*((px-1-y)*width+which*px+x),o=4*(y*px+x);   // readPixels starts at the bottom row
      img.data[o]=data[i];img.data[o+1]=data[i+1];img.data[o+2]=data[i+2];img.data[o+3]=255;
    }
    ctx.putImageData(img,0,0);
    return c.toDataURL('image/png');
  }
  const shots={};

  // Figure 1, 4 and 5: after resection, pair 9, zoom 135%, cut 0.
  choose('after');by('pairs').children[8].click();orbit(0,0);by('mag').value=135;by('clip').value=0;
  const BIG=960;
  const amounts=[0,1/3,2/3,1];
  for(const [row,mode,setup,pane] of [
    ['mri','off',()=>{},1],
    ['tissue','tissue',()=>{},1],
    ['sens','sensitivity',()=>by('effect').click(),1],
    ['hidden','off',()=>{by('compareMode').value='hidden'},2]]){
    amounts.forEach((t,k)=>{reset();setup();shots[`${row}${k}`]=shot(mode,t,BIG,pane)});
  }
  reset();shots.pre=shot('off',1,BIG,0);
  reset();by('compareMode').value='diff';shots.difference=shot('off',1,BIG,2);
  reset();by('compareMode').value='hidden';shots.hidden=shot('off',1,BIG,2);
  // Arrows have a fixed width in pixels, so they are drawn at 640 px to stay legible when printed.
  // An oblique view of pair 1, where the surface hides over a quarter of the arrow pixels.
  by('pairs').children[0].click();by('mag').value=135;orbit(.35,-.4);
  reset();by('arrows').checked=true;by('hideBehind').checked=false;by('arrowScale').value=3;
  shots.arrowsNoDepth=shot('off',1,640,1);
  reset();by('arrows').checked=true;by('arrowScale').value=3;shots.arrowsDepth=shot('off',1,640,1);
  by('pairs').children[8].click();orbit(0,0);by('mag').value=135;

  // Main-march samples per pixel in the warped pane, without and with skipping.
  const SMALL=640;
  const counts=skip=>{
    reset();by('skip').checked=skip;set('checkPoint',2);draw('off',1,SMALL);set('checkPoint',0);
    const w=display.width,d=new Uint8Array(w*SMALL*4);
    gl.readPixels(0,0,w,SMALL,gl.RGBA,gl.UNSIGNED_BYTE,d);
    const v=new Array(SMALL*SMALL);
    for(let y=0;y<SMALL;y++)for(let x=0;x<SMALL;x++){
      const i=4*((SMALL-1-y)*w+SMALL+x);
      v[y*SMALL+x]=d[i]*256+d[i+1];
    }
    return v;
  };
  const samples={size:SMALL,plain:counts(false),skip:counts(true)};

  // Figure 2: the view of the ray-step timing in check-accuracy.mjs (after resection,
  // first pair, default camera, cut 85), at each step and against the reference.
  choose('after');by('pairs').children[0].click();orbit(0,0);by('mag').value=100;by('clip').value=85;
  for(const [name,q,skip] of [['step6',{step:6},false],['step3',{step:3},false],['step1.5',{step:1.5},false],
    ['step0.75',{step:.75},false],['step0.1875',{step:.1875},true],['reference',{step:.05,refine:8},false]]){
    reset();quality(q);by('skip').checked=skip;
    shots[name]=shot('off',1,SMALL,1,q.step<.3?8:1);
  }
  reset();by('mag').value=100;draw('off',1,SMALL);
  const ext=gl.getExtension('WEBGL_debug_renderer_info');
  return {shots,samples,renderer:gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER)};
}

const binary=[process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome','/usr/bin/chromium'].find(p=>p&&existsSync(p));
if(!binary)throw Error('Chrome not found. Set CHROME to its path.');
const profile=mkdtempSync(join(tmpdir(),'figures-'));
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
  const url=pathToFileURL(join(here,'index.html')).href+'#benchmark';
  const {targetId}=await call('Target.createTarget',{url});
  const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
  const evaluate=expression=>call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true},sessionId);
  while(!(await evaluate('document.readyState==="complete"')).result.value)await pause(100);
  const {result,exceptionDetails}=await evaluate(`(${capture})()`);
  if(exceptionDetails)throw Error(exceptionDetails.exception?.description||exceptionDetails.text);
  const {shots,samples,renderer}=result.value;
  for(const [name,url] of Object.entries(shots))writeFileSync(join(out,name+'.png'),Buffer.from(url.split(',')[1],'base64'));
  writeFileSync(join(out,'samples.json'),JSON.stringify({renderer,...samples}));
  console.log(renderer);
  console.log('Wrote',Object.keys(shots).length,'panes and samples.json to',out);
}finally{
  socket?.close();chrome.kill();await pause(500);
  try{rmSync(profile,{recursive:true,force:true,maxRetries:5,retryDelay:300})}catch{}
}
