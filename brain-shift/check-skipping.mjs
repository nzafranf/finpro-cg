// Compare the cutaway with and without empty-space skipping in installed Chrome.
//   node check-skipping.mjs            image comparison, sample counts and timing
//   node check-skipping.mjs --no-time  image comparison and sample counts only
// Works on Windows, macOS and Linux. Set CHROME to use another browser binary.
import {spawn} from 'node:child_process';
import {existsSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir,release,platform} from 'node:os';
import {join} from 'node:path';

async function measure(timed){
  const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  while(!window.benchCase){
    if(document.querySelector('#lmLoading')?.textContent.includes('unavailable'))throw Error('Load failed');
    await tick();
  }
  const by=id=>document.getElementById(id);
  const {gl,display,draw,set,orbit,useUndeformedMap,exaggerate,mapTime,quality}=window.benchCase;
  const ext=gl.getExtension('WEBGL_debug_renderer_info');
  const renderer=gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER);
  function read(){
    const data=new Uint8Array(display.width*display.height*4);
    gl.readPixels(0,0,display.width,display.height,gl.RGBA,gl.UNSIGNED_BYTE,data);
    if(gl.getError()||gl.isContextLost())throw Error('Invalid render');
    return data;
  }
  function changed(a,b){
    let n=0;
    for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2])n++;
    return n;
  }
  function counts(mode,t,size,skip){
    by('skip').checked=skip;
    set('checkPoint',2);draw(mode,t,size);set('checkPoint',0);
    const d=read();
    let samples=0,bricks=0;
    for(let i=0;i<d.length;i+=4){samples+=d[i]*256+d[i+1];bricks+=d[i+2]}
    return {samples:samples/(d.length/4),bricks:bricks/(d.length/4)};
  }
  // Views use the same angle limits as dragging. Clip 85 shows the whole surface.
  const orbits=[[0,0],[-.5,1.6],[2.1,-1],[1.1,.4]],clips=[-25,0,30,85];
  const modes=[...by('bands').options].map(v=>v.value),images=[],load=[];
  let step=.75;
  const choose=stage=>{by('stage').value=stage;by('stage').dispatchEvent(new Event('change'))};
  async function compare(stage,pair,gain,clip,t,mode){
    by('clip').value=clip;
    by('skip').checked=false;draw(mode,t,320);const plain=read();
    by('skip').checked=true;draw(mode,t,320);const different=changed(plain,read());
    // Control: a map that ignores the warp can lose displaced anatomy.
    useUndeformedMap(true);draw(mode,t,320);const control=changed(plain,read());useUndeformedMap(false);
    let drawn=0;
    for(let i=0;i<plain.length;i+=4)if(plain[i]>60)drawn++;
    images.push({stage,pair:pair+1,gain,step,clip,t,mode,different,control,drawn});
    await tick();
  }
  for(const stage of ['before','after']){
    choose(stage);
    const pairs=by('pairs').children.length;
    for(const pair of [0,Math.floor(pairs/2)]){
      by('pairs').children[pair].click();
      for(const [yaw,pitch] of orbits)for(const clip of clips)for(const t of [0,.37,1]){
        orbit(yaw,pitch);
        for(const mode of modes)await compare(stage,pair,1,clip,t,mode);
      }
    }
    by('pairs').children[0].click();
    for(const clip of [0,85]){
      by('clip').value=clip;
      load.push({stage,clip,plain:counts('off',1,320,false),skip:counts('off',1,320,true)});
    }
  }
  const occupancyMs=mapTime();
  // Skipping counts whole ray steps, so check it at other step lengths too.
  for(step of [3,.1875]){
    quality({step});
    for(const stage of ['before','after']){
      choose(stage);by('pairs').children[0].click();
      for(const [yaw,pitch] of orbits)for(const clip of [0,85])for(const t of [0,1]){
        orbit(yaw,pitch);
        for(const mode of ['off','tissue'])await compare(stage,0,1,clip,t,mode);
      }
    }
  }
  step=.75;quality({});
  // Four times the estimated warp. Not anatomical, only a harder test of the bound.
  exaggerate(4);
  for(const stage of ['before','after']){
    choose(stage);by('pairs').children[0].click();
    for(const [yaw,pitch] of orbits)for(const clip of [0,85])for(const t of [.37,1]){
      orbit(yaw,pitch);
      for(const mode of modes)await compare(stage,0,4,clip,t,mode);
    }
  }
  exaggerate(1);
  // Short, alternating runs keep the load light and share any thermal drift.
  const times=[];
  if(timed){
    const pixel=new Uint8Array(4);
    const sync=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
    by('stage').value='after';by('stage').dispatchEvent(new Event('change'));
    for(const size of [432,640])for(const clip of [0,85])for(let round=0;round<4;round++)
      for(const skip of round%2?[true,false]:[false,true]){
        by('clip').value=clip;by('skip').checked=skip;
        const ms=[];
        for(let i=-3;i<12;i++){
          await tick();
          const began=performance.now();
          draw('off',.5-.5*Math.cos(2*Math.PI*i/12),size);sync();
          if(i>=0)ms.push(performance.now()-began);
        }
        times.push({size,clip,round,skip,ms});
      }
  }
  return {renderer,occupancyMs,images,load,times};
}

