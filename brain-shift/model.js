'use strict';
const Phantom = (() => {
  const n = 96;
  const shifts = [-12, -6, 0, 6, 12];
  // Fixed context. Each row of the movable inclusion translates along X.
  const tissue = new Uint8Array(n ** 3);
  const target = new Uint8Array(n ** 3);
  for (let z=0, i=0; z<n; z++) for (let y=0; y<n; y++) for (let x=0; x<n; x++,i++) {
    const a=x-47.5, b=y-47.5, c=z-47.5;
    const r=Math.hypot(a/42,b/36,c/39);
    const fold=Math.sin(.44*a+.9*Math.sin(.43*c))*Math.cos(.46*b+.9*Math.sin(.35*a));
    const cavity=Math.hypot((Math.abs(a)-6)/4,b/6,c/15);
    if (r < .97+.035*fold && cavity>1 && !(Math.abs(a)<1.5 && b>8))
      tissue[i]=r>.84+.05*fold ? 165+65*fold : 48+18*fold;
    if (((a-7)/8)**2+((b-8)/10)**2+((c-2)/7)**2 <= 1) target[i]=1;
  }
  function volume(py,pz) {
    const data=new Uint8Array(2*n**3);
    for(let z=0;z<n;z++) for(let y=0;y<n;y++){
      const row=n*(y+n*z);
      const weight=Math.exp(-((y-py)**2+(z-pz)**2)/648);
      const offsets=shifts.map(s=>Math.sign(s)*Math.round(Math.abs(s)*weight));
      for(let x=0;x<n;x++){
        const i=2*(row+x);
        data[i]=tissue[row+x];
        for(let k=0;k<offsets.length;k++){
          const source=x-offsets[k];
          if(source>=0 && source<n && target[row+source]) data[i+1] |= 1<<k;
        }
      }
    }
    return data;
  }
  function decodeMRI(asset){
    if(asset.axes!=='RAS+' || asset.size!==n || !/^Case[0-9]+-(T1|FLAIR)$/.test(asset.id)
       || !Number.isFinite(asset.spacing) || asset.spacing<=0 || asset.bytes?.length!==4*n**3/3)
      throw Error('Expected a 96³ RAS+ asset from prepare.py');
    const bytes=Uint8Array.from(atob(asset.bytes),c=>c.charCodeAt(0));
    if(bytes.length!==n**3 || !bytes.some(Boolean)) throw Error('Invalid payload');
    return {id:asset.id,spacing:asset.spacing,bytes};
  }
  return {n,shifts,tissue,target,volume,decodeMRI};
})();
if(typeof module!=='undefined') module.exports=Phantom;
