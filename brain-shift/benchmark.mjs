// Works on Windows, macOS and Linux. Set CHROME to use another browser binary.
// Only communicate with this fresh headless Chrome via pipe.
import {spawn} from 'node:child_process';
import {existsSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {once} from 'node:events';
import {platform,release} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));

async function measure(){
  const tick=()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(performance.now())));
  while(!window.benchCase){
    if(document.querySelector('#lmLoading')?.textContent.includes('unavailable'))throw Error('Load failed');
    await tick();
  }
  const {gl,display,draw}=window.benchCase;
  const ext=gl.getExtension('WEBGL_debug_renderer_info');
  const renderer=gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER);
  const pixel=new Uint8Array(4);
  function sync(){
    gl.readPixels(display.width/2,display.height/2,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
    if(gl.getError()||gl.isContextLost()||document.hidden)throw Error('Invalid render');
  }
  const modes=['off','motion','tissue'],runs=[],images={};
  const frames=36;
  for(const size of [432,640]){
    for(let round=0;round<3;round++)for(let j=0;j<3;j++){
      const mode=modes[(j+round)%3];
      const sample=i=>draw(mode,.5-.5*Math.cos(2*Math.PI*i/frames),size);
      for(let i=0;i<12;i++){sample(i*3);await tick()}
      sync();
      if(display.height!==size||display.width!==2*size)throw Error('Wrong size');
      const intervals=[],latencies=[];
      let last=await tick();
      for(let i=0;i<frames;i++){
        sample(i);
        const now=await tick();
        intervals.push(now-last);
        last=now;
      }
      sync();
      // Separate pass forces completion. Exclude waiting for the next callback.
      for(let i=0;i<frames;i++){
        await tick();
        const t=performance.now();
        sample(i);
        sync();
        latencies.push(performance.now()-t);
      }
      runs.push({size,mode,round,intervals,latencies});
      if(size===640&&round===2){
        draw(mode,1,size);
        sync();
        images[mode]=display.toDataURL().split(',')[1];
      }
    }
  }
  return {renderer,runs,images};
}

const sensitivity=process.argv.includes('--sensitivity');
const binary=[process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome','/usr/bin/chromium'].find(p=>p&&existsSync(p));
if(!binary)throw Error('Chrome not found. Set CHROME to its path.');
const profile=mkdtempSync('bench-profile-');
const chrome=spawn(binary,
  ['--headless=new','--no-first-run','--disable-background-networking','--remote-debugging-pipe',
   '--window-size=1280,1100','--user-data-dir='+join(process.cwd(),profile),'about:blank'],
  {stdio:['ignore','ignore','inherit','pipe','pipe']});
const pending=new Map();
let id=0,buf='';
chrome.stdio[4].setEncoding('utf8').on('data',chunk=>{
  const parts=(buf+chunk).split('\0');
  buf=parts.pop();
  for(const part of parts){
    const msg=JSON.parse(part),wait=pending.get(msg.id);
    if(!wait)continue;
    pending.delete(msg.id);
    if(msg.error)wait.reject(Error(msg.error.message));else wait.resolve(msg.result);
  }
});
function call(method,params={},sessionId){
  return new Promise((resolve,reject)=>{
    pending.set(++id,{resolve,reject});
    chrome.stdio[3].write(JSON.stringify({method,params,id,sessionId})+'\0');
  });
}
const exited=once(chrome,'exit');
chrome.on('exit',()=>{for(const w of pending.values())w.reject(Error('Chrome exited'))});
const timeout=setTimeout(()=>chrome.kill(),240000);
try{
  const {product}=await call('Browser.getVersion');
  const {targetId}=await call('Target.createTarget',{url:new URL('index.html#benchmark',import.meta.url).href});
  const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
  const evaluate=expression=>call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true},sessionId);
  while(!(await evaluate('location.hash==="#benchmark" && document.readyState==="complete"')).result.value)
    await new Promise(resolve=>setTimeout(resolve,100));
  if(sensitivity){
    const {checkSensitivity}=await import('./check-sensitivity.mjs');
    await checkSensitivity(evaluate,method=>call(method,{},sessionId));
  }else{
  const {result,exceptionDetails}=await evaluate('('+measure.toString()+')()');
  if(exceptionDetails)throw Error(exceptionDetails.exception.description);
  const {renderer,runs,images}=result.value;
  const system=platform()+' '+release();
  const summary=[];
  for(const size of [432,640])for(const mode of ['off','motion','tissue']){
    const group=runs.filter(r=>r.mode===mode&&r.size===size);
    const times=group.flatMap(r=>r.latencies).sort((a,b)=>a-b);
    const dt=group.flatMap(r=>r.intervals);
    if(times.length!==108||dt.length!==108||times[0]<=0)throw Error('Incomplete benchmark');
    const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
    const round=x=>+x.toFixed(2);
    summary.push({size,mode,fps:round(1000/mean(dt)),interval:round(mean(dt)),mean:round(mean(times)),
      p95:round(times[Math.ceil(.95*times.length)-1]),runFPS:group.map(r=>round(1000/mean(r.intervals)))});
  }
  console.log(product,system,renderer);console.table(summary);
  writeFileSync('benchmark.json',JSON.stringify({product,system,renderer,summary,runs},null,2)+'\n');
  for(const [mode,data] of Object.entries(images))writeFileSync('bench-'+mode+'.png',Buffer.from(data,'base64'));
  }
}finally{
  clearTimeout(timeout);
  if(chrome.exitCode===null&&!chrome.signalCode){await call('Browser.close').catch(()=>{});await exited}
  rmSync(profile,{recursive:true,force:true,maxRetries:3});
}
