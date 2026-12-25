'use strict';
// Task D. The cutaway can draw a third pane that compares the two others, and arrows that
// show how far the tissue under the warped pane moved. The two original panes are rendered
// exactly as before, but into a texture that also keeps the depth of each pixel's surface.
// See compare-shader.js for what the second pass computes.
function comparison({gl,display,by,mainProgram}){
  const MOVED_MM=1;           // "moved" means at least this far in 3D
  const SEEN_LEVELS=8;        // "changed" means a brightness step of this many of 255 levels
  let movedMM=MOVED_MM,seenLevels=SEEN_LEVELS;
  let program,fbo,colors,depths,width=0,height=0,frame=null,probe=null,uniforms={};
  let probeBox,scratch,statsTimer=0,hoverQueued=false;
  const mode=()=>by('compareMode').value;
  // The third pane exists only while a comparison is chosen.
  const panes=()=>mode()==='off'?2:3;
  const active=()=>mode()!=='off'||by('arrows').checked;

  function texture(w,h){
    const t=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,t);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    return t;
  }
  function target(textures,w,h){
    const f=gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER,f);
    textures.forEach((t,i)=>gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+i,gl.TEXTURE_2D,t,0));
    gl.drawBuffers(textures.map((_,i)=>gl.COLOR_ATTACHMENT0+i));
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Comparison target incomplete');
    return {fbo:f,textures,w,h};
  }
  function compile(){
    program=gl.createProgram();
    for(const [type,source] of [[gl.VERTEX_SHADER,compareVertex],[gl.FRAGMENT_SHADER,compareFragment]]){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.uniform1i(gl.getUniformLocation(program,'colors'),7);
    gl.uniform1i(gl.getUniformLocation(program,'depths'),8);
    gl.uniform1i(gl.getUniformLocation(program,'field'),1);
    probeBox=target([texture(1,1)],1,1);
    restore();
  }
  const U=name=>uniforms[name]??=gl.getUniformLocation(program,name);
  const f1=(name,v)=>gl.uniform1f(U(name),v);
  const i1=(name,v)=>gl.uniform1i(U(name),+v);
  const v3=(name,v)=>gl.uniform3fv(U(name),v);

  // Called by the viewer before it draws its two panes, which then land in the texture.
  function begin(res){
    if(!program)compile();
    if(width<2*res||height<res){
      for(const t of [colors,depths])gl.deleteTexture(t);
      if(fbo)gl.deleteFramebuffer(fbo.fbo);
      width=Math.max(width,2*res);height=Math.max(height,res);
      colors=texture(width,height);depths=texture(width,height);
      fbo=target([colors,depths],width,height);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER,fbo.fbo);
  }
  function setFrame(){
    gl.useProgram(program);
    gl.activeTexture(gl.TEXTURE7);gl.bindTexture(gl.TEXTURE_2D,colors);
    gl.activeTexture(gl.TEXTURE8);gl.bindTexture(gl.TEXTURE_2D,depths);
    const f=frame;
    i1('res',f.res);i1('shown',mode()==='diff'?1:2);
    for(const k of ['src','dst','right','up','eye'])v3(k,f[k]);
    v3('mriCenter',f.mriCenter);v3('dataCenter',f.center);
    f1('extent',f.extent);f1('scale',f.scale);f1('amount',f.amount);f1('widthMM',f.widthMM);
    f1('arrowScale',+by('arrowScale').value);f1('moveMM',movedMM);f1('seenAt',seenLevels/255);
    i1('arrows',by('arrows').checked);i1('behind',by('hideBehind').checked);
    gl.uniform3i(U('probe'),probe?probe.x:0,probe?probe.y:0,probe?1:0);
  }
  function restore(){
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.useProgram(mainProgram());
  }
  // Draws the panes on the canvas from the texture. Cheap, so the pointer can use it too.
  function compose(){
    if(!frame||!program)return;
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    setFrame();
    i1('mode',0);
    for(let p=0;p<panes();p++){
      gl.viewport(p*frame.res,0,frame.res,frame.res);
      i1('pane',p);
      gl.drawArrays(gl.TRIANGLES,0,3);
    }
    restore();
  }
  // Called after the viewer has drawn into the texture.
  function end(f,idle){
    frame=f;
    compose();
    labels();
    clearTimeout(statsTimer);
    if(idle&&mode()==='hidden')statsTimer=setTimeout(showStats,150);
    else if(mode()==='hidden')by('compareStats').textContent='';
    if(probe&&idle)showProbe();
  }

  // Runs the measuring mode over a region and returns its bytes.
  function measure(m,box,w,h){
    gl.bindFramebuffer(gl.FRAMEBUFFER,box.fbo);
    setFrame();
    i1('mode',m);
    gl.viewport(0,0,w,h);
    gl.drawArrays(gl.TRIANGLES,0,3);
    const data=new Uint8Array(w*h*4);
    gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data);
    restore();
    return data;
  }
  // Counts of surface pixels in each class, over the warped pane.
  function counts(){
    const res=frame.res;
    if(!scratch||scratch.w<res){
      if(scratch){gl.deleteFramebuffer(scratch.fbo);gl.deleteTexture(scratch.textures[0])}
      scratch=target([texture(res,res)],res,res);
    }
    const d=measure(2,scratch,res,res),n=[0,0,0,0,0];
    for(let i=0;i<d.length;i+=4)n[d[i]]++;
    return {still:n[1],seen:n[2],hidden:n[3],spurious:n[4],surface:n[1]+n[2]+n[3]+n[4],data:d};
  }
  function showStats(){
    if(!frame||by('real').hidden||mode()!=='hidden')return;
    const c=counts(),pct=x=>Math.round(100*x)+'%';
    const moved=c.seen+c.hidden;
    by('compareStats').textContent=c.surface?
      pct(moved/c.surface)+' of the surface moved '+movedMM+' mm or more. Only '+pct(c.seen/Math.max(moved,1))+
      ' of that shows as a change between the two images; '+pct(c.hidden/Math.max(moved,1))+' is hidden. '+
      pct(c.spurious/c.surface)+' of the surface changes in the image without moving.':'No surface in view.';
  }
  // The pointer reads the same pixel in every pane.
  function reading(){
    const d=measure(1,probeBox,1,1);
    return {cls:d[0],change:d[1],shift:d[2]/20,inPlane:d[3]/20};
  }
  function showProbe(){
    const el=by('probeInfo'),r=reading();
    if(!r.cls){el.textContent='No brain surface under the pointer.';return}
    const along=Math.sqrt(Math.max(0,r.shift*r.shift-r.inPlane*r.inPlane));
    let verdict='';
    if(r.shift>=movedMM&&r.change<seenLevels)verdict=' The two images look almost the same here.';
    else if(r.shift<movedMM&&r.change>=seenLevels)verdict=' The image still changed, from shading or an edge.';
    el.textContent='Pointer: tissue moved '+r.shift.toFixed(1)+' mm ('+r.inPlane.toFixed(1)+' across the view, '+
      along.toFixed(1)+' along it). The images differ by '+r.change+' of 255 levels.'+verdict;
  }
  function labels(){
    const m=frame?mode():'off';
    by('thirdTitle').textContent=m==='diff'?'Image difference':m==='hidden'?'Hidden motion':'Ultrasound · observed';
    by('diffKey').hidden=m!=='diff';
    by('hiddenKey').hidden=m!=='hidden';
    by('arrowKey').hidden=!frame||!by('arrows').checked;
    by('compareStats').hidden=m!=='hidden';
    by('probeInfo').hidden=!frame||!active();
    if(!probe)by('probeInfo').textContent='Move the pointer over the brain to read one point in every pane.';
  }
  function hover(e){
    if(!frame||!active())return;
    const box=display.getBoundingClientRect();
    const x=(e.clientX-box.left)/box.width*display.width,y=(1-(e.clientY-box.top)/box.height)*display.height;
    const pane=Math.floor(x/frame.res);
    const next={x:Math.floor(x-pane*frame.res),y:Math.floor(y)};
    probe=next.x<0||next.y<0||next.y>=frame.res||pane>=panes()?null:next;
    if(hoverQueued)return;
    hoverQueued=true;
    requestAnimationFrame(()=>{
      hoverQueued=false;
      compose();
      if(probe)showProbe();else labels();
    });
  }
  function leave(){probe=null;if(frame&&active()){compose();labels()}}
  // The plane view and the cutaway without a comparison draw straight to the canvas.
  function drop(){frame=null;probe=null;clearTimeout(statsTimer);labels()}
  return {panes,active,begin,end,hover,leave,drop,
    // For check-compare.mjs: the same passes the page runs, with their raw bytes.
    debug:{counts,frame:()=>frame,place(x,y){probe=x===null?null:{x,y};compose()},thresholds(mm,levels){movedMM=mm;seenLevels=levels},reading:(x,y)=>{const keep=probe;probe={x,y};setFrame();const r=reading();probe=keep;return r},
      read(which){
        gl.bindFramebuffer(gl.FRAMEBUFFER,fbo.fbo);
        gl.readBuffer(gl.COLOR_ATTACHMENT0+which);
        const d=new Uint8Array(frame.res*2*frame.res*4);
        gl.readPixels(0,0,frame.res*2,frame.res,gl.RGBA,gl.UNSIGNED_BYTE,d);
        gl.bindFramebuffer(gl.FRAMEBUFFER,null);
        return d;
      }}};
}
