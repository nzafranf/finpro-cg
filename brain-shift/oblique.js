'use strict';
// Evaluate geometric misses from fixed steps, independently of display tint.
// Reference: intersect each ray with every occupied unit box in its row
// of candidates, using a conservative world-space bounding cube to cull rays.
const assert=require('node:assert/strict');
const {volume,n}=require('./model');
const field=volume(56,50);
const boxes=[];
for(let i=0;i<n**3;i++) if(field[2*i+1])
  boxes.push([i%n,Math.floor(i/n)%n,Math.floor(i/n/n)]);
function interval(o,d,b,size){
  let lo=-Infinity,hi=Infinity;
  for(let k=0;k<3;k++){
    const a=(b[k]-o[k])/d[k],c=(b[k]+size-o[k])/d[k];
    lo=Math.max(lo,Math.min(a,c));
    hi=Math.min(hi,Math.max(a,c));
    if(lo>=hi) return null;
  }
  return [lo,hi];
}
function sampled(o,d,step){
  const [lo,hi]=interval(o,d,[0,0,0],n);
  const count=Math.ceil((hi-lo)/step);
  for(let i=0;i<count;i++){
    const t=hi-(i+.5)*(hi-lo)/count;
    const [x,y,z]=o.map((v,k)=>Math.floor(v+t*d[k]));
    if(field[2*(x+n*(y+n*z))+1]) return true;
  }
  return false;
}
console.log('yaw pitch reference missed1 missed0.5 missed0.25');
for(const [yaw,pitch] of [[18,12],[43,27],[74,-33]]){
  const a=yaw*Math.PI/180,b=pitch*Math.PI/180;
  const d=[Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b)];
  const u=[Math.cos(a),0,-Math.sin(a)];
  const v=[-Math.sin(a)*Math.sin(b),Math.cos(b),-Math.cos(a)*Math.sin(b)];
  let ref=0;
  const misses=[0,0,0];
  for(let y=0;y<n;y++) for(let x=0;x<n;x++){
    const o=u.map((r,k)=>48+(x-47.5)*r+(y-47.5)*v[k]);
    if(!interval(o,d,[32,32,32],48)) continue;
    const hit=boxes.some(box=>interval(o,d,box,1));
    if(hit) ref++;
    [1,.5,.25].forEach((step,k)=>{
      if(sampled(o,d,step)) assert(hit);
      else if(hit) misses[k]++;
    });
  }
  assert(ref>0);
  console.log(yaw,pitch,ref,...misses);
}
