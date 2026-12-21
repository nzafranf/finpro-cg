'use strict';
const assert=require('node:assert/strict');
const {volume,n,shifts,tissue}=require('./model');
assert.equal(n,96);
assert.deepEqual(shifts,[-12,-6,0,6,12]);

// Independent source traversal. Reconstruct the ellipsoid directly, then
// push every occupied point through every scenario into a separate set.
function reference(py,pz){
  const cases=[];
  for(let k=-2;k<=2;k++){
    const points=new Set();
    for(let x=0;x<96;x++) for(let y=0;y<96;y++) for(let z=0;z<96;z++){
      const dx=2*x-109,dy=2*y-111,dz=2*z-99;
      if(dx*dx*100*49+dy*dy*64*49+dz*dz*6400>4*64*100*49) continue;
      const radius=Math.hypot(y-py,z-pz)/18;
      const shift=Math.trunc(6*Math.abs(k)/Math.exp(radius*radius/2)+.5);
      const dest=x+Math.sign(k)*shift;
      assert(dest>=0 && dest<96);
      points.add(dest+96*y+9216*z);
    }
    cases.push(points);
  }
  return cases;
}
function pixel(i,axis){
  const x=i%n,y=Math.floor(i/n)%n,z=Math.floor(i/(n*n));
  return axis==='Z'?x+n*y:axis==='Y'?x+n*z:y+n*z;
}
console.log('probe axis reference missedSingle missedUnion tissue overlapSingle overlapUnion');
for(const [py,pz] of [[56,50],[40,64],[16,80]]){
  const data=volume(py,pz);
  assert.deepEqual(data,volume(py,pz));
  const cases=reference(py,pz);
  const expected=new Uint8Array(n**3);
  cases.forEach((points,k)=>{
    assert(points.size>0);
    assert.equal(points.size,cases[2].size);
    for(const i of points) expected[i]+=2**k;
  });
  for(let i=0;i<expected.length;i++){
    assert.equal(data[2*i+1],expected[i]);
    assert.equal(data[2*i],tissue[i]);
  }
  for(const axis of ['Z','Y','X']){
    const ref=new Set(),base=new Set(),union=new Set(),context=new Set();
    for(const points of cases) for(const i of points) ref.add(pixel(i,axis));
    for(let i=0;i<n**3;i++){
      const p=pixel(i,axis);
      if(data[2*i]) context.add(p);
      if(data[2*i+1]&4) base.add(p);
      if(data[2*i+1]) union.add(p);
    }
    assert.deepEqual(union,ref);
    assert(base.isSubsetOf(union));
    const missing=ref.difference(base).size;
    if(py===56 && axis==='Z') assert(missing>0);
    console.log([py,pz].join(','),axis,ref.size,missing,ref.difference(union).size,
      context.size,context.intersection(base).size,context.intersection(union).size);
  }
}
console.log('PASS: 3 probes, 5 cases each, 9 projections');
const {decodeMRI}=require('./model');
const fixture={size:n,id:'Case0-T1',axes:'RAS+',spacing:2,bytes:Buffer.from(tissue).toString('base64')};
assert.deepEqual(decodeMRI(fixture).bytes,tissue);
for(const invalid of [{size:95},{axes:'LPS'},{spacing:-1},{bytes:''},{id:'unknown'}])
  assert.throws(()=>decodeMRI({...fixture,...invalid}));
console.log('PASS: synthetic payload round trip and 5 invalid assets');

// Two controls with one id once left the phantom's Compare button dead.
{
  const page=require('node:fs').readFileSync(require('node:path').join(__dirname,'index.html'),'utf8');
  const ids=[...page.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
  const twice=ids.filter((id,i)=>ids.indexOf(id)!==i);
  if(!ids.length||twice.length)throw Error('Repeated id in index.html: '+twice);
}