const binary=[process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome','/usr/bin/chromium'].find(p=>p&&existsSync(p));
if(!binary)throw Error('Chrome not found. Set CHROME to its path.');
const profile=mkdtempSync(join(tmpdir(),'skip-profile-'));
const chrome=spawn(binary,['--headless=new','--no-first-run','--disable-background-networking',
  '--remote-debugging-port=0','--window-size=1280,1100','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
const exited=new Promise(resolve=>chrome.once('exit',resolve));
const timeout=setTimeout(()=>{console.error('Timed out');chrome.kill()},300000);
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let socket;
try{
  const portFile=join(profile,'DevToolsActivePort');
  let address;
  for(let i=0;i<150&&!address;i++){
    await pause(200);
    const lines=existsSync(portFile)?readFileSync(portFile,'utf8').split('\n'):[];
    if(lines[1])address=`ws://127.0.0.1:${lines[0].trim()}${lines[1].trim()}`;
  }
  if(!address)throw Error('Chrome did not start');
  socket=new WebSocket(address);
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=()=>reject(Error('No connection'))});
  const pending=new Map();let id=0;
  socket.onmessage=({data})=>{
    const msg=JSON.parse(data),wait=pending.get(msg.id);
    if(!wait)return;
    pending.delete(msg.id);
    msg.error?wait.reject(Error(msg.error.message)):wait.resolve(msg.result);
  };
  socket.onclose=()=>{for(const w of pending.values())w.reject(Error('Chrome closed'))};
  const call=(method,params={},sessionId)=>new Promise((resolve,reject)=>{
    pending.set(++id,{resolve,reject});socket.send(JSON.stringify({id,method,params,sessionId}));
  });
  const {product}=await call('Browser.getVersion');
  const {targetId}=await call('Target.createTarget',{url:new URL('index.html#benchmark',import.meta.url).href});
  const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
  const evaluate=expression=>call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true},sessionId);
  while(!(await evaluate('location.hash==="#benchmark" && document.readyState==="complete"')).result.value)await pause(100);
  const timed=!process.argv.includes('--no-time');
  const {result,exceptionDetails}=await evaluate(`(${measure})(${timed})`);
  if(exceptionDetails)throw Error(exceptionDetails.exception.description);
  const {renderer,occupancyMs,images,load,times}=result.value;
  const round=x=>+x.toFixed(2);
  console.log(product,platform(),release(),renderer);
  console.log('Skipping map built in',Math.round(occupancyMs),'ms when first switched on');
  const wrong=images.filter(v=>v.different);
  console.log(`${images.length} views compared, ${wrong.length} differ, ${images.filter(v=>v.drawn<500).length} nearly blank`);
  if(wrong.length)console.table(wrong.slice(0,20));
  console.table([3,.75,.1875].map(step=>{
    const at=images.filter(v=>v.step===step);
    return {'ray step mm':step,views:at.length,differ:at.filter(v=>v.different).length};
  }));
  // The control must fail in the exaggerated case, or this test proves little.
  const control=[1,4].map(gain=>{
    const warped=images.filter(v=>v.gain===gain&&v.step===.75&&v.t>0);
    return {gain,warped:warped.length,differing:warped.filter(v=>v.control).length,maxPixels:Math.max(...warped.map(v=>v.control))};
  });
  console.log('Control, map that ignores the warp (gain 4 = exaggerated warp)');console.table(control);
  console.log('Mean per pixel over both panes, full warp');
  console.table(load.map(v=>({stage:v.stage,cut:v.clip,'MRI samples':round(v.plain.samples),
    'with skipping':round(v.skip.samples),'brick reads':round(v.skip.bricks)})));
  const summary=[];
  const median=a=>{a.sort((x,y)=>x-y);return (a[a.length/2-1]+a[a.length/2])/2};
  if(timed){
    for(const size of [432,640])for(const clip of [0,85]){
      const pick=skip=>median(times.filter(v=>v.size===size&&v.clip===clip&&v.skip===skip).flatMap(v=>v.ms));
      const plain=pick(false),fast=pick(true);
      summary.push({size,cut:clip,'plain ms':round(plain),'skipping ms':round(fast),speedup:round(plain/fast)});
    }
    console.log('Median synchronized time for both panes, 48 frames each');
    console.table(summary);
    writeFileSync(new URL('skipping.json',import.meta.url),
      JSON.stringify({product,system:platform()+' '+release(),renderer,occupancyMs,views:images.length,
        differing:wrong.length,
        control,load,summary,times},null,1)+'\n');
  }
  if(wrong.length||!control[1].differing)process.exitCode=1;
  await call('Browser.close').catch(()=>{});
}finally{
  clearTimeout(timeout);
  socket?.close();
  if(chrome.exitCode===null)chrome.kill();
  await exited;
  await pause(500);
  try{rmSync(profile,{recursive:true,force:true,maxRetries:5,retryDelay:300})}catch{console.error('Could not remove',profile)}
}
