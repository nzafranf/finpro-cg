// Compare empty-space skipping with full marching for every prepared RESECT patient.
//
//   NODE_PATH=... node check-all-cases.mjs DIR CASE KIND        exactness, KIND = warp | residual
//   NODE_PATH=... node check-all-cases.mjs DIR CASE KIND time   paired draw times
//   NODE_PATH=... node check-all-cases.mjs DIR CASE KIND hidden share of moved pixels with little brightness change
//   SIZE=640 REPEATS=5 ... time    timing at another pane size
//   VIEW=before,2,1 ... node check-all-cases.mjs DIR CASE KIND capture
//                                                               images of one view (stage, view, slider)
//
// DIR/all/caseN-KIND.json comes from prepare_all_cases.py. The page is a private copy.
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,mkdtempSync,rmSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const {chromium}=createRequire(import.meta.url)('playwright');
const [dir,subject,kind,mode='exact']=process.argv.slice(2);
if(!['warp','residual'].includes(kind)||!['exact','time','capture','hidden'].includes(mode))throw Error('Arguments: DIR CASE KIND [time]');
const input=JSON.parse(readFileSync(join(dir,'all',`case${subject}-${kind}.json`),'utf8'));

function patch(source,anchor,replacement){
  if(source.split(anchor).length!==2)throw Error('Expected one occurrence of '+anchor);
  return source.replace(anchor,()=>replacement);
}
function viewer(){
  const read=name=>readFileSync(new URL(name,import.meta.url),'utf8');
  let view=patch(read('landmark-view.js'),'window.benchCase={','window.benchCase={brickTexture,');
  view=patch(view,"if(data.effect.length!==RESECT[s].points.length)throw Error('Sensitivity pair count');","");
  let shader=patch(read('landmark-shader.js'),'int hitKind=0;','int firstIndex=0; int hitKind=0;');
  shader=patch(shader,'hitKind=2;hitT=t;','firstIndex=i;hitKind=2;hitT=t;');
  shader=patch(shader,'if(checkPoint==2){',`if(checkPoint==6){
    color=vec4(firstIndex/256,firstIndex%256,0,hitKind)/255.;
    return;
  }
  if(checkPoint==2){`);
  // The global bound applies one signed range per axis to every brick.
  let maps=patch(read('occupancy.js'),'function buildOccupancy(sums,n,warp){','function globalOccupancy(sums,n,warp){');
  maps=patch(maps,'low=[0,1,2].map(c=>brickBound(field,grid,c,ranges,Math.min));',`
    const lo=[0,0,0],hi=[0,0,0];
    for(let i=0;i<field.length;i++){const c=i%4;if(c<3){lo[c]=Math.min(lo[c],field[i]-128);hi[c]=Math.max(hi[c],field[i]-128);}}
    low=lo.map(v=>new Int16Array(map.length).fill(v));`);
  maps=patch(maps,'high=[0,1,2].map(c=>brickBound(field,grid,c,ranges,Math.max));','high=hi.map(v=>new Int16Array(map.length).fill(v));');
  const alt=maps.slice(maps.indexOf('function globalOccupancy('),maps.indexOf('// Two sweeps'));
  let html=read('index.html');
  const anchor='<script src="resect-case1.js"></script>';
  html=patch(html,anchor,anchor+'<script>{const extra='+JSON.stringify(input)+';RESECT.mri=extra.mri;RESECT.center=extra.center;for(const st of extra.stages)Object.assign(RESECT[st],extra[st]);}</script>');
  for(const [name,src] of [['landmark-view.js',view],['landmark-shader.js',shader],['occupancy.js',read('occupancy.js')+'\n'+alt]])
    html=patch(html,'<script src="'+name+'"></script>','<script>'+src+'</script>');
  return patch(html,'<meta charset="utf-8">','<meta charset="utf-8"><base href="'+new URL('.',import.meta.url).href+'">');
}

