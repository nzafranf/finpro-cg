// Renders the panels used by the report figures, all from one camera, in installed Chrome.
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
  const {gl,display,draw,orbit,set}=window.benchCase;
  const SIZE=640;
  by('stage').value='after';by('stage').dispatchEvent(new Event('change'));
  by('pairs').children[8].click();          // pair 9, the largest offset after resection
  orbit(0,0);by('mag').value=135;by('clip').value=0;
  const reset=()=>{by('compareMode').value='off';by('arrows').checked=false;by('hideBehind').checked=true;
    by('arrowScale').value=1.5;by('skip').checked=false};
  // Copy pane i of the canvas into its own image, in the same JS turn as the draw.
  const panes=()=>{
    const n=display.width/SIZE,result=[];
    for(let i=0;i<n;i++){
      const c=document.createElement('canvas');c.width=c.height=SIZE;
      c.getContext('2d').drawImage(display,i*SIZE,0,SIZE,SIZE,0,0,SIZE,SIZE);
      result.push(c.toDataURL('image/png'));
    }
    return result;
  };
  const shots={};
  reset();draw('off',1,SIZE);[shots.pre,shots.warped]=panes();
  reset();draw('motion',1,SIZE);shots.motion=panes()[1];
  reset();draw('tissue',1,SIZE);shots.tissue=panes()[1];
  reset();by('effect').click();draw('sensitivity',1,SIZE);shots.omit=panes()[1];
  reset();by('spread').click();draw('sensitivity',1,SIZE);shots.spread=panes()[1];
  reset();by('compareMode').value='diff';by('arrows').checked=true;draw('off',1,SIZE);
  {const p=panes();shots.arrows=p[1];shots.difference=p[2]}
  reset();by('arrows').checked=true;by('hideBehind').checked=false;by('arrowScale').value=3;draw('off',1,SIZE);
  shots.arrowsNoDepth=panes()[1];
  reset();by('arrows').checked=true;by('arrowScale').value=3;draw('off',1,SIZE);shots.arrowsDepth=panes()[1];
  reset();by('compareMode').value='hidden';draw('off',1,SIZE);shots.hidden=panes()[2];

  // Main-march samples per pixel in the warped pane, without and with skipping.
  const counts=skip=>{
    reset();by('skip').checked=skip;set('checkPoint',2);draw('off',1,SIZE);set('checkPoint',0);
    const w=display.width,d=new Uint8Array(w*SIZE*4);
    gl.readPixels(0,0,w,SIZE,gl.RGBA,gl.UNSIGNED_BYTE,d);
    const v=new Array(SIZE*SIZE);
    for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){
      const i=4*((SIZE-1-y)*w+SIZE+x);    // readPixels starts at the bottom row; pane 1
      v[y*SIZE+x]=d[i]*256+d[i+1];
    }
    return v;
  };
  const samples={size:SIZE,plain:counts(false),skip:counts(true)};
  reset();draw('off',1,SIZE);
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
