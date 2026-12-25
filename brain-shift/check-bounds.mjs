// Offline companion to check-skipping.mjs. No production files are edited.
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir,platform,release} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const {chromium}=createRequire(import.meta.url)('playwright');

const subject=Number(process.env.SUBJECT||1);
const brick=Number(process.env.BRICK||4);
const study=Boolean(process.env.STUDY_DIR);
if(![1,2,3].includes(subject)||![2,4,8].includes(brick))throw Error('Invalid case or brick');
if(!study&&(brick!==4||subject!==1))throw Error('Set STUDY_DIR for a validation run');
// Instrument a private copy of the page. Fail explicitly if the shader changes.
function patch(source,anchor,replacement){
  if(source.split(anchor).length!==2)throw Error('Expected one occurrence of '+anchor);
  return source.replace(anchor,()=>replacement);
}
function viewer(){
  const read=name=>readFileSync(new URL(name,import.meta.url),'utf8');
  let view=patch(read('landmark-view.js'),'window.benchCase={','window.benchCase={brickTexture,');
  let shader=patch(read('landmark-shader.js'),'int hitKind=0;', 'int firstIndex=0; int hitKind=0;');
  shader=patch(shader,'hitKind=2;hitT=t;', 'firstIndex=i;hitKind=2;hitT=t;');
  shader=patch(shader,'if(checkPoint==2){',`if(checkPoint==6){
    color=vec4(firstIndex/256,firstIndex%256,0,hitKind)/255.;
    return;
  }
  if(checkPoint==2){`);
  // Reuse the actual prefix query and distance transform. Cache the local
  // extrema once for B3, so it only repays the slider-dependent work.
  let maps=patch(read('occupancy.js'),'function buildOccupancy(sums,n,warp){',
    'function alternative(sums,n,warp){');
  maps=patch(maps,'if(warp){',`if(warp.low){
    low=warp.low;high=warp.high;
  }else if(warp.global){
    // B2 uses the range of the whole decoded texture, including zero.
    const f=warp.field;
    low=[];high=[];
    for(let c=0;c<3;c++){
      let lo=0,hi=0;
      for(let i=c;i<f.length;i+=4){
        lo=Math.min(lo,f[i]-128);
        hi=Math.max(hi,f[i]-128);
      }
      low.push(new Int16Array(map.length).fill(lo));
      high.push(new Int16Array(map.length).fill(hi));
    }
  }else{`);
  maps=patch(maps,'const a=[0,0,0],b=[0,0,0];',`warp.low=low;warp.high=high;
  const a=[0,0,0],b=[0,0,0];`);
  maps=patch(maps,'Math.min(0,low[c][i])','(warp.instant?low[c][i]:Math.min(0,low[c][i]))');
  maps=patch(maps,'Math.max(0,high[c][i])','(warp.instant?high[c][i]:Math.max(0,high[c][i]))');
  // Only include the alternative function; other helpers come from occupancy.js.
  const alt=maps.slice(maps.indexOf('function alternative('),maps.indexOf('// Two sweeps'));
  if(!alt.endsWith('}\n\n'))throw Error('Unexpected occupancy helper boundary');
  let html=read('index.html');
  if(subject!==1){
    const src=JSON.parse(readFileSync(join(process.env.STUDY_DIR,'case'+subject+'.json'),'utf8'));
    const anchor='<script src="resect-case1.js"></script>';
    html=patch(html,anchor,anchor+'<script>{const extra='+JSON.stringify(src)+';RESECT.mri=extra.mri;for(const st of ["before","after"])Object.assign(RESECT[st],extra[st]);}</script>');
    // Only MRI mode is evaluated. Case 1 sensitivity maps stay disabled.
    view=patch(view,"if(data.effect.length!==RESECT[s].points.length)throw Error('Sensitivity pair count');","");
  }
  const occ=patch(read('occupancy.js'),'const occupancyBrick=4;', 'const occupancyBrick='+brick+';');
  for(const [name,src] of [['landmark-view.js',view],['landmark-shader.js',shader],['occupancy.js',occ+'\n'+alt]]){
    html=patch(html,'<script src="'+name+'"></script>','<script>'+src+'</script>');
  }
  return patch(html,'<meta charset="utf-8">','<meta charset="utf-8"><base href="'+new URL('.',import.meta.url).href+'">');
}

