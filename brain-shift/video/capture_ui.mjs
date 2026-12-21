// Records the real viewer page, controls and all, as a phone and as a laptop would show it.
//   node video/capture_ui.mjs <name> <phone|laptop> <seconds> [tissue|off|motion|compare]   writes video/frames/ui-<name>/<frame>.png
// The page is the app as shipped (index.html). Only the camera angle and the warp amount are set
// from here, through the same functions the page's own controls call.
import {spawn} from 'node:child_process';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const here=fileURLToPath(new URL('.',import.meta.url));
const [name='phone',device='phone',secondsArg='12',mode='tissue']=process.argv.slice(2);
const FPS=30,seconds=+secondsArg,frames=Math.round(seconds*FPS);
// A common phone (CSS pixels, device pixel ratio) and a laptop screen.
const screens={phone:{width:390,height:844,scale:3,mobile:true},laptop:{width:1440,height:900,scale:1.3333,mobile:false}};
const screen=screens[device];
const ease=x=>.5-.5*Math.cos(Math.PI*Math.min(1,Math.max(0,x)));

const binary=[process.env.CHROME,'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome'].find(p=>p&&existsSync(p));
const profile=mkdtempSync(join(tmpdir(),'ui-'));
const chrome=spawn(binary,['--headless=new','--no-first-run','--disable-background-networking','--hide-scrollbars',
  '--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
const pause=ms=>new Promise(r=>setTimeout(r,ms));
let socket;
try{
  const portFile=join(profile,'DevToolsActivePort');let address;
  for(let i=0;i<150&&!address;i++){
    await pause(200);
    const lines=existsSync(portFile)?readFileSync(portFile,'utf8').split('\n'):[];
    if(lines[1])address=`ws://127.0.0.1:${lines[0].trim()}${lines[1].trim()}`;
  }
  socket=new WebSocket(address);
  await new Promise((res,rej)=>{socket.onopen=res;socket.onerror=()=>rej(Error('No DevTools'))});
  const pending=new Map();let id=0;
  socket.onmessage=({data})=>{const m=JSON.parse(data),w=pending.get(m.id);if(!w)return;pending.delete(m.id);
    m.error?w.reject(Error(m.error.message)):w.resolve(m.result)};
  const call=(method,params={},sessionId)=>new Promise((res,rej)=>{pending.set(++id,{resolve:res,reject:rej});
    socket.send(JSON.stringify({id,method,params,sessionId}))});
  const {targetId}=await call('Target.createTarget',{url:'about:blank'});
  const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
  await call('Emulation.setDeviceMetricsOverride',{width:screen.width,height:screen.height,deviceScaleFactor:screen.scale,mobile:screen.mobile},sessionId);
  if(screen.mobile)await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5},sessionId);
  // #benchmark exposes the camera to scripts; the page and its controls are otherwise the same.
  await call('Page.navigate',{url:pathToFileURL(join(here,'..','index.html')).href+'#benchmark'},sessionId);
  const evaluate=async expression=>{
    const {result,exceptionDetails}=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true},sessionId);
    if(exceptionDetails)throw Error(exceptionDetails.exception?.description||exceptionDetails.text);
    return result.value;
  };
  while(!(await evaluate('document.readyState==="complete"&&!!window.benchCase')))await pause(200);
  await evaluate(`(()=>{const by=i=>document.getElementById(i);
    by('stage').value='after';by('stage').dispatchEvent(new Event('change'));
    by('pairs').children[8].click();by('bands').value='${mode==='compare'?'off':mode}';by('marks').checked=true;
    ${mode==='compare'?"by('compareMode').value='hidden';by('arrows').checked=true;":''}
    by('mag').value=${device==='phone'?120:110};by('skip').checked=true;window.scrollTo(0,0);return 1})()`);
  const dir=join(here,'frames','ui-'+name);mkdirSync(dir,{recursive:true});
  for(let i=0;i<frames;i++){
    const t=i/FPS;
    // Turn the cutaway slowly, and play the shift from 0 to 100% and back, as the Play button does.
    const yaw=.3*Math.sin(2*Math.PI*t/seconds),amount=ease(.5-.5*Math.cos(2*Math.PI*t/Math.min(seconds,10)));
    await evaluate(`(()=>{const by=i=>document.getElementById(i);window.benchCase.orbit(${yaw},.05);
      const p=by('progress');p.value=${Math.round(amount*100)};p.dispatchEvent(new Event('input'));return 1})()`);
    const {data}=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false},sessionId);
    writeFileSync(join(dir,String(i).padStart(5,'0')+'.png'),Buffer.from(data,'base64'));
  }
  console.log(name,device,frames,'frames');
}finally{
  socket?.close();chrome.kill();await pause(500);
  try{rmSync(profile,{recursive:true,force:true,maxRetries:5,retryDelay:300})}catch{}
}
