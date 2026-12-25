'use strict';
// Diagnostic entry point only. Read the same textures and WebGL canvas as the UI.
function checkLandmarkFrames({gl,display,render,set,vec,bind,by,status,view,selectStage,stop,toggle,seek}){
  const result=[],captures=[];
  function pixels(i){
    const n=display.height, data=new Uint8Array(n*n*4);
    gl.readPixels(n*i,0,n,n,gl.RGBA,gl.UNSIGNED_BYTE,data);
    if(gl.getError()!==gl.NO_ERROR) throw Error('WebGL readback failed');
    return data;
  }
  function capture(name){
    render();
    captures.push([name,display.toDataURL()]);
  }
  function changed(a,b){
    let count=0;
    for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])>=8) count++;
    return count;
  }
  for(const stage of ['before','after']){
    by('stage').value=stage;
    selectStage();
    const data=RESECT[stage];
    // Evaluate the shader's actual trilinear field at each target in RAS mm.
    bind();set('checkPoint',1);gl.viewport(0,0,1,1);
    let maxError=0;
    for(const p of data.points){
      vec('src',p.slice(0,3));vec('dst',p.slice(3));
      gl.drawArrays(gl.TRIANGLES,0,3);
      const rgba=new Uint8Array(4);
      gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
      maxError=Math.max(maxError,Math.hypot(rgba[0]-128,rgba[1]-128,rgba[2]-128)/100);
    }
    set('checkPoint',0);
    if(maxError>.15)throw Error('Wrong field at US landmarks: '+maxError);
    by('pairs').firstElementChild.click();
    if(!by('which').textContent.startsWith('Pair 1 '))throw Error('Cannot select pair');
    selectStage();
    const name='resect-'+stage;
    capture(name);
    by('marks').checked=false;
    render();
    const source=pixels(0),estimate=pixels(1),observed=pixels(2);
    const diff=changed(source,estimate);
    if(!diff||!changed(estimate,observed))throw Error('Static comparison');
    seek(0);
    if(pixels(1).some((v,i)=>v!==source[i])||pixels(2).some((v,i)=>v!==observed[i]))throw Error('Zero mismatch');
    stop();render();
    if(pixels(1).some((v,i)=>v!==estimate[i]))throw Error('Estimate not restored');
    by('contrast').selectedIndex=1;render();
    if(!changed(pixels(0),source))throw Error('No T1 change');
    by('contrast').selectedIndex=0;
    view(true);
    const a=pixels(0),b=pixels(1),d3=changed(a,b);
    seek(0);
    if(pixels(1).some((v,i)=>v!==a[i]))throw Error('3D zero');
    seek(.5);
    if(!changed(a,pixels(1))||!changed(b,pixels(1)))throw Error('3D midpoint');
    by('bands').value='motion';
    seek(1);
    if(!changed(b,pixels(1)))throw Error('Motion bands');
    capture(name+'-bands');
    by('bands').value='tissue';
    capture(name+'-tissue');
    const fixed=pixels(0), endpoint=pixels(1);
    if(!changed(endpoint,b))throw Error('No tissue overlay');
    seek(0);
    const zero=pixels(1);
    seek(.5);
    if(!changed(zero,pixels(1))||!changed(endpoint,pixels(1))||changed(fixed,pixels(0)))throw Error('Tissue motion');
    const pixelsFixed=pixels(0);
    if(fixed.some((v,i)=>v!==pixelsFixed[i]))throw Error('Reference drift');
    result.push(stage+' tissue Δred≥8 '+changed(zero,endpoint)+'/409600');
    if(location.search!=='?tissue')by('bands').value='motion';
    toggle();
    if(stage==='after' && ['?motion','?tissue'].includes(location.search)){
      by('mag').value=158;
      const pane=document.createElement('canvas');
      pane.width=pane.height=display.height;
      const ctx=pane.getContext('2d');
      for(let j=0;j<=40;j++){
        seek(.5-.5*Math.cos(j*Math.PI/40));
        const n=pane.width;
        ctx.drawImage(display,n,0,n,n,0,0,n,n);
        captures.push(['step-'+j,pane.toDataURL('image/webp',.94)]);
      }
      by('mag').value=100;
    }
    toggle();
    by('bands').value='off';
    seek(1);
    if(pixels(1).some((v,i)=>v!==b[i]))throw Error('3D endpoint');
    if(!d3)throw Error('Static cutaway');
    by('marks').checked=true;
    capture(name+'-3d');
    by('clip').value=80;render();capture(name+'-surface');
    if(!by('marks').disabled)throw Error('Hidden landmark displayed');
    view(false);
    result.push(stage+' '+data.points.length+' pairs, max readback '+maxError.toFixed(3)+' mm, changed ≥8: '+diff+'/262144 slice, '+d3+'/409600 3D');
  }
  status.hidden=false;
  status.textContent='PASS · '+result.join(' · ')+' · select, zero, midpoint, endpoint, bands, tissue, T1, cut';
  for(const [name,url] of captures){
    const a=document.createElement('a');
    a.download=name+(name.startsWith('step-')?'.webp':'.png');a.href=url;a.textContent=name;
    by('realNotes').append(a);
  }
}