async function run({size,rounds,frames,study}){
  const {gl,display,draw,set,orbit,atlases,volumes,brickTexture,exaggerate,useUndeformedMap}=window.benchCase;
  const by=id=>document.getElementById(id);
  if(study)by('contrast').selectedIndex=1;
  const ext=gl.getExtension('WEBGL_debug_renderer_info');
  const renderer=gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER);
  if(!gl.getContextAttributes().alpha)throw Error('Hit diagnostics need alpha');
  const methods=['full','static','global','current','swept'];
  const rows=[],builds=[],syncPixel=new Uint8Array(4);
  const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  function read(bytes){
    gl.readPixels(0,0,bytes===syncPixel?1:display.width,bytes===syncPixel?1:display.height,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
    if(gl.getError()||gl.isContextLost())throw Error('Invalid WebGL readback');
    return bytes;
  }
  function capture(code,t){
    set('checkPoint',code);
    draw('off',t,size);
    return read(new Uint8Array(display.width*display.height*4));
  }
  function diff(a,b){
    let count=0,first=null;
    for(let i=0;i<a.length;i+=4){
      if(a[i]===b[i]&&a[i+1]===b[i+1]&&a[i+2]===b[i+2]&&a[i+3]===b[i+3])continue;
      count++;
      if(!first)first=[i/4%display.width,Math.floor(i/4/display.width)];
    }
    return {count,first};
  }
  const data=volumes(),n=RESECT.n;
  const start=performance.now(),sums=occupancySums(data.mri,n);
  const prefixMs=performance.now()-start;
  const rest=buildOccupancy(sums,n,null);
  const restMs=performance.now()-start-prefixMs;
  // Warm up all diagnostic variants before collecting any timings.
  by('skip').checked=true;
  for(const code of [0,4,6])capture(code,1);
  for(const gain of [1,4]){
    exaggerate(gain);
    for(const stage of ['before','after']){
      by('stage').value=stage;
      by('stage').dispatchEvent(new Event('change'));
      by('pairs').children[0].click();
      const d=RESECT[stage],key=stage+'Bricks';
      const field={field:data[stage],grid:RESECT.grid,extent:RESECT.grid*d.spacing,
        center:d.center,mriCenter:RESECT.center,unit:gain*d.unit};
      const current={...field,instant:true};
      const maps={static:rest};
      for(const method of ['global','swept','current']){
        const begin=performance.now();
        const map=method==='swept'?buildOccupancy(sums,n,field):
          alternative(sums,n,method==='current'?current:{...field,global:true});
        builds.push({stage,gain,method,buildMs:performance.now()-begin,occupied:map.filter(x=>x===0).length});
        maps[method]=map;
      }
      // A full-strength instantaneous box is contained in the swept box.
      if(maps.swept.some((x,i)=>x>maps.current[i]||x<maps.global[i]))throw Error('Bound ordering');
      for(let round=0;round<rounds;round++){
        const clip=round%2?85:0;
        by('clip').value=clip;
        orbit(...[[0,0],[-.5,1.6],[2.1,-1],[1.1,.4]][round%4]);
        const reference=[];
        const others=methods.slice(1);
        const rotate=round%others.length;
        for(const method of ['full',...others.slice(rotate),...others.slice(0,rotate)]){
          by('skip').checked=method!=='full';
          useUndeformedMap(method==='static');
          let uploaded=false;
          for(let frame=0;frame<frames;frame++){
            await tick();
            const t=frame/(frames-1);
            let buildMs=0,uploadMs=0;
            if(t>0&&method!=='full'&&method!=='static'&&(!uploaded||method==='current')){
              const begin=performance.now();
              if(method==='current'){
                current.unit=field.unit*t;
                maps.current=alternative(sums,n,current);
                buildMs=performance.now()-begin;
              }
              const upload=performance.now();
              gl.activeTexture(gl.TEXTURE5);
              brickTexture(key,maps[method]);
              read(syncPixel);
              uploadMs=performance.now()-upload;
              uploaded=true;
            }
            set('checkPoint',0);
            const begin=performance.now();
            draw('off',t,size);
            read(syncPixel);
            const renderMs=performance.now()-begin;
            const rgb=read(new Uint8Array(display.width*display.height*4));
            const hit=capture(6,t),depth=capture(4,t);
            if(display.width!==2*size||display.height!==size)throw Error('Unexpected pane dimensions');
            let surfaces=0;
            for(let i=3;i<hit.length;i+=4){
              if(hit[i]!==depth[i]||hit[i]>2)throw Error('Invalid diagnostic encoding');
              if(hit[i]===2)surfaces++;
            }
            if(!surfaces)throw Error('No surface hits');
            if(method==='full')reference.push({rgb,hit,depth});
            const ref=reference[frame];
            rows.push({stage,gain,clip,round,method,t,buildMs,uploadMs,renderMs,
              color:diff(ref.rgb,rgb),hit:diff(ref.hit,hit),depth:diff(ref.depth,depth)});
          }
        }
      }
    }
  }
  return {renderer,size,rounds,frames,prefixMs,restMs,builds,rows};
}

const tmp=mkdtempSync(join(tmpdir(),'cg-bounds-'));
let browser;
try{
  const file=join(tmp,'bench.html');
  writeFileSync(file,viewer());
  browser=await chromium.launch(process.env.CHROME?{executablePath:process.env.CHROME}:{channel:'chrome'});
  const page=await browser.newPage({viewport:{width:1280,height:1100}});
  page.on('pageerror',e=>console.error(e.message));
  await page.goto(pathToFileURL(file).href+'#benchmark');
  await page.waitForFunction(()=>window.benchCase!==undefined,null,{timeout:60000});
  const result=await page.evaluate(run,{size:320,rounds:4,frames:5,study});
  if(result.rows.length!==5*4*2*2*5)throw Error('Incomplete run');
  const failures=result.rows.filter(r=>r.hit.count||r.depth.count||r.color.count);
  console.log(result.renderer,result.rows.length,'frames');
  for(const method of ['full','static','global','current','swept']){
    const rows=result.rows.filter(r=>r.method===method);
    const mean=k=>+(rows.reduce((a,r)=>a+r[k],0)/rows.length).toFixed(2);
    console.log(method,'mismatched frames',failures.filter(r=>r.method===method).length,
      'mean ms (build, upload, draw)',mean('buildMs'),mean('uploadMs'),mean('renderMs'));
  }
  const metadata={...result,subject,brick,mapBytes:(192/brick)**3,browser:browser.version(),os:platform()+' '+release()};
  writeFileSync(study?join(process.env.STUDY_DIR,'bounds-'+subject+'-'+brick+'.json'):'bounds-bench.json',JSON.stringify(metadata,(k,v)=>typeof v==='number'?+v.toFixed(4):v)+'\n');
  if(failures.some(r=>r.method!=='static')||(!study&&!failures.some(r=>r.method==='static'&&r.gain===4))){
    throw Error('Unexpected differences or ineffective static control. Inspect bounds-bench.json');
  }
}finally{
  await browser?.close();
  rmSync(tmp,{recursive:true,force:true});
}
