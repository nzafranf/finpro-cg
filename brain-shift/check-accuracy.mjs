// Task C. Measure what the ray step, shadow samples and normal estimate change in
// the 3D cutaway, against references rendered by the same shader on the same machine.
//   node check-accuracy.mjs            image errors, writes accuracy.json
//   node check-accuracy.mjs --images   the same, and saves captures for accuracy_figures.py
//   node check-accuracy.mjs --time     timing only, writes accuracy-times.json. Needs a real GPU
// Works on Windows, macOS and Linux. Set CHROME to use another browser binary.
import {spawn} from 'node:child_process';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir,release,platform} from 'node:os';
import {join} from 'node:path';

// Everything in this function runs inside the page.
async function measure({timed,capture,rounds}){
  const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  while(!window.benchCase){
    if(document.querySelector('#lmLoading')?.textContent.includes('unavailable'))throw Error('Load failed');
    await tick();
  }
  const by=id=>document.getElementById(id);
  const {gl,display,draw,set,orbit,quality,atlases}=window.benchCase;
  const ext=gl.getExtension('WEBGL_debug_renderer_info');
  const renderer=gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER);
  const choose=stage=>{by('stage').value=stage;by('stage').dispatchEvent(new Event('change'))};
  const standard=.75, reference={step:.05,refine:8}, size=320;

  // Draw in tiles, so that no single draw is long enough for a GPU watchdog.
  function shoot(changes,{check=0,skip=false,px=size,mode='off',t=1}={}){
    quality(changes);by('skip').checked=skip;set('checkPoint',check);
    const w=2*px,out=new Uint8Array(w*px*4);
    const tiles=(changes.step||standard)<.3?8:1,tw=w/tiles,th=px/tiles;
    if(tiles>1)gl.enable(gl.SCISSOR_TEST);
    for(let y=0;y<tiles;y++)for(let x=0;x<tiles;x++){
      if(tiles>1)gl.scissor(x*tw,y*th,tw,th);
      draw(mode,t,px);
      const part=new Uint8Array(tw*th*4);
      gl.readPixels(x*tw,y*th,tw,th,gl.RGBA,gl.UNSIGNED_BYTE,part);
      for(let r=0;r<th;r++)out.set(part.subarray(r*tw*4,(r+1)*tw*4),((y*th+r)*w+x*tw)*4);
    }
    gl.disable(gl.SCISSOR_TEST);set('checkPoint',0);
    if(gl.getError()||gl.isContextLost())throw Error('Invalid render');
    return out;
  }
  const depthOf=(d,i)=>(d[i]*65536+d[i+1]*256+d[i+2])/1000-400;
  const samplesOf=d=>{let n=0;for(let i=0;i<d.length;i+=4)n+=d[i]*256+d[i+1];return n/(d.length/4)};
  const changed=(a,b)=>{let n=0;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2])n++;return n};
  const quantile=(a,q)=>a.length?a[Math.min(a.length-1,Math.max(0,Math.ceil(q*a.length)-1))]:0;

  const steps=[6,3,1.5,.75,.375,.1875],taps=[1,2,3,6,12,24];
  if(timed){
    const pixel=new Uint8Array(4);
    const sync=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
    choose('after');by('pairs').children[0].click();orbit(0,0);by('clip').value=85;
    const cases=[];
    for(const step of steps)for(const skip of [false,true])cases.push({group:'step',name:String(step),skip,q:{step}});
    for(const n of taps)cases.push({group:'shadow',name:String(n),skip:true,q:{taps:n}});
    for(const [name,k] of [['full',0],['noshadow',1],['diffuse',2],['unlit',3]])cases.push({group:'shading',name,skip:true,q:{shading:k}});
    for(const [name,k] of [['central',0],['forward',1],['tetrahedral',2],['sobel',3]])cases.push({group:'normal',name,skip:true,q:{gradient:k}});
    cases.forEach(c=>{c.ms=[]});
    // Rotate the order every round, so that a change in clock speed is shared.
    for(let round=0;round<rounds;round++)for(let k=0;k<cases.length;k++){
      const c=cases[(k+round*7)%cases.length];
      quality(c.q);by('skip').checked=c.skip;
      for(let i=-2;i<6;i++){
        await tick();
        const began=performance.now();
        draw('off',1,640);sync();
        if(i>=0)c.ms.push(performance.now()-began);
      }
    }
    return {renderer,times:cases.map(({group,name,skip,ms})=>{
      const s=[...ms].sort((a,b)=>a-b);
      return {group,name,skip,median:(s[(s.length>>1)-1]+s[s.length>>1])/2,p95:quantile(s,.95),ms};
    })};
  }

  // Compare over the pixels where the reference ray ends on the outer surface.
  function tally(){return {pixels:0,lost:0,extra:0,far:0,depths:[],square:0,visible:0}}
  function add(s,ref,test){
    for(let i=0;i<ref.depth.length;i+=4){
      const was=ref.depth[i+3],now=test.depth?test.depth[i+3]:was;
      if(was!==2){if(now===2)s.extra++;continue}
      s.pixels++;
      if(test.depth){
        if(now!==2)s.lost++;
        else{const e=Math.abs(depthOf(ref.depth,i)-depthOf(test.depth,i));s.depths.push(e);if(e>1)s.far++}
      }
      let worst=0;
      for(let c=0;c<3;c++){const e=test.rgb[i+c]-ref.rgb[i+c];s.square+=e*e;worst=Math.max(worst,Math.abs(e))}
      if(worst>=8)s.visible++;
    }
  }
  function finish(s){
    s.depths.sort((a,b)=>a-b);
    return {pixels:s.pixels,lostPercent:100*s.lost/s.pixels,extra:s.extra,farPercent:100*s.far/s.pixels,
      depthMedian:quantile(s.depths,.5),depthP99:quantile(s.depths,.99),
      rmse:Math.sqrt(s.square/(3*s.pixels)),visiblePercent:100*s.visible/s.pixels};
  }

  const stepStats=steps.map(()=>({...tally(),samples:0,skipped:0,skipChanged:0})),tapStats=taps.map(tally);
  const settled={rgb:0,depth:tally(),views:0};
  let views=0,refSamples=0;
  // Same angle limits as dragging. Cut 85 shows the whole surface, cut 0 the default.
  const orbits=[[0,0],[2.1,-1],[1.1,.4]];
  for(const stage of ['before','after']){
    choose(stage);by('pairs').children[0].click();
    for(const [yaw,pitch] of orbits)for(const clip of [0,85]){
      orbit(yaw,pitch);by('clip').value=clip;
      const ref={rgb:shoot(reference),depth:shoot(reference,{check:4})};
      refSamples+=samplesOf(shoot(reference,{check:2}));
      // Is the reference itself settled? Halve its step once per stage.
      if(clip===85&&yaw===0){
        const finer={step:reference.step/2,refine:8};
        const half={rgb:shoot(finer),depth:shoot(finer,{check:4})};
        add(settled.depth,half,ref);settled.views++;
      }
      steps.forEach((step,k)=>{
        const s=stepStats[k],rgb=shoot({step}),depth=shoot({step},{check:4});
        add(s,ref,{rgb,depth});
        s.samples+=samplesOf(shoot({step},{check:2}));
        s.skipChanged+=changed(rgb,shoot({step},{skip:true}));
        s.skipped+=samplesOf(shoot({step},{check:2,skip:true}));
      });
      // Shadows: same surface, many more samples along the same shadow range.
      const dense={depth:shoot({},{check:4}),rgb:shoot({taps:181})};
      taps.forEach((n,k)=>add(tapStats[k],dense,{rgb:shoot({taps:n})}));
      views++;
      await tick();
    }
  }
  const result={renderer,views,size,reference,referenceSamples:refSamples/views,
    settled:finish(settled.depth),
    steps:steps.map((step,k)=>({step,...finish(stepStats[k]),samples:stepStats[k].samples/views,
      skipSamples:stepStats[k].skipped/views,skipChanged:stepStats[k].skipChanged})),
    shadows:taps.map((n,k)=>{const {pixels,rmse,visiblePercent}=finish(tapStats[k]);return {taps:n,pixels,rmse,visiblePercent}})};

  // Captures for the figures, before the MRI texture is replaced below.
  result.images={};
  if(capture){
    const save=(name,bytes,px)=>{
      const c=document.createElement('canvas');c.width=2*px;c.height=px;
      const ctx=c.getContext('2d'),im=ctx.createImageData(2*px,px);
      for(let y=0;y<px;y++)im.data.set(bytes.subarray((px-1-y)*8*px,(px-y)*8*px),y*8*px);
      for(let i=3;i<im.data.length;i+=4)im.data[i]=255;
      ctx.putImageData(im,0,0);result.images[name]=c.toDataURL().split(',')[1];
    };
    choose('after');by('pairs').children[0].click();orbit(0,0);by('clip').value=85;
    const px=640;
    save('reference',shoot(reference,{px}),px);
    for(const step of [6,3,.75])save('step-'+step,shoot({step},{px}),px);
    for(const [name,k] of [['full',0],['noshadow',1],['diffuse',2],['unlit',3]])save('shade-'+name,shoot({shading:k},{px}),px);
    by('clip').value=0;
  }

  // A shape with known normals, stored in the same 8-bit, 1 mm grid as the MRI.
  // Bumps repeat about every 18 mm. The slope at the surface matches the median of
  // the MRI surface signal, about 0.1 per mm. Only the unwarped left pane is used.
  const n=RESECT.n,a=.35,bump=2.5;
  const shape=(x,y,z)=>Math.hypot(x,y,z)-60+bump*Math.sin(a*x)*Math.sin(a*y)*Math.sin(a*z);
  const slope=(x,y,z)=>{
    const r=Math.hypot(x,y,z),[sx,sy,sz]=[x,y,z].map(v=>Math.sin(a*v)),[cx,cy,cz]=[x,y,z].map(v=>Math.cos(a*v));
    const g=[x/r+bump*a*cx*sy*sz,y/r+bump*a*sx*cy*sz,z/r+bump*a*sx*sy*cz],l=Math.hypot(...g);
    return g.map(v=>v/l);
  };
  let seed=7;
  const random=()=>{seed=(seed*1664525+1013904223)>>>0;return (seed+.5)/4294967296};
  const normalNoise=()=>Math.sqrt(-2*Math.log(random()))*Math.cos(2*Math.PI*random());
  choose('after');by('pairs').children[0].click();orbit(1.1,.4);by('clip').value=85;
  result.knownShape=[];
  for(const noise of [0,4]){
    const bytes=new Uint8Array(4*n**3);
    for(let z=0,i=0;z<n;z++)for(let y=0;y<n;y++)for(let x=0;x<n;x++,i+=4){
      const v=255*(.49-.1*shape(x+.5-n/2,y+.5-n/2,z+.5-n/2))+(noise?noise*normalNoise():0);
      bytes[i]=bytes[i+2]=150;bytes[i+1]=Math.max(0,Math.min(255,Math.round(v)));bytes[i+3]=255;
    }
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_3D,atlases.mri);
    gl.texSubImage3D(gl.TEXTURE_3D,0,0,0,0,n,n,n,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
    quality({});draw('off',1,size);
    const program=gl.getParameter(gl.CURRENT_PROGRAM);
    const get=name=>gl.getUniform(program,gl.getUniformLocation(program,name));
    const [eye,right,up,src,dst,center]=['eye','right','up','src','dst','mriCenter'].map(v=>[...get(v)]);
    const width=get('widthMM');
    // Exact hit and normal for each ray of the left pane.
    const truth=[];
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const u=(2*x+1)/size-1,v=(2*y+1)/size-1;
      const o=eye.map((_,c)=>.42*(src[c]+dst[c])/2+.58*center[c]+width/2*(u*right[c]+v*up[c])-center[c]);
      const f=t=>shape(...o.map((c,k)=>c+t*eye[k]));
      const mid=-o.reduce((s,c,k)=>s+c*eye[k],0);
      let hit=null;
      for(let t=mid+66;t>mid-66;t-=.25)if(f(t)<=0){
        let lo=t,hi=t+.25;
        for(let k=0;k<30;k++){const m=(lo+hi)/2;f(m)<=0?lo=m:hi=m}
        hit={t:lo,n:slope(...o.map((c,k)=>c+lo*eye[k]))};break;
      }
      truth.push(hit);
    }
    const row={noise,depth:[],normals:[]};
    for(const q of [...steps.map(step=>({step})),reference]){
      const d=shoot(q,{check:4}),errors=[];let lost=0,count=0;
      truth.forEach((h,k)=>{
        if(!h)return;
        const i=4*(Math.floor(k/size)*2*size+k%size);
        count++;
        if(d[i+3]!==2)lost++;else errors.push(Math.abs(depthOf(d,i)-h.t));
      });
      errors.sort((a,b)=>a-b);
      row.depth.push({step:q.step,pixels:count,lost,median:quantile(errors,.5),p99:quantile(errors,.99),over1:errors.filter(e=>e>1).length});
    }
    for(const [name,k] of [['central',0],['forward',1],['tetrahedral',2],['sobel',3]])for(const mm of [.5,.85,1.5]){
      const d=shoot({step:.1875,gradient:k,gradientMM:mm},{check:5}),z=shoot({step:.1875},{check:4}),errors=[];
      truth.forEach((h,j)=>{
        if(!h)return;
        const i=4*(Math.floor(j/size)*2*size+j%size);
        // Judge the normal only where the ray reached the right place.
        if(d[i+3]!==255||Math.abs(depthOf(z,i)-h.t)>.5)return;
        const v=[0,1,2].map(c=>d[i+c]/127.5-1),l=Math.hypot(...v);
        errors.push(Math.acos(Math.min(1,v.reduce((s,c,m)=>s+c*h.n[m],0)/l))*180/Math.PI);
      });
      errors.sort((a,b)=>a-b);
      row.normals.push({name,mm,pixels:errors.length,mean:errors.reduce((s,e)=>s+e,0)/errors.length,p95:quantile(errors,.95)});
    }
    result.knownShape.push(row);
    await tick();
  }
  return result;
}

