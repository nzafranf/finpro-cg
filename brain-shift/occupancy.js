'use strict';
// Conservative empty-space skipping for the 3D cutaway.
//
// The MRI cube is divided into bricks of 4 mm. Each brick stores its Chebyshev
// distance, in bricks, to the nearest brick that may contain the surface: 0 means
// "sample here", d > 0 means every brick closer than d is empty. A ray can then
// leave that whole empty box in one step. Distance maps for volume skipping follow
// Deakin and Knackstedt, "Accelerated Volume Rendering with Chebyshev Distance Maps",
// SIGGRAPH Asia 2019 Technical Briefs. The swept bound below is our extension for
// the landmark warp.
//
// Deformation: the warped pane samples the MRI at p + amount*offset(p), so a brick
// that is empty in the original MRI can show displaced anatomy. For every brick we
// bound offset(p) from the field texels its samples can read, and test the box
// reached for ANY amount in [0,1]. One map per stage therefore stays valid during
// playback, at the cost of being slightly too cautious at small amounts.
const occupancyBrick=4;
// Bytes at or above this may pass the shader's surface test, .49*255 = 124.95.
// Interpolation cannot exceed its inputs. Two levels allow for GPU rounding.
const occupancyLevel=123;
// Padding in mm (one MRI texel is 1 mm) for rounding in ray positions.
const occupancyPad=.05;

// Prefix sums answer "is any texel in this box occupied?" in constant time.
function occupancySums(mri,n,channel=1){
  const m=n+1, sums=new Uint32Array(m**3);
  for(let z=0;z<n;z++)for(let y=0;y<n;y++){
    let row=0;
    for(let x=0;x<n;x++){
      row+=mri[4*(x+n*(y+n*z))+channel]>=occupancyLevel?1:0;
      const i=x+1+m*(y+1+m*(z+1));
      sums[i]=row+sums[i-m]+sums[i-m*m]-sums[i-m-m*m];
    }
  }
  return sums;
}

// Smallest or largest signed offset per brick for one component of the field.
// Reduce one axis at a time, so the cost is proportional to the field size.
function brickBound(field,grid,component,ranges,pick){
  const bricks=ranges[0].length;
  let size=[grid,grid,grid], data=new Int16Array(grid**3);
  for(let i=0;i<data.length;i++)data[i]=field[4*i+component]-128;
  for(let axis=0;axis<3;axis++){
    const next=size.slice();next[axis]=bricks;
    const out=new Int16Array(next[0]*next[1]*next[2]);
    const stride=axis===0?1:axis===1?size[0]:size[0]*size[1];
    for(let z=0;z<next[2];z++)for(let y=0;y<next[1];y++)for(let x=0;x<next[0];x++){
      const at=[x,y,z],[first,last]=ranges[axis][at[axis]];
      at[axis]=0;
      const base=at[0]+size[0]*(at[1]+size[1]*at[2]);
      let value=data[base+stride*first];
      for(let k=first+1;k<=last;k++)value=pick(value,data[base+stride*k]);
      out[x+next[0]*(y+next[1]*z)]=value;
    }
    size=next;data=out;
  }
  return data;
}

// warp: null for the fixed pane, otherwise
//   {field: RGBA8 bytes, grid, unit: mm per level, extent: mm, center, mriCenter}
function buildOccupancy(sums,n,warp){
  const size=occupancyBrick, bricks=n/size, m=n+1;
  if(!Number.isInteger(bricks))throw Error('Brick size must divide the volume');
  const map=new Uint8Array(bricks**3);
  let low,high;
  if(warp){
    const {field,grid,extent,center,mriCenter}=warp;
    // Field texels that linear filtering can read anywhere inside brick b.
    const ranges=[0,1,2].map(axis=>Array.from({length:bricks},(_,b)=>{
      const texel=mm=>(.5+(mm-n/2+mriCenter[axis]-center[axis])/extent)*grid-.5;
      const clamp=i=>Math.max(0,Math.min(grid-1,i));
      return [clamp(Math.floor(texel(b*size-occupancyPad))),
              clamp(Math.floor(texel((b+1)*size+occupancyPad))+1)];
    }));
    low=[0,1,2].map(c=>brickBound(field,grid,c,ranges,Math.min));
    high=[0,1,2].map(c=>brickBound(field,grid,c,ranges,Math.max));
  }
  const a=[0,0,0],b=[0,0,0];
  for(let z=0,i=0;z<bricks;z++)for(let y=0;y<bricks;y++)for(let x=0;x<bricks;x++,i++){
    let outside=false;
    [x,y,z].forEach((at,c)=>{
      // Including zero covers every amount from the original to the full warp.
      const from=at*size-occupancyPad+(warp?Math.min(0,low[c][i])*warp.unit:0);
      const to=(at+1)*size+occupancyPad+(warp?Math.max(0,high[c][i])*warp.unit:0);
      // Linear filtering reads the texel on either side of each position.
      a[c]=Math.max(0,Math.floor(from-.5));
      b[c]=Math.min(n,Math.floor(to-.5)+2);
      if(a[c]>=b[c])outside=true;
    });
    if(outside)continue;
    const s=(X,Y,Z)=>sums[X+m*(Y+m*Z)];
    const count=s(b[0],b[1],b[2])-s(a[0],b[1],b[2])-s(b[0],a[1],b[2])-s(b[0],b[1],a[2])
      +s(a[0],a[1],b[2])+s(a[0],b[1],a[2])+s(b[0],a[1],a[2])-s(a[0],a[1],a[2]);
    map[i]=count>0?1:0;
  }
  return distances(map,bricks);
}

// Two sweeps over the 26 neighbours give exact Chebyshev distances.
function distances(occupied,bricks){
  const out=Uint8Array.from(occupied,v=>v?0:255);
  for(const step of [1,-1]){
    const order=Array.from({length:bricks},(_,i)=>step>0?i:bricks-1-i);
    for(const z of order)for(const y of order)for(const x of order){
      const i=x+bricks*(y+bricks*z);
      let best=out[i];
      for(let dz=-1;dz<=0;dz++)for(let dy=-1;dy<=(dz?1:0);dy++)for(let dx=-1;dx<=(dz||dy?1:-1);dx++){
        const X=x+step*dx,Y=y+step*dy,Z=z+step*dz;
        if(X<0||Y<0||Z<0||X>=bricks||Y>=bricks||Z>=bricks)continue;
        best=Math.min(best,out[X+bricks*(Y+bricks*Z)]+1);
      }
      out[i]=best;
    }
  }
  return out;
}
if(typeof module!=='undefined')module.exports={occupancyBrick,occupancyLevel,occupancySums,buildOccupancy,distances};
