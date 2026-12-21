// Task D checks and measurements, in installed Chrome.
//   node check-compare.mjs            correctness checks, visibility counts, arrow footprint, timing
//   node check-compare.mjs --no-time  without the timing runs
// Set CHROME to use another browser binary. Writes compare.json when timing is included.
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
  const {gl,display,draw,orbit,compare,volumes,exaggerate}=window.benchCase;
  const ext=gl.getExtension('WEBGL_debug_renderer_info');
  const renderer=gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER);
  const SIZE=432,BIAS=1.5;
  const choose=stage=>{by('stage').value=stage;by('stage').dispatchEvent(new Event('change'))};
  const setup=(mode,arrows,behind=true,scale=1)=>{
    by('compareMode').value=mode;by('arrows').checked=arrows;by('hideBehind').checked=behind;by('arrowScale').value=scale;
  };
  const canvas=()=>{
    const d=new Uint8Array(display.width*display.height*4);
    gl.readPixels(0,0,display.width,display.height,gl.RGBA,gl.UNSIGNED_BYTE,d);
    if(gl.getError()||gl.isContextLost())throw Error('Invalid render');
    return d;
  };
  // One pane of a canvas that is panes*res wide, as res*res*4 bytes.
  const pane=(d,p,res)=>{
    const w=display.width,out=new Uint8Array(res*res*4);
    for(let y=0;y<res;y++)out.set(d.subarray(4*(y*w+p*res),4*(y*w+(p+1)*res)),4*y*res);
    return out;
  };
  const differing=(a,b)=>{let n=0;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2])n++;return n};
  // The largest difference in any channel.
  const largest=(a,b)=>{let m=0;for(let i=0;i<a.length;i+=4)m=Math.max(m,Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]));return m};

  // ---- CPU model of the same lookups, from the decoded volumes.
  const sub=(a,b)=>a.map((v,i)=>v-b[i]),add=(a,b)=>a.map((v,i)=>v+b[i]);
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],mul=(a,k)=>a.map(v=>v*k);
  function trilinear(bytes,n,channel,q){
    const c=q.map(v=>v*n-.5),i=c.map(Math.floor),f=c.map((v,k)=>v-i[k]);
    let sum=0;
    for(let k=0;k<8;k++){
      const o=[k&1,(k>>1)&1,(k>>2)&1];
      const at=o.map((b,j)=>Math.min(n-1,Math.max(0,i[j]+b)));
      const w=o.reduce((p,b,j)=>p*(b?f[j]:1-f[j]),1);
      sum+=w*bytes[4*(at[0]+n*(at[1]+n*at[2]))+channel];
    }
    return sum;
  }
  function cpu(stage,frame){
    const data=RESECT[stage],vol=volumes(),n=RESECT.n,grid=RESECT.grid;
    const offset=p=>{
      const q=p.map((v,i)=>.5+(v-frame.center[i])/frame.extent);
      return [0,1,2].map(c=>(trilinear(vol[stage],grid,c,q)-128)*frame.scale);
    };
    const mr=p=>{
      const w=add(p,mul(offset(p),frame.amount)),tc=w.map((v,i)=>.5+(v-RESECT.center[i])/n);
      return tc.some(v=>v<0||v>1)?0:trilinear(vol.mri,n,1,tc)/255;
    };
    const mid=mul(add(frame.src,frame.dst),.5);
    const origin=add(mid,mul(sub(RESECT.center,mid),.58));
    const point=(px,t)=>{
      const ux=(px[0]+.5)/frame.res*2-1,uy=(px[1]+.5)/frame.res*2-1;
      return add(add(add(origin,mul(frame.right,frame.widthMM*.5*ux)),mul(frame.up,frame.widthMM*.5*uy)),mul(frame.eye,t));
    };
    const project=x=>{
      const d=sub(x,origin);
      return [(dot(d,frame.right)/frame.widthMM+.5)*frame.res,(dot(d,frame.up)/frame.widthMM+.5)*frame.res];
    };
    return {offset,mr,point,project,origin,mid,moved:p=>mul(offset(p),-frame.amount)};
  }
  // Depth of the warped pane's surface at each pixel, from the stored texture.
  function depthMap(res){
    const d=compare.read(1),w=2*res,out=new Float32Array(res*res);
    for(let y=0;y<res;y++)for(let x=0;x<res;x++){
      const i=4*(y*w+res+x);
      out[y*res+x]=d[i+3]<128?-1e4:((d[i]<<16)|(d[i+1]<<8)|d[i+2])/16777215*512-256;
    }
    return out;
  }

  const results={checks:[],views:[]};
  const fail=(name,detail)=>results.checks.push({name,ok:false,detail});
  const pass=(name,detail)=>results.checks.push({name,ok:true,detail});
  const orbits=[[0,0],[-.5,1.6],[2.1,-1],[1.1,.4]],clips=[0,30,85];
  let seed=12345;
  const random=()=>(seed=(seed*1664525+1013904223)>>>0)/4294967296;
  const worst={identity:0,step:0,pane2:0,onSurface:0,shift:0,arrowVisible:1,arrowHidden:0};
  let identityViews=0,arrowSamples=0,surfaceSamples=0;
  const totals={visibleSamples:0,hiddenSamples:0,visibleFound:0,hiddenFound:0,hiddenFoundWithoutTest:0,headSamples:0,headPastSurface:0};

  // Arrows: the centre line of each arrow against the surface depth at the pixel it lands on.
  // The head is one flag at the tip, so it is judged at the tip's depth, like the shader does. A head that lies
  // partly behind the surface along a steep arrow is still drawn whole, and counted as such in headPastSurface.
  // Draws the arrows with and without the depth test and returns both panes.
  function arrowOracle(model,frame,depth,base1,t){
    setup('off',true,true,2);draw('off',t,SIZE);
    const on=pane(canvas(),1,SIZE);
    setup('off',true,false,2);draw('off',t,SIZE);
    const all=pane(canvas(),1,SIZE);
    const cell=Math.max(8,Math.floor(SIZE/14)),maxPx=1.5*cell-5;
    const covered=(px,py,image=on)=>{
      if(px<0||py<0||px>=SIZE||py>=SIZE)return null;
      const i=4*(py*SIZE+px);
      return image[i]!==base1[i]||image[i+1]!==base1[i+1]||image[i+2]!==base1[i+2];
    };
    for(let sy=cell/2|0;sy<SIZE;sy+=cell)for(let sx=cell/2|0;sx<SIZE;sx+=cell){
      const ts=depth[sy*SIZE+sx];
      if(ts<-1e3)continue;
      const h=model.point([sx,sy],ts),m=model.moved(h);
      if(Math.hypot(...m)<.4)continue;
      const b=model.project(h),back=model.project(sub(h,m)),unit=Math.hypot(b[0]-back[0],b[1]-back[1]);
      const k=Math.min(2,maxPx/Math.max(unit,1e-3)),tail=sub(h,mul(m,k)),a=model.project(tail);
      const L=Math.hypot(b[0]-a[0],b[1]-a[1]);
      if(L<12)continue;   // rings and stubby heads are covered by the images, not by this oracle
      // Stay clear of the head and tail marks, which are wider than the line.
      for(let s=.12;s<.78;s+=.04){
        const px=Math.floor(a[0]+(b[0]-a[0])*s),py=Math.floor(a[1]+(b[1]-a[1])*s);
        const got=covered(px,py);
        if(got===null)continue;
        const along=dot(sub(tail,model.origin),frame.eye)*(1-s)+ts*s;
        const inHead=(1-s)*L<Math.min(8,.55*L);
        const depthHere=inHead?ts:along;
        const surface=depth[py*SIZE+px];
        if(surface<-1e3)continue;
        if(inHead){totals.headSamples++;if(along<surface-BIAS-.8&&depthHere>=surface-BIAS+.8&&got)totals.headPastSurface++}
        const margin=depthHere-(surface-BIAS);
        if(Math.abs(margin)<.8)continue;          // too close to call at this depth precision
        if(margin>0){totals.visibleSamples++;if(got)totals.visibleFound++}
        else{totals.hiddenSamples++;if(got)totals.hiddenFound++;if(covered(px,py,all))totals.hiddenFoundWithoutTest++}
      }
    }
    return {on,all};
  }

  for(const stage of ['before','after']){
    choose(stage);
    const pairs=by('pairs').children.length;
    for(const pair of [0,Math.floor(pairs/2)]){
      by('pairs').children[pair].click();
      for(const [yaw,pitch] of orbits)for(const clip of clips){
        orbit(yaw,pitch);by('clip').value=clip;
        const t=1;
        // Baseline: the viewer as it was.
        setup('off',false);draw('off',t,SIZE);
        const base=canvas(),base0=pane(base,0,SIZE),base1=pane(base,1,SIZE);
        // 1. The two original panes must not change when the third pane is on.
        let identical=0,step=0;
        for(const mode of ['diff','hidden']){
          setup(mode,false);draw('off',t,SIZE);
          const c=canvas();
          const q0=pane(c,0,SIZE),q1=pane(c,1,SIZE);
          identical+=differing(q0,base0)+differing(q1,base1);
          step=Math.max(step,largest(q0,base0),largest(q1,base1));
        }
        worst.identity+=identical;worst.step=Math.max(worst.step,step);identityViews++;

        // 2 and 3. Readings at random pixels against the same quantities from the pane images and volumes.
        setup('diff',false);draw('off',t,SIZE);
        const frame=compare.frame(),model=cpu(stage,frame),depth=depthMap(SIZE),c=canvas();
        const p0=pane(c,0,SIZE),p1=pane(c,1,SIZE);
        const lum=(a,i)=>.299*a[i]+.587*a[i+1]+.114*a[i+2];
        for(let k=0;k<60;k++){
          const x=Math.floor(random()*SIZE),y=Math.floor(random()*SIZE),i=4*(y*SIZE+x);
          const r=compare.reading(x,y),t0=depth[y*SIZE+x];
          const change=Math.abs(lum(p1,i)-lum(p0,i));
          worst.pane2=Math.max(worst.pane2,Math.abs(r.change-change));
          if(t0<-1e3){if(r.cls!==0)worst.shift=99;continue}
          const h=model.point([x,y],t0);
          const shift=Math.hypot(...model.moved(h));
          worst.shift=Math.max(worst.shift,Math.abs(r.shift-shift));
          surfaceSamples++;
          const g=model.mr(h);
          // A hit on the flat cut face is inside the brain; any other hit is on the .49 isosurface.
          const cap=(frame.cutMM-dot(sub(model.point([x,y],0),model.mid),frame.normal))/dot(frame.eye,frame.normal);
          if(Math.abs(t0-cap)<.05){if(g<=.115)worst.onSurface=9}
          else{
            const gap=Math.abs(g-.49);
            if(gap>worst.onSurface){worst.onSurface=gap;worst.where={stage,pair,yaw,pitch,clip,x,y,t0,cap,g}}
          }
        }

        // 4. Arrows against the depth test.
        const {on,all}=arrowOracle(model,frame,depth,base1,t);
        {
          const footprintOn=differing(on,base1),footprintAll=differing(all,base1);
          // The viewer's existing colour map of movement, as the baseline for the arrows' footprint.
          setup('off',false);draw('motion',t,SIZE);
          const colourMap=differing(pane(canvas(),1,SIZE),base1);
          setup('off',false);draw('off',t,SIZE);
          // 5. Counts for the report.
          setup('hidden',false);draw('off',t,SIZE);
          const n=compare.counts(),moved=n.seen+n.hidden;
          const sweep=[];
          for(const [mm,levels] of [[1,8],[.5,8],[2,8],[1,4],[1,16]]){
            compare.thresholds(mm,levels);
            const q=compare.counts();
            sweep.push({mm,levels,surface:q.surface,moved:q.seen+q.hidden,hidden:q.hidden,spurious:q.spurious});
          }
          compare.thresholds(1,8);
          let along=0,total=0;
          for(let i=0;i<n.data.length;i+=4)if(n.data[i]>=2&&n.data[i]<=3){along+=n.data[i+3]/20;total+=n.data[i+2]/20}
          results.views.push({stage,pair:pair+1,yaw,pitch,clip,surface:n.surface,moved,seen:n.seen,hidden:n.hidden,spurious:n.spurious,
            sweep,inPlaneShare:total?along/total:0,arrowPixels:footprintOn,arrowPixelsNoDepth:footprintAll,colourMapPixels:colourMap});
        }
      }
    }
  }
  // Choosing a comparison turns the overlay off; turning the comparison off must bring the overlay back.
  choose('after');by('pairs').children[0].click();orbit(0,0);by('clip').value=0;
  setup('off',false);draw('motion',1,SIZE);
  const chosenOverlay=by('bands').value;
  setup('hidden',false);draw(by('bands').value,1,SIZE);
  const duringCompare=[by('bands').value,by('bands').disabled];
  setup('off',false);draw(by('bands').value,1,SIZE);
  const afterCompare=[by('bands').value,by('bands').disabled];
  setup('off',false);draw('off',1,SIZE);
  // The same oracle with the warp exaggerated four times (not anatomical), so more arrows dive behind the surface.
  exaggerate(4);
  for(const stage of ['before','after']){
    choose(stage);by('pairs').children[0].click();
    for(const [yaw,pitch] of orbits)for(const clip of [0,30,85]){
      orbit(yaw,pitch);by('clip').value=clip;
      setup('off',false);draw('off',1,SIZE);
      const base1=pane(canvas(),1,SIZE);
      setup('diff',false);draw('off',1,SIZE);
      const frame=compare.frame();
      arrowOracle(cpu(stage,frame),frame,depthMap(SIZE),base1,1);
    }
  }
  exaggerate(1);
  (chosenOverlay==='motion'&&duringCompare[0]==='off'&&duringCompare[1]&&afterCompare[0]==='motion'&&!afterCompare[1]?pass:fail)(
    'the overlay comes back when the comparison is switched off',chosenOverlay+' -> '+duringCompare[0]+(duringCompare[1]?' (locked)':'')+' -> '+afterCompare[0]);
  const rate=(a,b)=>b?a/b:1;
  const visibleRate=rate(totals.visibleFound,totals.visibleSamples),hiddenLeak=rate(totals.hiddenFound,totals.hiddenSamples);
  // Exactly equal in some runs. On an Intel Iris Xe (Direct3D 11) a few pixels per run come out one level off in one channel.
  (identityViews&&worst.step<=1&&worst.identity<=1000?pass:fail)('original panes unchanged with the third pane on',identityViews+' views, '+worst.identity+' differing pixels in '+(identityViews*2*2*SIZE*SIZE)+' compared, largest difference '+worst.step+' of 255');
  (worst.pane2<=1.01?pass:fail)('image difference matches the two panes',surfaceSamples+' pixels, worst gap '+worst.pane2.toFixed(2)+' of 255 levels');
  (worst.shift<=.12?pass:fail)('3D shift matches an independent CPU lookup',surfaceSamples+' pixels, worst gap '+worst.shift.toFixed(3)+' mm');
  (worst.onSurface<=.07?pass:fail)('stored depth lands on the isosurface',surfaceSamples+' pixels, worst |value-0.49| '+worst.onSurface.toFixed(3)+(worst.onSurface>.07?' '+JSON.stringify(worst.where):''));
  (visibleRate>=.9?pass:fail)('arrow points in front of the surface are drawn',totals.visibleFound+' of '+totals.visibleSamples+' ('+(100*visibleRate).toFixed(1)+'%)');
  (hiddenLeak<=.1&&totals.hiddenSamples>0?pass:fail)('arrow points behind the surface are not drawn',totals.hiddenFound+' of '+totals.hiddenSamples+' drawn ('+(100*hiddenLeak).toFixed(1)+'%). Heads are judged at the tip: '+totals.headSamples+' head points, '+totals.headPastSurface+' drawn although their own depth is past the surface');
  // Control: with the depth test off, the same points must be drawn, or the check proves little.
  const control=rate(totals.hiddenFoundWithoutTest,totals.hiddenSamples);
  (control>=.9?pass:fail)('control: the same points are drawn with the depth test off',totals.hiddenFoundWithoutTest+' of '+totals.hiddenSamples+' ('+(100*control).toFixed(1)+'%)');
  results.arrowOracle={...totals,visibleRate,hiddenLeak,control};

  // ---- timing: baseline path, offscreen path, and each feature. Alternating rounds, short runs.
  const times=[];
  if(timed){
    choose('after');by('pairs').children[0].click();orbit(0,0);by('clip').value=0;
    const pixel=new Uint8Array(4);
    const sync=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
    const configs=[['baseline','off',false],['colour map','off',false,'motion'],['arrows','off',true],['difference','diff',false],['hidden motion','hidden',false],['difference + arrows','diff',true]];
    for(const size of [432,640])for(let round=0;round<4;round++)
      for(const [name,mode,arrows,bands='off'] of (round%2?[...configs].reverse():configs)){
        setup(mode,arrows);
        const ms=[];
        for(let i=-3;i<12;i++){
          await tick();
          const began=performance.now();
          draw(bands,.5-.5*Math.cos(2*Math.PI*i/12),size);sync();
          if(i>=0)ms.push(performance.now()-began);
        }
        times.push({size,name,round,ms});
      }
  }
  setup('off',false);
  return {renderer,results,times};
}