const binary=[process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome','/usr/bin/chromium'].find(p=>p&&existsSync(p));
if(!binary)throw Error('Chrome not found. Set CHROME to its path.');
const flag=name=>process.argv.includes('--'+name);
const profile=mkdtempSync(join(tmpdir(),'accuracy-profile-'));
const chrome=spawn(binary,['--headless=new','--no-first-run','--disable-background-networking',
  '--remote-debugging-port=0','--window-size=1280,1100','--user-data-dir='+profile,
  ...(process.env.CHROME_FLAGS||'').split(' ').filter(Boolean),'about:blank'],{stdio:'ignore'});
const exited=new Promise(resolve=>chrome.once('exit',resolve));
const timeout=setTimeout(()=>{console.error('Timed out');chrome.kill()},3000000);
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
  const {result,exceptionDetails}=await evaluate(`(${measure})(${JSON.stringify({timed:flag('time'),capture:flag('images'),rounds:+(process.env.ROUNDS||6)})})`);
  if(exceptionDetails)throw Error(exceptionDetails.exception.description);
  const tidy=rows=>rows.map(r=>Object.fromEntries(Object.entries(r).filter(([k])=>k!=='ms').map(([k,v])=>[k,typeof v==='number'?+v.toFixed(3):v])));
  if(flag('time')){
    const data=result.value;
    console.log(product,platform(),release(),data.renderer);
    console.log('Synchronized time for both 640 panes, whole surface, ms');console.table(tidy(data.times));
    if(/swiftshader|llvmpipe/i.test(data.renderer))console.log('Software rendering, so nothing was saved. Run this on a computer with a GPU.');
    else writeFileSync(new URL('accuracy-times.json',import.meta.url),JSON.stringify({product,system:platform()+' '+release(),...data},null,1)+'\n');
  }else{
    const {images,...data}=result.value;
    console.log(product,platform(),release(),data.renderer);
    console.log(`Reference: ${data.reference.step} mm steps, ${data.views} views. Halving its step changes:`);
    console.table(tidy([data.settled]));
    console.log('Ray step, against the reference');console.table(tidy(data.steps));
    console.log('Shadow samples, against 181 samples over the same range');console.table(tidy(data.shadows));
    for(const row of data.knownShape){
      console.log('Known shape, noise of '+row.noise+' grey levels');
      console.table(tidy(row.depth));console.table(tidy(row.normals));
    }
    writeFileSync(new URL('accuracy.json',import.meta.url),JSON.stringify({product,system:platform()+' '+release(),...data},null,1)+'\n');
    if(flag('images')){
      mkdirSync(new URL('accuracy-captures/',import.meta.url),{recursive:true});
      for(const [name,png] of Object.entries(images))writeFileSync(new URL('accuracy-captures/'+name+'.png',import.meta.url),Buffer.from(png,'base64'));
    }
    const bad=[];
    if(data.settled.lostPercent>.1||data.settled.farPercent>.1)bad.push('reference is not settled');
    if(data.steps.some(s=>s.skipChanged))bad.push('skipping changed an image');
    for(let k=1;k<data.steps.length;k++)if(data.steps[k].rmse>data.steps[k-1].rmse)bad.push('error grew with a smaller step');
    console.log(bad.length?'FAIL: '+bad.join(', '):'PASS: settled reference, error falls with the step, skipping identical at every step');
    if(bad.length)process.exitCode=1;
  }
  await call('Browser.close').catch(()=>{});
}finally{
  clearTimeout(timeout);
  socket?.close();
  if(chrome.exitCode===null)chrome.kill();
  await exited;
  await pause(500);
  try{rmSync(profile,{recursive:true,force:true,maxRetries:5,retryDelay:300})}catch{console.error('Could not remove',profile)}
}
