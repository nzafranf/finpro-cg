"""Render the most affected native 4 mm view from Case 3 in an isolated run."""
import os,sys,tempfile,subprocess
from pathlib import Path
root=Path(sys.argv[1]).resolve()
src=Path('check-bounds.mjs').read_text()
def replace(old,new):
    global src
    if src.count(old)!=1:raise ValueError(old)
    src=src.replace(old,new)

replace('for(const gain of [1,4])','const captures={};for(const gain of [1])')
replace("for(const stage of ['before','after'])","for(const stage of ['before'])")
replace('for(let round=0;round<rounds;round++)','for(let round=1;round<2;round++)')
replace('for(let frame=0;frame<frames;frame++)','for(let frame=frames-1;frame<frames;frame++)')
replace('reference.push({rgb,hit,depth})','reference[frame]={rgb,hit,depth}')
replace('const ref=reference[frame];','const ref=reference[frame];captures[method]=rgb;')
replace('return {renderer,size,rounds,frames,prefixMs,restMs,builds,rows};',"""
  const canvas=document.createElement('canvas');
  canvas.width=1352;canvas.height=534;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#0c1926';ctx.fillRect(0,0,1352,534);
  function label(txt,x,y,color='#f3f6fa',font='18px Arial'){
    ctx.fillStyle=color;ctx.font=font;ctx.fillText(txt,x,y);
  }
  label('Where the static map skips a surface',24,42,'#fff','bold 29px Arial');
  label('RESECT Case 3   /   Before resection   /   Full estimated warp (1×)   /   4 mm bricks   /   85 mm cut',24,74,'#b3cee3');
  const deltaRow=rows.find(r=>r.method==='static'),swept=rows.find(r=>r.method==='swept');
  if(swept.color.count||swept.hit.count||swept.depth.count||!deltaRow.color.count)throw Error('Example mismatch');
  for(const [k,key] of ['full','static','diff','swept'].entries()){
    const left=24+k*328;
    label(['Full march','Static map','Changed pixels','Swept map'][k],left,115,'#ffffff','bold 19px Arial');
    const out=ctx.createImageData(size,size);
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const i=4*((size-1-y)*size*2+x+size),j=4*(x+y*size);
      const changed=[0,1,2,3].some(c=>captures.full[i+c]!==captures.static[i+c]);
      const rgb=key==='diff'?(changed?[255,169,60]:[0,0,0]):captures[key].subarray(i,i+3);
      out.data.set(rgb,j);out.data[j+3]=255;
    }
    ctx.putImageData(out,left,130);
    label(['Reference',deltaRow.color.count+' different pixels','Static vs. reference',swept.color.count+' different pixels'][k],left,478,k===3?'#66e4bf':k===1?'#ffb95a':'#bfd3e3');
  }
  label('Source: Xiao et al., RESECT (2017), CC BY 4.0, doi:10.11582/2017.00004 via MedOtter. Resampled T1, estimated warp. Selected worst 4 mm native view by color count.',24,516,'#aec3d7','15px Arial');
  return {image:canvas.toDataURL(),rows};
""")
src=src[:src.index('  if(result.rows.length')]+"""
  console.log(result.rows);
  writeFileSync(join(process.env.STUDY_DIR,'comparison.png'),Buffer.from(result.image.split(',')[1],'base64'));
"""+src[src.index('}finally{'):]
with tempfile.NamedTemporaryFile(dir='.',suffix='.mjs',mode='w') as f:
    f.write(src);f.flush()
    subprocess.run(['node',f.name],env=dict(os.environ,STUDY_DIR=str(root),SUBJECT='3',BRICK='4'),check=True)
