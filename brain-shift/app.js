'use strict';
const el=id=>document.getElementById(id);
const canvas=el('simulationCanvas');
const gl=canvas.getContext('webgl2',{antialias:false});
function fail(message){
  el('status').textContent=message;
  throw Error(message);
}
if(!gl) fail('WebGL2 unavailable. Try a WebGL2-enabled browser.');
const program=gl.createProgram();
function attach(type,source){
  const shader=gl.createShader(type);
  gl.shaderSource(shader,source);
  gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) fail(gl.getShaderInfoLog(shader));
  gl.attachShader(program,shader);
}
attach(gl.VERTEX_SHADER,`#version 300 es
out vec2 uv;
void main(){
  uv=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
  gl_Position=vec4(uv,0.,1.);
}`);
attach(gl.FRAGMENT_SHADER,fragmentSource);
gl.linkProgram(program);
if(!gl.getProgramParameter(program,gl.LINK_STATUS)) fail(gl.getProgramInfoLog(program));
gl.useProgram(program);
gl.bindTexture(gl.TEXTURE_3D,gl.createTexture());
for(const param of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])
  gl.texParameteri(gl.TEXTURE_3D,param,gl.NEAREST);
const loc=name=>gl.getUniformLocation(program,name);
// Linear scalar interpolation is separate from nearest integer labels.
gl.activeTexture(gl.TEXTURE1);
gl.bindTexture(gl.TEXTURE_3D,gl.createTexture());
gl.uniform1i(loc('anatomy'),1);
for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_R])
  gl.texParameteri(gl.TEXTURE_3D,axis,gl.CLAMP_TO_EDGE);
gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
if(typeof caseOne==='undefined') fail('Missing bundled case1.js');
const atlas=new Image();
atlas.onerror=()=>fail('Cannot decode Case 1 texture');
atlas.onload=()=>{
  const sheet=document.createElement('canvas');
  sheet.width=sheet.height=1728;
  const ctx=sheet.getContext('2d');
  ctx.drawImage(atlas,0,0);
  const demo=new Uint8Array(ctx.getImageData(0,0,1728,1728).data.buffer);
  start(demo);
};
atlas.src=caseOne;

