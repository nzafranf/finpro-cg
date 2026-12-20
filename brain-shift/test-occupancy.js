'use strict';
// Check the skipping map without a GPU, using a separate sampler and brute force.
const assert=require('node:assert/strict');
const {occupancyBrick,occupancySums,buildOccupancy,distances}=require('./occupancy');
let seed=7;
const random=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32;

function linear(bytes,n,channel,q){ // q in texels, clamped like the GPU sampler
  const i=q.map(v=>Math.floor(v-.5)),f=q.map((v,c)=>v-.5-i[c]);
  let sum=0;
  for(let k=0;k<8;k++){
    const d=[k&1,k>>1&1,k>>2],at=d.map((v,c)=>Math.max(0,Math.min(n-1,i[c]+v)));
    sum+=bytes[4*(at[0]+n*(at[1]+n*at[2]))+channel]*d.reduce((w,v,c)=>w*(v?f[c]:1-f[c]),1);
  }
  return sum;
}

// Distances against an exhaustive search.
const m=9,occupied=Uint8Array.from({length:m**3},()=>random()<.01?1:0);
occupied[100]=1;
const found=distances(occupied,m);
for(let i=0;i<m**3;i++){
  let best=255;
  for(let j=0;j<m**3;j++)if(occupied[j])
    best=Math.min(best,Math.max(Math.abs(i%m-j%m),Math.abs((i/m|0)%m-(j/m|0)%m),Math.abs((i/m/m|0)-(j/m/m|0))));
  assert.equal(found[i],best);
}
assert(distances(new Uint8Array(27),3).every(v=>v===255));

// A few small blobs in a 48 mm cube, with a smooth field reaching several bricks.
const n=48,grid=20,bricks=n/occupancyBrick,unit=.1,extent=40;
const mri=new Uint8Array(4*n**3),field=new Uint8Array(4*grid**3).fill(128);
for(let b=0;b<5;b++){
  const c=[0,1,2].map(()=>6+36*random()),r=1.5+2*random();
  for(let z=0;z<n;z++)for(let y=0;y<n;y++)for(let x=0;x<n;x++)
    if(Math.hypot(x+.5-c[0],y+.5-c[1],z+.5-c[2])<r)mri[4*(x+n*(y+n*z))+1]=200;
}
for(let z=0;z<grid;z++)for(let y=0;y<grid;y++)for(let x=0;x<grid;x++){
  const i=4*(x+grid*(y+grid*z));
  field[i]=128+Math.round(110*Math.sin(x/4));
  field[i+1]=128+Math.round(90*Math.cos(z/3));
  field[i+2]=128-Math.round(70*Math.sin(y/5));
}
const center=[1.5,-2.25,.75],mriCenter=[0,-1,2];
const sums=occupancySums(mri,n);
const rest=buildOccupancy(sums,n,null);
const swept=buildOccupancy(sums,n,{field,grid,unit,extent,center,mriCenter});
let hits=0,needed=0;
for(let k=0;k<600000;k++){
  const p=[0,1,2].map(()=>random()*n);            // texels from the cube corner
  const brick=p.map(v=>Math.floor(v/occupancyBrick));
  const at=brick[0]+bricks*(brick[1]+bricks*brick[2]);
  if(linear(mri,n,1,p)>=.49*255)assert.equal(rest[at],0);
  const amount=k%3?random():1;
  const f=p.map((v,c)=>(.5+(v-n/2+mriCenter[c]-center[c])/extent)*grid);
  const q=p.map((v,c)=>v+amount*unit*(linear(field,grid,c,f)-128));
  if(q.some(v=>v<0||v>n)||linear(mri,n,1,q)<.49*255)continue;
  hits++;
  assert.equal(swept[at],0);
  if(rest[at])needed++;
}
assert(hits>1000 && needed>100);
const empty=map=>(100*map.filter(v=>v>0).length/map.length).toFixed(1)+'%';
console.log(`PASS · ${hits} warped surface samples, none in a brick marked empty`);
console.log(`${needed} of them would be lost with the undeformed map · empty bricks: ${empty(rest)} undeformed, ${empty(swept)} swept`);
