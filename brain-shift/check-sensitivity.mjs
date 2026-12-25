// Runs inside the same offline Chrome harness as the original benchmark.
import {writeFileSync} from 'node:fs';
async function exercise(){
  while(!window.benchCase){
    if(document.getElementById('lmLoading').textContent.includes('unavailable'))throw Error('Load failed');
    await new Promise(requestAnimationFrame);
  }
  const {gl,display,draw}=window.benchCase;
  const by=id=>document.getElementById(id);
  const check=(ok,msg)=>{if(!ok)throw Error(msg)};
  const checkpoint=gl.getUniformLocation(gl.getParameter(gl.CURRENT_PROGRAM),'checkPoint');
  function read(i,n=display.height){
    const out=new Uint8Array(n*n*4);
    gl.readPixels(i*n,0,n,n,gl.RGBA,gl.UNSIGNED_BYTE,out);
    check(!gl.getError()&&!gl.isContextLost(),'WebGL error');
    return out;
  }
  const same=(a,b)=>a.every((v,i)=>v===b[i]);
  let worst=0,samples=0;
  for(const stage of ['before','after']){
    by('stage').value=stage;
    by('stage').dispatchEvent(new Event('change'));
    for(const [i,btn] of [...by('pairs').children].entries()){
      btn.click();
      for(const mode of ['spread','effect']){
        by(mode).click();
        draw('sensitivity',1,80);
        gl.uniform1i(checkpoint,3);
        gl.viewport(0,0,1,1);
        gl.drawArrays(gl.TRIANGLES,0,3);
        const bytes=read(0,1);
        gl.uniform1i(checkpoint,0);
        const exact=mode==='spread'?sensitivityData[stage].points[i]:RESECT[stage].held[i];
        worst=Math.max(worst,Math.abs((bytes[0]*256+bytes[1])/100-exact));
        samples++;
      }
    }
    by('pairs').children[8].click();
    for(const view of ['planeView','cutView']){
      by(view).click();
      by('marks').checked=false;
      draw('off',1,320);
      const fixed=read(0),base=read(1),us=view==='planeView'?read(2):null;
      by('spread').click();
      draw('sensitivity',1,320);
      const spread=read(1);
      check(!same(base,spread)&&same(fixed,read(0)),'Missing spread or changed reference');
      if(us)check(same(us,read(2)),'US changed');
      if(by('skip')&&!us){
        by('skip').checked=true;
        draw('sensitivity',1,320);
        check(same(spread,read(1))&&same(fixed,read(0)),'Skipping changed spread');
        by('skip').checked=false;
      }
      by('effect').click();
      draw('sensitivity',1,320);
      const effect=read(1);
      check(!same(effect,spread)&&!same(effect,base),'Effect mode');
      draw('sensitivity',.5,320);
      check(!same(effect,read(1))&&same(fixed,read(0)),'Intermediate warp');
      draw('sensitivity',0,320);
      check(same(fixed,read(1)),'Nonzero at rest');
      draw('off',1,320);
      check(same(base,read(1)),'MRI restore');
    }
  }
  check(samples===54 && worst<.25,'Atlas lookup error '+worst);
  by('bands').value='sensitivity';
  by('bands').dispatchEvent(new Event('change'));
  return {samples,worst};
}

export async function checkSensitivity(evaluate,capture){
  const {result,exceptionDetails}=await evaluate('('+exercise.toString()+')()');
  if(exceptionDetails)throw Error(exceptionDetails.exception.description);
  console.log('PASS: 2 stages, 3D and slice, both maps, zero, midpoint, fixed MRI, US, restore',result.value);
  for(const mode of ['spread','effect']){
    await evaluate("document.getElementById('"+mode+"').click();new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))");
    const {data}=await capture('Page.captureScreenshot');
    writeFileSync('sensitivity-'+mode+'.png',Buffer.from(data,'base64'));
  }
}
