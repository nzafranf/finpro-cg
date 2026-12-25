'use strict';
// Independent of the synthetic probe, camera and target bit masks.
function landmarkViewer(){
  const by=id=>document.getElementById(id);
  const display=by('matchCanvas'), status=by('lmLoading');
  const stage=by('stage'), contrast=by('contrast'), mag=by('mag'), clip=by('clip'), marks=by('marks');
  let program,gl,compare,overlayBeforeCompare=null,ready,initialized=false,occupancyMs=0,undeformedMap=false,gain=1,pair=0,cut=false,animation=null,amount=1,started=0;
  let yaw=0,pitch=0,dragging=false;
  const sub=(a,b)=>a.map((v,i)=>v-b[i]);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit=a=>a.map(x=>x/Math.hypot(...a));
  let singleEffect=false;
  // Task C. These values reproduce the original renderer exactly.
  const standard={step:.75,refine:5,taps:6,gradient:0,gradientMM:.85,shading:0};
  let quality={...standard};
  function applyQuality(){
    const q=quality;
    scalar('stepMM',q.step);
    // 336 mm is longer than the diagonal of the 192 mm cube.
    set('maxSteps',Math.ceil(336/q.step));
    set('refineSteps',q.refine);
    set('shadowTaps',q.taps);
    scalar('shadowGap',q.taps>1?9/(q.taps-1):0);
    set('gradientMode',q.gradient);
    scalar('gradientMM',q.gradientMM);
    set('shading',q.shading);
  }
  const combine=(a,b,theta)=>a.map((x,i)=>x*Math.cos(theta)+b[i]*Math.sin(theta));
  const loc=name=>gl.getUniformLocation(program,name);
  const set=(name,value)=>gl.uniform1i(loc(name),+value);
  const scalar=(name,value)=>gl.uniform1f(loc(name),value);
  const vec=(name,value)=>gl.uniform3fv(loc(name),value);
  const block=()=>RESECT[stage.value];
  const measurements=()=>block().points.map(p=>Math.hypot(...sub(p.slice(3),p.slice(0,3))));
  const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
  const atlases={},volumes={};
  async function texture(name,src,n){
    const img=new Image();
    await new Promise((resolve,reject)=>{
      img.onload=resolve;
      img.onerror=()=>reject(Error('Cannot decode '+name));
      img.src=src;
    });
    if(img.width*img.height!==n**3) throw Error('Unexpected volume dimensions');
    const c=document.createElement('canvas');
    c.width=img.width;c.height=img.height;
    const ctx=c.getContext('2d');
    ctx.drawImage(img,0,0);
    const bytes=new Uint8Array(ctx.getImageData(0,0,c.width,c.height).data.buffer);
    c.width=c.height=0;
    const t=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_3D,t);
    for(const param of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_R])
      gl.texParameteri(gl.TEXTURE_3D,param,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    if(name.startsWith('sens-')){
      // The PNG is single channel. Retain just one byte per texel on the GPU.
      const r=new Uint8Array(n**3);
      for(let i=0;i<r.length;i++)r[i]=bytes[4*i];
      gl.texImage3D(gl.TEXTURE_3D,0,gl.R8,n,n,n,0,gl.RED,gl.UNSIGNED_BYTE,r);
    }else gl.texImage3D(gl.TEXTURE_3D,0,gl.RGBA8,n,n,n,0,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
    atlases[name]=t;
    return bytes;
  }
  // Built when skipping is first switched on, so other visitors don't wait for it.
  function buildMaps(){
    const began=performance.now();
    const sums=occupancySums(volumes.mri,RESECT.n);
    brickTexture('restBricks',buildOccupancy(sums,RESECT.n,null));
    for(const s of ['after','before']){
      const data=RESECT[s];
      brickTexture(s+'Bricks',buildOccupancy(sums,RESECT.n,{field:volumes[s],grid:RESECT.grid,unit:gain*data.unit,
        extent:RESECT.grid*data.spacing,center:data.center,mriCenter:RESECT.center}));
    }
    occupancyMs=performance.now()-began;
    // Only the check rebuilds the maps. Otherwise free about 50 MB.
    if(location.hash!=='#benchmark')for(const name in volumes)delete volumes[name];
  }
  // Integer textures cannot be filtered. Each brick is read exactly.
  function brickTexture(name,bytes){
    const n=Math.round(Math.cbrt(bytes.length)),t=gl.createTexture();
    gl.deleteTexture(atlases[name]||null);
    gl.bindTexture(gl.TEXTURE_3D,t);
    for(const param of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_R])
      gl.texParameteri(gl.TEXTURE_3D,param,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
    gl.texImage3D(gl.TEXTURE_3D,0,gl.R8UI,n,n,n,0,gl.RED_INTEGER,gl.UNSIGNED_BYTE,bytes);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT,4);
    atlases[name]=t;
  }
  async function init(){
    gl=display.getContext('webgl2',{antialias:false});
    if(!gl)throw Error('WebGL2 is unavailable');
    compare=comparison({gl,display,by,mainProgram:()=>program});
    program=gl.createProgram();
    function attach(type,source){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);
    }
    attach(gl.VERTEX_SHADER,'#version 300 es\nout vec2 uv;void main(){uv=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(uv,0.,1.);}');
    attach(gl.FRAGMENT_SHADER,landmarkFragment);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.disable(gl.DITHER);
    set('mri',0);set('field',1);set('ultrasound',2);set('regions',3);set('tissues',4);set('occupancy',5);
    vec('mriCenter',RESECT.center);
    const loads=[texture('tissue',anatomyAtlas,RESECT.n),texture('mri',RESECT.mri,RESECT.n).then(b=>{volumes.mri=b})];
    for(const s of ['after','before']){
      loads.push(texture(s+'Bands',zones[s],RESECT.grid),texture(s,RESECT[s].field,RESECT.grid).then(b=>{volumes[s]=b}),texture(s+'US',RESECT[s].ultrasound,RESECT.usN));
    }
    set('sensitivityMap',6);
    scalar('sensScale',255*sensitivityData.unit);
    for(const s of ['before','after']){
      const data=sensitivityData[s];
      if(data.effect.length!==RESECT[s].points.length)throw Error('Sensitivity pair count');
      [data.spread,...data.effect].forEach((src,i)=>{
        loads.push(texture('sens-'+s+'-'+i,src,sensitivityData.n));
      });
    }
    await Promise.all(loads);
    // The shader needs a valid texture here even while skipping is off.
    brickTexture('noBricks',new Uint8Array(1));
    if(gl.getError()!==gl.NO_ERROR)throw Error('Texture upload failed');
    initialized=true;
    status.hidden=true;
  }
  function bind(){
    const data=block();
    ['mri',stage.value,stage.value+'US',stage.value+'Bands','tissue'].forEach((key,i)=>{
      gl.activeTexture(gl.TEXTURE0+i);
      gl.bindTexture(gl.TEXTURE_3D,atlases[key]);
    });
    vec('dataCenter',data.center);
    scalar('extent',RESECT.grid*data.spacing);
    scalar('usExtent',RESECT.usN*data.usSpacing);
    scalar('scale',gain*data.unit);
  }
  function focus(i){
    stop();
    pair=i;
    yaw=0; pitch=0; clip.value=0;
    const p=block().points[i],d=measurements();
    const delta=sub(p.slice(3),p.slice(0,3));
    by('heldPair').textContent='With pair '+(i+1)+' left out, the fit misses its MRI point by '+block().held[i].toFixed(2)+' mm.';
    by('which').textContent='Pair '+(i+1)+(d[i]===Math.max(...d)?' · largest offset':' of '+d.length);
    by('length').textContent=d[i].toFixed(2)+' mm';
    by('delta').textContent='Δ RAS '+delta.map(x=>(x>=0?'+':'')+x.toFixed(2)).join('  ');
    [...by('pairs').children].forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)));
    render();
  }
  function selectStage(){
    bind();
    const d=measurements();
    by('pairs').replaceChildren(...d.map((mm,i)=>{
      const btn=document.createElement('button');
      btn.innerHTML='<i style="height:'+Math.max(3,Math.round(mm*5))+'px"></i>'+(i+1);
      btn.title='Pair '+(i+1)+' · '+mm.toFixed(2)+' mm';
      btn.setAttribute('aria-label',btn.title);
      btn.onclick=()=>focus(i);
      return btn;
    }));
    by('study').innerHTML=d.length+' pairs · mean offset<br>'+mean(d).toFixed(2)+' mm<br>Held-out mean '+mean(block().held).toFixed(2)+' mm';
    by('observed').textContent='RESECT Case 1 · MRI to '+(stage.value==='after'?'post':'pre')+'-resection ultrasound · Select a bar to inspect a pair. All '+d.length+' pairs drive the warp.';
    focus(d.indexOf(Math.max(...d)));
  }
  function render(benchmarkSize){
    if(!initialized || by('real').hidden)return;
    const p=block().points[pair],src=p.slice(0,3),dst=p.slice(3);
    const n=cut?compare.panes():3, res=typeof benchmarkSize==="number"?benchmarkSize:dragging?320:animation!==null?432:cut?640:512;
    if(display.width!==res*n||display.height!==res){
      display.width=res*n;display.height=res;
    }
    by('real').classList.toggle('cut',cut);
    by('real').classList.toggle('compare',cut&&n===3);
    by('compareBar').hidden=!cut;
    by('arrowScaleValue').value='×'+by('arrowScale').value;
    by('cutView').setAttribute('aria-pressed',String(cut));
    by('planeView').setAttribute('aria-pressed',String(!cut));
    by('clipControl').hidden=by('skipControl').hidden=by('accuracyBar').hidden=!cut;
    by('clipValue').value=clip.value;
    // The overlays draw lines on the warped pane only, which would show up as a difference.
    // Remember the chosen one and bring it back when the third pane goes away.
    if(cut&&n===3){
      if(overlayBeforeCompare===null&&by('bands').value!=='off')overlayBeforeCompare=by('bands').value;
      by('bands').value='off';
    }else if(overlayBeforeCompare!==null){
      by('bands').value=overlayBeforeCompare;overlayBeforeCompare=null;
    }
    by('bands').disabled=cut&&n===3;
    const mode=by('bands').value, overlay=mode!=='off';
    // Landmark rings differ between panes, so they would show up in a comparison too.
    marks.disabled=(cut && +clip.value!==0)||overlay||amount!==1||animation!==null||(cut&&n===3);
    const sensitive=mode==='sensitivity';
    set('showSensitivity',sensitive);
    by('sensitivityPanel').hidden=!sensitive;
    by('tissueNote').hidden=mode!=='tissue';
    if(sensitive){
      by('spread').setAttribute('aria-pressed',String(!singleEffect));
      by('effect').setAttribute('aria-pressed',String(singleEffect));
      by('effect').textContent='Omit pair '+(pair+1);
      const mm=singleEffect?block().held[pair]:sensitivityData[stage.value].points[pair];
      by('sensMetric').textContent=(singleEffect?'Change from full fit':'RMS spread across '+block().points.length+' refits')+
        ' · '+(mm*amount).toFixed(2)+' mm at US point '+(pair+1);
      by('sensInfo').textContent='Color shows sensitivity at this warp. The MRI uses all pairs. No confidence level.';
    }
    by('bandKey').hidden=mode!=='motion';
    by('tissueKey').hidden=mode!=='tissue';
    by('progress').value=Math.round(amount*100);
    by('percent').value=by('progress').value+'%';
    by('fitTitle').textContent=amount===0?'Pre-op MRI':amount===1?'Warped MRI · estimate':'Interpolated MRI';
    scalar('amount',amount);
    set('bands',mode==='motion');set('anatomy',mode==='tissue');
    by('orient').textContent=cut?
      'Drag to orbit both · 10 mm bars'+(mode==='tissue'?' · Estimated tissues on section':sensitive?' · Sensitivity on right':overlay?' · Estimated movement':marks.disabled?'':' · Points projected'):
      'Oblique plane · MRI to US points right · 5 mm bars';
    // The chosen landmark pair is in plane, with the US point on the right.
    // Rotate the camera in 3D only. Never rotate the data relative to each other.
    let u=unit(sub(dst,src));
    let normal=unit(cross(u,Math.abs(u[2])<.94?[0,0,1]:[0,1,0]));
    if(cut && normal[0]<0) normal=normal.map(x=>-x);
    let v=cross(normal,u);
    const front=combine(normal,u,cut?yaw-.84:0);
    let right=unit(cross(v,front));
    const eye=combine(front,v,cut?pitch-.32:0);
    // Keep superior toward screen up on the initial cutaway.
    if(cut && v[2]<0) right=right.map(x=>-x);
    vec('src',src);vec('dst',dst);vec('normal',normal);
    const upward=unit(cross(eye,right)),widthMM=(cut?168:48)*100/mag.value;
    vec('right',right);vec('up',upward);vec('eye',eye);
    scalar('widthMM',widthMM);
    scalar('resolution',res);
    scalar('cutMM',+clip.value);
    const skip=by('skip').checked;
    if(skip&&!atlases.restBricks){buildMaps();bind()}
    set('skipEmpty',skip);
    applyQuality();
    set('cut',cut);set('flair',contrast.selectedIndex===0);set('marks',marks.checked&&!marks.disabled);
    // Task D keeps the depth of each surface pixel, so the panes go to a texture first.
    const offscreen=cut&&compare.active();
    if(offscreen)compare.begin(res);
    set('gbuf',offscreen);
    for(let panel=0;panel<(cut?2:3);panel++){
      // Bind after optional lazy uploads (e.g. Task B builds maps on first use).
      gl.activeTexture(gl.TEXTURE6);
      gl.bindTexture(gl.TEXTURE_3D,atlases['sens-'+stage.value+'-'+(singleEffect?pair+1:0)]);
      gl.viewport(panel*res,0,res,res);
      set('panel',panel);
      const warped=panel===1&&amount>0;
      set('warped',warped);
      gl.activeTexture(gl.TEXTURE5);
      gl.bindTexture(gl.TEXTURE_3D,atlases[!skip?'noBricks':warped&&!undeformedMap?stage.value+'Bricks':'restBricks']);
      gl.drawArrays(gl.TRIANGLES,0,3);
    }
    if(offscreen){
      const data=block();
      compare.end({res,src,dst,right,up:upward,eye,normal,cutMM:+clip.value,widthMM,amount,center:data.center,
        extent:RESECT.grid*data.spacing,scale:gain*data.unit,mriCenter:RESECT.center},!dragging&&animation===null);
    }else compare.drop();
  }
  function pause(){
    cancelAnimationFrame(animation);
    animation=null;
    by('blink').textContent='Play shift';
    by('blink').setAttribute('aria-pressed','false');
  }
  function stop(){pause();amount=1}
  function seek(value){amount=value;render()}
  function frame(now){
    animation=requestAnimationFrame(frame);
    seek(.5-.5*Math.cos(Math.max(0,now-started)*Math.PI/2800));
  }
  function toggle(){
    if(animation!==null){pause();render();return}
    by('blink').textContent='Pause';
    by('blink').setAttribute('aria-pressed','true');
    started=performance.now()-(amount===1?0:Math.acos(1-2*amount)*2800/Math.PI);
    animation=requestAnimationFrame(frame);
    if(amount===1)seek(0);
  }
  by('progress').oninput=e=>{pause();seek(+e.target.value/100)};
  by('spread').onclick=()=>{singleEffect=false;render()};
  by('effect').onclick=()=>{singleEffect=true;render()};
  by('bands').onchange=render;
  function view(to3d){
    cut=to3d;
    mag.value=100;clip.value=0;pitch=yaw=0;
    stop();render();
  }
  async function reset(){
    try{
      ready ||= init();
      await ready;
      cut=dragging=false;
      stage.value=location.hash==='#pre-resection'?'before':'after';contrast.selectedIndex=0;
      marks.checked=true;by('skip').checked=false;mag.value=100;
      quality={...standard};by('rayStep').value='0.75';by('shading').value='0';
      overlayBeforeCompare=null;by('compareMode').value='off';by('arrows').checked=false;by('hideBehind').checked=true;by('arrowScale').value=1;
      by('bands').value=['#landmark-test','#slices','#cutaway'].includes(location.hash)?'off':location.hash==='#motion'?'motion':'tissue';
      selectStage();
      if(location.hash==='#compare'){by('compareMode').value='hidden';by('arrows').checked=true}
      if(!['#landmark-test','#slices','#pre-resection'].includes(location.hash))view(true);
      if(location.hash==='#benchmark'){
        marks.checked=false;
        window.benchCase={gl,display,set,atlases,compare:compare.debug,volumes:()=>volumes,
          quality(changes){quality={...standard,...changes}},mapTime:()=>occupancyMs,orbit(a,b){yaw=a;pitch=b},
          // Deliberately wrong under deformation. Only a control for check-skipping.mjs.
          useUndeformedMap(on){undeformedMap=on},
          // Exaggerate the warp for the same check. The result is not anatomical.
          exaggerate(k){gain=k;buildMaps();bind()},draw(mode,t,size){
          if(by('bands').value!==mode)by('bands').value=mode;
          amount=t;
          render(size);
        }};
      }
      singleEffect=false;
      if(location.hash==='#sensitivity'){by('bands').value='sensitivity';render()}
      if(location.hash==='#motion')toggle();
      if(location.hash==='#tissues'){mag.value=132;toggle()}
      if(location.hash==='#landmark-test'){
        checkLandmarkFrames({gl,display,render,set,vec,bind,by,status,view,selectStage,stop,toggle,seek});
      }
    }catch(err){
      status.hidden=false;
      status.textContent='Case 1 unavailable · '+err.message;
      console.error(err);
    }
  }
  stage.onchange=()=>{if(initialized)selectStage()};
  by('rayStep').onchange=e=>{quality.step=+e.target.value;render()};
  by('shading').onchange=e=>{quality.shading=+e.target.value;render()};
  contrast.onchange=marks.onchange=by('skip').onchange=clip.oninput=mag.oninput=render;
  by('compareMode').onchange=by('arrows').onchange=by('hideBehind').onchange=by('arrowScale').oninput=render;
  by('cutView').onclick=()=>view(true);
  by('planeView').onclick=()=>view(false);
  by('blink').onclick=toggle;
  display.onwheel=e=>{
    e.preventDefault();mag.value=+mag.value-5*Math.sign(e.deltaY);render();
  };
  display.onpointerdown=e=>{
    if(cut){display.setPointerCapture(e.pointerId);dragging=true}
  };
  display.onpointermove=e=>{
    if(!dragging){if(cut)compare.hover(e);return}
    if(!display.hasPointerCapture(e.pointerId)) return;
    yaw=Math.max(-.51,Math.min(2.19,yaw+e.movementX*.007));
    pitch=Math.max(-1.03,Math.min(1.67,pitch+e.movementY*.007));
    render();
  };
  display.onlostpointercapture=()=>{dragging=false;render()};
  display.onpointerleave=()=>{if(compare)compare.leave()};
  return {reset,stop};
}