async function run({size,mode,stages,repeats,shot}){
  const {gl,display,draw,set,orbit,volumes,brickTexture,useUndeformedMap,compare}=window.benchCase;
  const by=id=>document.getElementById(id), one=new Uint8Array(4);
  by('contrast').selectedIndex=1;
  const ext=gl.getExtension('WEBGL_debug_renderer_info');
  const renderer=gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER);
  const read=bytes=>{
    gl.readPixels(0,0,bytes===one?1:display.width,bytes===one?1:display.height,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
    if(gl.getError()||gl.isContextLost())throw Error('Invalid WebGL readback');
    return bytes;
  };
  const capture=(code,t)=>{set('checkPoint',code);draw('off',t,size);return read(new Uint8Array(display.width*display.height*4));};
  const differ=(a,b)=>{const x=new Uint32Array(a.buffer),y=new Uint32Array(b.buffer);let k=0;for(let i=0;i<x.length;i++)k+=x[i]!==y[i];return k;};
  const data=volumes(),n=RESECT.n,sums=occupancySums(data.mri,n),rest=buildOccupancy(sums,n,null);
  const orbits=[[0,0],[-.5,1.6],[2.1,-1],[1.1,.4]], rows=[], builds=[];
  by('skip').checked=true;for(const code of [0,4,6])capture(code,1);
  if(mode==='hidden'){
    // Same views as check-compare.mjs at zero cut, on T1. Thresholds: moved 1 mm, brightness 4, 8 and 16 levels.
    set('checkPoint',0);by('compareMode').value='hidden';by('arrows').checked=false;by('clip').value=0;by('mag').value=100;
    for(const stage of stages){
      by('stage').value=stage;by('stage').dispatchEvent(new Event('change'));
      for(const pair of [0,6]){
        by('pairs').children[pair].click();
        orbits.forEach((o,view)=>{
          orbit(...o);
          for(const levels of [4,8,16]){
            compare.thresholds(1,levels);draw('off',1,size);
            const c=compare.counts();
            rows.push({stage,pair:pair+1,view,levels,surface:c.surface,moved:c.seen+c.hidden,hidden:c.hidden,spurious:c.spurious});
          }
        });
      }
    }
    return {renderer,size,builds,rows};
  }
  for(const stage of stages){
    by('stage').value=stage;by('stage').dispatchEvent(new Event('change'));by('pairs').children[0].click();
    const d=RESECT[stage],field={field:data[stage],grid:RESECT.grid,extent:RESECT.grid*d.spacing,center:d.center,mriCenter:RESECT.center,unit:d.unit};
    const maps={};
    const makers=[['global',globalOccupancy],['swept',buildOccupancy]];
    const jobs=Array.from({length:mode==='time'?6:1},()=>Math.random()<.5&&mode==='time'?[...makers].reverse():makers).flat();
    for(const [method,make] of jobs){
      const from=performance.now();maps[method]=make(sums,n,field);
      builds.push({stage,method,ms:performance.now()-from,occupied:maps[method].filter(v=>v===0).length});
    }
    builds.push({stage,method:'static',occupied:rest.filter(v=>v===0).length});
    const use=method=>{
      by('skip').checked=method!=='full';useUndeformedMap(method==='static');
      if(maps[method]){gl.activeTexture(gl.TEXTURE5);brickTexture(stage+'Bricks',maps[method]);}
    };
    for(let view=0;view<4;view++){
      const clip=view%2?85:0;by('clip').value=clip;orbit(...orbits[view]);
      if(mode==='capture'){
        if(stage!==shot[0]||view!==+shot[1])continue;
        const images={};
        for(const method of ['full','static','swept']){
          use(method);set('checkPoint',0);draw('off',+shot[2],size);
          images[method]=display.toDataURL('image/png');
        }
        return {images};
      }
      if(mode==='exact'){
        for(const t of [.25,.5,.75,1]){
          let ref;
          for(const method of ['full','static','global','swept']){
            use(method);
            const got=[0,6,4].map(code=>capture(code,t));
            if(method==='full'){
              ref=got;let surface=0;for(let i=3;i<got[1].length;i+=4)surface+=got[1][i]===2;
              if(!surface)throw Error('No surface hits');
              rows.push({stage,view,t,method,surface});
            }else rows.push({stage,view,t,method,color:differ(ref[0],got[0]),hit:differ(ref[1],got[1]),depth:differ(ref[2],got[2])});
            await new Promise(r=>setTimeout(r));
          }
        }
      }else{
        // One block draws every method once in random order, so drift affects all alike.
        set('checkPoint',0);
        const order=['full','full2','static','global','swept'];
        for(let block=-2;block<repeats;block++){
          for(let i=order.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]];}
          for(const method of order){
            use(method==='full2'?'full':method);
            draw('off',1,size);read(one);         // settle the state change
            const from=performance.now();
            for(let k=0;k<3;k++){draw('off',1,size);read(one);}
            const ms=(performance.now()-from)/3;
            if(block>=0)rows.push({stage,view,block,method,ms});
          }
          await new Promise(r=>requestAnimationFrame(r));
        }
      }
    }
  }
  return {renderer,size,builds,rows};
}

const tmp=mkdtempSync(join(tmpdir(),'cg-all-'));
let browser;
try{
  const file=join(tmp,'bench.html');
  writeFileSync(file,viewer());
  const args=process.env.SOFTWARE?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:[];
  browser=await chromium.launch({channel:'chrome',args});
  const page=await browser.newPage({viewport:{width:1280,height:1100}});
  page.on('pageerror',e=>console.error(e.message));
  await page.goto(pathToFileURL(file).href+'#benchmark');
  await page.waitForFunction(()=>window.benchCase!==undefined,null,{timeout:90000});
  const result=await page.evaluate(run,{size:Number(process.env.SIZE)||({capture:960,hidden:432}[mode]||320),mode,stages:input.stages,repeats:Number(process.env.REPEATS||12),shot:(process.env.VIEW||'').split(',')});
  mkdirSync(join(dir,'out'),{recursive:true});
  if(mode==='capture'){
    for(const [method,url] of Object.entries(result.images))
      writeFileSync(join(dir,'out',`capture-${subject}-${process.env.VIEW}-${method}.png`),Buffer.from(url.split(',')[1],'base64'));
  }else writeFileSync(join(dir,'out',`${mode}${process.env.SIZE||''}-${subject}-${kind}.json`),JSON.stringify({case:+subject,kind,mode,browser:browser.version(),...result},(k,v)=>typeof v==='number'?+v.toFixed(4):v));
  if(mode==='exact'){
    const bad=m=>result.rows.filter(r=>r.method===m&&(r.color||r.hit||r.depth)).length;
    console.log(subject,kind,'views',result.rows.filter(r=>r.method==='full').length,'failed: static',bad('static'),'global',bad('global'),'swept',bad('swept'));
  }else if(mode==='hidden')console.log(subject,kind,result.rows.length,'rows');
  else if(mode==='time')console.log(subject,kind,'timed',result.rows.length,result.renderer);
}finally{await browser?.close();rmSync(tmp,{recursive:true,force:true});}