function start(demo){
  const controls={};
  const figure=canvas.parentElement;
  const scenarioButtons=[];
  const overlay=el('overlay');
  const kinds=el('context');
  const rad=Math.PI/180;
  const signed=n=>n>0?'+'+n:String(n);
  let mri=null, contextIndex=-1, fieldKey='';
  let mode='volume', comparison='compare', scenario=4;
  let pending=false, moving=false, settleTimer, playing=false, started=0;
  const schedule=()=>{
    el('counts').textContent='';
    if(!pending) requestAnimationFrame(tick);
    pending=true;
  };
  function tick(now){
    pending=false;
    draw(now);
    if(playing) schedule();
  }
  function preview(){
    moving=true;
    clearTimeout(settleTimer);
    settleTimer=setTimeout(()=>{moving=false;schedule()},145);
    schedule();
  }
  function slider(group,id,label,min,max,value){
    const box=document.createElement('div');
    box.innerHTML='<label for="'+id+'">'+label+'<output id="'+id+'Out"></output></label>'+
      '<input type="range" id="'+id+'" min="'+min+'" max="'+max+'" value="'+value+'">';
    el(group).append(box);
    controls[id]=el(id);
    controls[id].oninput=preview;
  }
  slider('probe','py','Probe Y',16,80,54);
  slider('probe','pz','Probe Z',16,80,59);
  slider('section','slice','Slice index Z',0,95,59);
  slider('section','depth','Cutaway depth',0,90,0);
  slider('surface','level','Surface threshold',30,80,56);
  slider('surface','density','Tissue density (%)',0,200,100);
  slider('options','tint','Target tint (%)',0,100,72);
  slider('orientation','yaw','Orbit (°)',-180,180,27);
  slider('orientation','pitch','Elevation (°)',-90,90,-3);
  slider('orientation','roll','Roll (°)',-180,180,-17);
  slider('camera','zoom','Zoom (%)',60,230,91);

  function chooseCase(k){
    scenario=k;
    if(k===2) playing=false;
    if(comparison==='before' && k!==2) comparison='after';
    schedule();
  }
  Phantom.shifts.forEach((s,k)=>{
    const button=document.createElement('button');
    button.textContent=signed(s);
    button.onclick=()=>chooseCase(k);
    scenarioButtons.push(button);
    el('scenarios').append(button);
  });
  const measured=landmarkViewer();
  function reset(){
    const real=kinds.selectedIndex===2;
    el('simulation').hidden=el('legacyNotes').hidden=real;
    el('real').hidden=el('realNotes').hidden=!real;
    measured.stop();
    if(real){
      playing=false;
      measured.reset();
      return;
    }
    playing=false;
    moving=false;
    const phantom=kinds.selectedIndex===0;
    for(const input of Object.values(controls)) input.value=input.defaultValue;
    if(phantom){
      const preset={py:56,pz:50,slice:50,yaw:18,pitch:12,roll:0,zoom:100};
      for(const [name,value] of Object.entries(preset)) controls[name].value=value;
    }
    overlay.value=phantom?'union':'off';
    el('marker').checked=phantom;
    mode='volume';
    comparison=phantom?'after':'compare';
    scenario=phantom?2:4;
    schedule();
  }
  el('reset').onclick=reset;
  kinds.onchange=reset;
  overlay.onchange=()=>{playing=false;schedule()};
  el('marker').onchange=schedule;
  el('load').onchange=async e=>{
    const file=e.target.files[0];
    if(!file) return;
    try{
      mri=Phantom.decodeMRI(JSON.parse(await file.text()));
      kinds.options[3]=new Option('Imported MRI · '+mri.id);
      kinds.selectedIndex=3;
      contextIndex=-1;
      reset();
    }catch(error){
      el('source').textContent='Import rejected. Context unchanged. '+error.message;
    }
  };
  for(const id of ['volume','sliceMode']) el(id).onclick=()=>{mode=id;schedule()};
  for(const id of ['before','compare','after']){
    el(id).onclick=()=>{playing=false;comparison=id;schedule()};
  }
  for(const [axis,yaw,pitch] of [['x',90,0],['y',0,90],['z',0,0]]){
    el(axis).onclick=()=>{
      mode='volume';
      controls.yaw.value=yaw;
      controls.pitch.value=pitch;
      controls.roll.value=0;
      schedule();
    };
  }
  el('play').onclick=()=>togglePlay(performance.now());
  function togglePlay(now){
    if(comparison==='before') comparison='after';
    playing=!playing;
    started=now;
    schedule();
  }

  function upload(index,py,pz,needsLabels){
    if(index!==contextIndex){
      gl.activeTexture(gl.TEXTURE1);
      if(index===1) gl.texImage3D(gl.TEXTURE_3D,0,gl.RGBA8,144,144,144,0,gl.RGBA,gl.UNSIGNED_BYTE,demo);
      else gl.texImage3D(gl.TEXTURE_3D,0,gl.R8,96,96,96,0,gl.RED,gl.UNSIGNED_BYTE,index===3?mri.bytes:Phantom.tissue);
      gl.uniform1i(loc('kind'),index);
      gl.activeTexture(gl.TEXTURE0);
      el('source').textContent=index===1?
        'EASY-RESECT  /  Case 1 T1 via UCL-CANDI  ·  Cropped scan  ·  Index axes only, patient orientation unknown':
        index===3?'Imported · '+mri.id+' · RAS+ · '+mri.spacing.toFixed(3)+' mm/grid step · provenance unverified':'Procedural phantom · 96³ grid';
      contextIndex=index;
    }
    // A complete integer texture must be bound even when target tint is zero.
    const key=py+','+pz;
    if(!fieldKey || (needsLabels && fieldKey!==key)){
      const n=Phantom.n;
      gl.texImage3D(gl.TEXTURE_3D,0,gl.RG8UI,n,n,n,0,gl.RG_INTEGER,gl.UNSIGNED_BYTE,Phantom.volume(py,pz));
      fieldKey=key;
    }
  }

  function setUI(v,slice,phantom,applied,targets){
    const pair=comparison==='compare';
    figure.classList.toggle('paired',pair);
    el('leftLabel').hidden=comparison==='after';
    el('rightLabel').hidden=comparison==='before';
    el('rightLabel').querySelector('span').textContent=signed(playing?Number(applied.toFixed(1)):applied);
    for(const id of ['volume','sliceMode','before','compare','after'])
      el(id).setAttribute('aria-pressed',String(id===mode||id===comparison));
    scenarioButtons.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===scenario)));
    controls.slice.parentElement.hidden=!slice;
    controls.depth.parentElement.hidden=slice;
    controls.level.parentElement.hidden=slice||phantom;
    controls.density.parentElement.hidden=!slice&&!phantom;
    controls.density.labels[0].firstChild.textContent=slice?'Slice brightness (%)':'Tissue density (%)';
    controls.tint.disabled=!targets;
    for(const id of ['yaw','pitch','roll']) controls[id].disabled=slice;
    el('levelOut').value=v.level+'%';
    el('depthOut').value=v.depth===0?'Off':v.depth;
    el('play').disabled=phantom||scenario===2;
    el('play').querySelector('span').textContent=playing?'Stop':'Play shift';
    el('playIcon').setAttribute('d',playing?'M4 4h12v12H4z':'M5 3l12 7-12 7z');
    overlay.querySelector('[value="motion"]').disabled=phantom;
    const motion=overlay.value==='motion';
    el('legend').hidden=!targets&&!motion&&!el('marker').checked;
    el('scale').hidden=!motion;
    el('targetKey').hidden=!targets;
    el('unionKey').hidden=overlay.value!=='union';
    el('probeKey').hidden=!el('marker').checked;
    if(location.hash!=='#test'){
      el('status').textContent=(slice?'Z = '+v.slice+'  ·  X right, Y up':(pair?'Drag to orbit both':'Drag to orbit'))+'  ·  Scroll to zoom';
    }
    el('note').textContent=phantom?
      'Fixed phantom for the target tests. Only the invented target shifts.':
      playing?'Interpolating a synthetic warp. Discrete target masks are hidden during playback.':
      'The shift is simulated in grid units. The scan supplies anatomy only. '+(targets?
      'Target masks are hypothetical and depth independent. The union has no probability meaning.':
      'The shaded surface is intensity filtered. Use Z slice to see unmasked intensities.');
  }

  function draw(now=performance.now(),measure=false){
    if(kinds.selectedIndex===2) return;
    const v={};
    for(const [key,input] of Object.entries(controls)){
      v[key]=input.valueAsNumber;
      el(key+'Out').value=input.value;
    }
    const slice=mode==='sliceMode', index=kinds.selectedIndex, phantom=index===0;
    const targets=!playing && (overlay.value==='single'||overlay.value==='union');
    const peak=Phantom.shifts[scenario];
    const fraction=playing ? .5-.5*Math.cos((now-started)*Math.PI/2100) : 1;
    const applied=peak*fraction;
    setUI(v,slice,phantom,applied,targets);
    upload(index,v.py,v.pz,targets||measure);
    const panes=comparison==='compare'?2:1;
    const resolution=(moving||playing)&&!measure?384:640;
    if(canvas.width!==resolution*panes || canvas.height!==resolution){
      canvas.width=resolution*panes;
      canvas.height=resolution;
    }
    gl.uniform1i(loc('plane'),slice?v.slice:-1);
    gl.uniform1i(loc('marker'),Number(el('marker').checked));
    gl.uniform1f(loc('tint'),targets?v.tint/100:0);
    gl.uniform1i(loc('motion'),Number(overlay.value==='motion'));
    gl.uniform2f(loc('probe'),v.py,v.pz);
    gl.uniform2f(loc('angle'),slice?0:v.yaw*rad,slice?0:v.pitch*rad);
    gl.uniform1f(loc('roll'),slice?0:v.roll*rad);
    gl.uniform1f(loc('zoom'),v.zoom/100);
    gl.uniform1f(loc('density'),v.density/100);
    gl.uniform1f(loc('level'),v.level/100);
    gl.uniform1f(loc('cut'),slice?96:96-v.depth);
    gl.uniform1i(loc('combined'),Number(overlay.value==='union'));
    for(let i=0;i<panes;i++){
      const base=i===0 && comparison!=='after';
      gl.viewport(i*resolution,0,resolution,resolution);
      gl.uniform1f(loc('peak'),base||phantom?0:applied);
      gl.uniform1ui(loc('selection'),1<<(base?2:scenario));
      gl.drawArrays(gl.TRIANGLES,0,3);
    }
  }

  canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId);
  canvas.onpointermove=e=>{
    if(mode!=='volume' || !canvas.hasPointerCapture(e.pointerId)) return;
    controls.yaw.value=((+controls.yaw.value+e.movementX+540)%360)-180;
    controls.pitch.value=+controls.pitch.value+e.movementY;
    preview();
  };
  canvas.onwheel=e=>{
    e.preventDefault();
    controls.zoom.value=+controls.zoom.value-Math.sign(e.deltaY)*5;
    preview();
  };
  // Measure the active case (right in Compare) at a fixed 640² resolution.
  el('measure').onclick=()=>{
    playing=false;
    moving=false;
    draw(performance.now(),true);
    gl.uniform1i(loc('diagnostic'),1);
    gl.drawArrays(gl.TRIANGLES,0,3);
    const pixels=new Uint8Array(640*640*4);
    gl.readPixels(canvas.width-640,0,640,640,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    let selected=0,union=0;
    for(let i=0;i<pixels.length;i+=4){
      if(pixels[i]) selected++;
      if(pixels[i+1]) union++;
    }
    gl.uniform1i(loc('diagnostic'),0);
    draw();
    el('counts').textContent=(mode==='sliceMode'?'Slice':'Projection')+
      ' · 640² px · '+(comparison==='before'?'baseline':'selected')+' '+selected+' · union '+union+' · added '+(union-selected);
  };

  if(location.hash==='#test') kinds.selectedIndex=0;
  reset();
  if(location.hash==='#test'){
    runBrowserChecks({gl,loc,canvas,el,controls,overlay,kinds,draw,reset,chooseCase,togglePlay,demo,fail});
  }
}