const binary=[process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome','/usr/bin/chromium'].find(p=>p&&existsSync(p));
if(!binary)throw Error('Chrome not found. Set CHROME to its path.');
const profile=mkdtempSync(join(tmpdir(),'compare-profile-'));
const chrome=spawn(binary,['--headless=new','--no-first-run','--disable-background-networking',
  '--remote-debugging-port=0','--window-size=1280,1100','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
const exited=new Promise(resolve=>chrome.once('exit',resolve));
const timeout=setTimeout(()=>{console.error('Timed out');chrome.kill()},600000);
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
  const {renderer,results,times}=result.value;
  const round=x=>+x.toFixed(2),pct=x=>round(100*x);
  console.log(product,platform(),release(),renderer);
  console.table(results.checks.map(c=>({check:c.name,result:c.ok?'pass':'FAIL',detail:c.detail})));
  const sum=(a,k)=>a.reduce((s,v)=>s+v[k],0);
  const group=(rows)=>({views:rows.length,'moved %':pct(sum(rows,'moved')/sum(rows,'surface')),
    'seen % of moved':pct(sum(rows,'seen')/sum(rows,'moved')),'hidden % of moved':pct(sum(rows,'hidden')/sum(rows,'moved')),
    'changed without moving %':pct(sum(rows,'spurious')/sum(rows,'surface')),
    'in-plane share of shift':round(rows.reduce((s,v)=>s+v.inPlaneShare,0)/rows.length),
    'arrow pixels per view':Math.round(sum(rows,'arrowPixels')/rows.length),
    '… without depth test':Math.round(sum(rows,'arrowPixelsNoDepth')/rows.length),
    'colour map pixels per view':Math.round(sum(rows,'colourMapPixels')/rows.length),
    'moved pixels per view':Math.round(sum(rows,'moved')/rows.length)});
  const summary=[];
  for(const stage of ['before','after'])for(const clip of [0,30,85])
    summary.push({stage,cut:clip,...group(results.views.filter(v=>v.stage===stage&&v.clip===clip))});
  console.log('Per stage and cut over 8 camera views each, counted on the surface pixels of the warped pane. Arrow pixels are per view.');
  console.table(summary);
  // Hidden share of moved pixels when the two thresholds change. Cut 0 and 30 only: at cut 85 almost nothing moves.
  const sweeps=[[1,8],[.5,8],[2,8],[1,4],[1,16]].map(([mm,levels])=>{
    const rows=results.views.filter(v=>v.clip<85).map(v=>v.sweep.find(s=>s.mm===mm&&s.levels===levels)||{moved:0,hidden:0,spurious:0,surface:0});
    const moved=rows.reduce((s,v)=>s+v.moved,0),hidden=rows.reduce((s,v)=>s+v.hidden,0);
    return {'moved at least (mm)':mm,'changed by (of 255)':levels,'moved pixels':moved,'hidden % of moved':pct(hidden/moved)};
  });
  console.log('Threshold sweep, cut 0 and 30');
  console.table(sweeps);
  const median=a=>{a.sort((x,y)=>x-y);return (a[a.length/2-1]+a[a.length/2])/2};
  const overhead=[];
  if(timed){
    for(const size of [432,640]){
      const base=median(times.filter(v=>v.size===size&&v.name==='baseline').flatMap(v=>v.ms));
      for(const name of ['baseline','colour map','arrows','difference','hidden motion','difference + arrows']){
        const ms=median(times.filter(v=>v.size===size&&v.name===name).flatMap(v=>v.ms));
        overhead.push({size,mode:name,'median ms':round(ms),'vs baseline':round(ms/base)});
      }
    }
    console.log('Median synchronized time for all panes, 48 frames each');
    console.table(overhead);
    writeFileSync(new URL('compare.json',import.meta.url),
      JSON.stringify({product,system:platform()+' '+release(),renderer,checks:results.checks,arrowOracle:results.arrowOracle,
        summary,sweeps,overhead,views:results.views,times},null,1)+'\n');
  }
  if(results.checks.some(c=>!c.ok))process.exitCode=1;
  await call('Browser.close').catch(()=>{});
}finally{
  clearTimeout(timeout);
  socket?.close();
  if(chrome.exitCode===null)chrome.kill();
  await exited;
  await pause(500);
  try{rmSync(profile,{recursive:true,force:true,maxRetries:5,retryDelay:300})}catch{console.error('Could not remove',profile)}
}
