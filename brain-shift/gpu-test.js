'use strict';
// Executed only by index.html#test, using the same renderer as the viewer.
function runBrowserChecks({gl,loc,canvas,el,controls,overlay,kinds,draw,reset,chooseCase,togglePlay,demo,fail}){
  function frame(){
    draw();
    const pixels=new Uint8Array(canvas.width*canvas.height*4);
    gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    if(gl.getError()!==gl.NO_ERROR) fail('WebGL error');
    return pixels;
  }
  const initial=frame();
  function differs(name){
    const next=frame();
    if(!next.some((v,i)=>v!==initial[i])) fail('No image change for '+name);
    el('reset').click();
  }
  overlay.value='single';
  differs('single');
  chooseCase(0);
  differs('scenario');
  controls.py.value=16;
  differs('probe');
  controls.yaw.value=90;
  differs('camera');
  controls.density.value=0;
  differs('tissue');
  if(frame().some((v,i)=>v!==initial[i])) fail('Reset image mismatch');
  el('sliceMode').click();
  differs('slice');
  overlay.value='off';
  differs('off');
  // Compare all GPU mask pixels with CPU axis projections at grid centers.
  const volume=Phantom.volume(56,50);
  const evidence=[];
  function capture(name){
    draw();
    evidence.push([name,canvas.toDataURL()]);
  }
  capture('union');
  overlay.value='single';
  capture('baseline');
  overlay.value='union';
  el('sliceMode').click();
  capture('slice');
  el('reset').click();
  el('marker').checked=false;
  for(const axis of ['x','y','z']){
    el(axis).click();
    capture('axis-'+axis);
  }
  controls.py.value=16;
  controls.pz.value=80;
  capture('far');
  el('reset').click();
  el('measure').click();
  if(!el('counts').textContent.includes('added ')) fail('Empty metrics');
  for(const axis of ['x','y','z']){
    el(axis).click();
    draw();
    const expected=new Uint8Array(96*96);
    for(let i=0;i<96**3;i++){
      const x=i%96,y=Math.floor(i/96)%96,z=Math.floor(i/9216);
      const j=axis==='x'?95-z+96*y:axis==='y'?x+96*(95-z):x+96*y;
      expected[j]|=volume[2*i+1];
    }
    gl.viewport(0,0,96,96);
    gl.uniform1i(loc('diagnostic'),1);
    gl.uniform1f(loc('zoom'),54/48);
    gl.drawArrays(gl.TRIANGLES,0,3);
    const pixels=new Uint8Array(96*96*4);
    gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    expected.forEach((mask,i)=>{
      if(Boolean(mask&4)!==Boolean(pixels[i*4]) || Boolean(mask)!==Boolean(pixels[i*4+1]))
        fail('GPU mask mismatch '+axis+' at '+i);
    });
    gl.uniform1i(loc('diagnostic'),0);
    gl.viewport(0,0,canvas.width,canvas.height);
  }
  gl.viewport(0,0,96,96);
  gl.uniform1i(loc('diagnostic'),1);
  gl.uniform1f(loc('zoom'),54/48);
  for(const [yaw,pitch,expectedCount] of [[18,12,712],[43,27,590],[74,-33,438]]){
    gl.uniform2f(loc('angle'),yaw*Math.PI/180,pitch*Math.PI/180);
    gl.drawArrays(gl.TRIANGLES,0,3);
    const readback=new Uint8Array(96*96*4);
    gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,readback);
    const count=readback.filter((v,i)=>i%4===1 && v).length;
    if(count!==expectedCount) fail('Oblique '+yaw+' got '+count);
  }
  gl.uniform1i(loc('diagnostic'),0);
  gl.viewport(0,0,canvas.width,canvas.height);
  if(gl.getError()!==gl.NO_ERROR) fail('Diagnostic WebGL error');
  el('reset').click();
  // Compare the actual MRI texture with an independent CPU pullback.
  // For each x, the distance to the nearest anchored edge determines how
  // much of the row displacement applies. No shader code is shared.
  function cpuSlice(x,y,z,peak){
    const d=peak*Math.exp(-.5*(Math.hypot(y-controls.py.value,z-controls.pz.value)/18)**2);
    const edge=Math.max(0,Math.min(1,(x-5)/(40.5+d),(90-x)/(27.5-d)));
    const src=x-d*edge**2*(3-2*edge);
    // OpenGL trilinear coordinates, including the texel-center correction.
    const xyz=[src,y,z].map(v=>v*1.5+.25);
    const [i,j,k]=xyz.map(Math.floor), [u,v,w]=xyz.map(t=>t%1);
    let result=0;
    for(let a=0;a<2;a++) for(let b=0;b<2;b++) for(let c=0;c<2;c++){
      const off=i+a+144*(j+b+144*(k+c));
      result+=demo[4*off]*(a?u:1-u)*(b?v:1-v)*(c?w:1-w);
    }
    return Math.round(result);
  }
  kinds.selectedIndex=1;
  reset();
  el('after').click();
  el('sliceMode').click();
  const checks=[];
  for(const [py,pz,z] of [[54,59,59],[40,64,50]]){
    controls.py.value=py;
    controls.pz.value=pz;
    controls.slice.value=z;
    for(const [k,peak] of Phantom.shifts.entries()){
      chooseCase(k);
      draw();
      gl.viewport(0,0,96,96);
      gl.uniform1f(loc('zoom'),54/48);
      gl.drawArrays(gl.TRIANGLES,0,3);
      const pixels=new Uint8Array(96*96*4);
      gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      let maxDiff=0;
      for(let y=0;y<96;y++) for(let x=0;x<96;x++){
        const expected=cpuSlice(x,y,z,peak);
        maxDiff=Math.max(maxDiff,Math.abs(pixels[4*(x+96*y)]-expected));
      }
      if(maxDiff>2) fail('Slice error '+maxDiff+' at peak '+peak);
      checks.push(maxDiff);
    }
  }
  gl.viewport(0,0,640,640);
  function changed(a,b){
    let n=0;
    for(let i=0;i<a.length;i+=4) if(Math.abs(a[i]-b[i])>=8) n++;
    return n;
  }
  reset();
  capture('mri-pair');
  if(location.search==='?loop') evidence.push(['motion-42',canvas.toDataURL('image/webp',.93)]);
  el('before').click();
  const before=frame();
  capture('mri-volume-off');
  el('after').click();
  const after=frame();
  capture('mri-volume');
  const volumeChange=changed(before,after);
  if(!volumeChange) fail('No change to volume with overlays off');
  chooseCase(2);
  if(frame().some((v,i)=>v!==before[i])) fail('Zero shift changed anatomy');
  chooseCase(4);
  controls.depth.value=34;
  el('compare').click();
  capture('mri-cut');
  controls.depth.value=0;
  el('sliceMode').click();
  capture('mri-slices');
  el('before').click();
  const originalSlice=frame();
  capture('mri-slice');
  el('after').click();
  const movedSlice=frame();
  capture('mri-shifted');
  const sliceChange=changed(originalSlice,movedSlice);
  if(!sliceChange) fail('No change to slice with overlays off');
  overlay.value='union';
  capture('mri-overlay');
  reset();
  el('after').click();
  overlay.value='motion';
  if(!changed(frame(),after)) fail('Motion map inactive');
  capture('mri-map');
  // Exercise playback with a deterministic clock, even in headless Chrome.
  reset();
  el('after').click();
  togglePlay(0);
  function playback(t){
    draw(t,true);
    const data=new Uint8Array(640*640*4);
    gl.readPixels(0,0,640,640,gl.RGBA,gl.UNSIGNED_BYTE,data);
    return data;
  }
  if(playback(0).some((v,i)=>v!==before[i]) ||
     playback(2100).some((v,i)=>v!==after[i]) ||
     playback(4200).some((v,i)=>v!==before[i])) fail('Playback endpoints');
  if(location.search==='?loop'){
    for(let i=0;i<42;i++){
      draw(i*50,true);
      evidence.push(['motion-'+i,canvas.toDataURL('image/webp',.93)]);
    }
  }
  kinds.selectedIndex=0;
  reset();
  if(frame().some((v,i)=>v!==initial[i])) fail('Context restore');
  el('status').textContent='PASS · 7 changes, reset, 3 axis masks, 3 oblique counts, MRI 10 slices max errors '+
    checks.join(',')+' · changed red ≥8 of 409600: volume '+volumeChange+', slice '+sliceChange+' · zero, map, playback, restore';
  for(const [name,url] of evidence){
    const link=document.createElement('a');
    link.download=name+(name.startsWith('motion-')?'.webp':'.png');
    link.href=url;
    link.textContent=' Save '+name+' ';
    document.querySelector('main').append(link);
  }
}
