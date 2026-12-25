"""Measure max RSS in fresh macOS Node processes. No browser or timing harness."""
import base64,csv,io,json,os,platform,re,subprocess,sys,tempfile
from pathlib import Path
from PIL import Image

if platform.system()!='Darwin':
    raise SystemExit('RSS collection uses macOS /usr/bin/time -l')
out=Path(sys.argv[1])
case=json.loads(Path('resect-case1.js').read_text().split('const RESECT = ')[1].strip().rstrip(';'))
source=Path('occupancy.js').read_text()
script="""
const fs=require('node:fs');
const cfg=JSON.parse(fs.readFileSync('case.json','utf8'));
const mri=fs.readFileSync('mri'), fields=['before','after'].map(k=>fs.readFileSync(k));
const maps=[];
if(process.argv[2]!=='inputs'){
  const sums=occupancySums(mri,192);
  maps.push(buildOccupancy(sums,192,null));
  for(const [i,s] of ['before','after'].entries()){
    const d=cfg[s];
    maps.push(buildOccupancy(sums,192,{field:fields[i],grid:144,extent:144*d.spacing,
      center:d.center,mriCenter:cfg.center,unit:d.unit}));
  }
}
console.log(JSON.stringify(maps.map(m=>m.byteLength)));
"""
rows=[]
with tempfile.TemporaryDirectory() as d:
    root=Path(d)
    for k in ('mri','before','after'):
        uri=case.pop(k) if k=='mri' else case[k].pop('field')
        if k!='mri':case[k].pop('ultrasound')
        im=Image.open(io.BytesIO(base64.b64decode(uri.split(',')[1]))).convert('RGBA')
        (root/k).write_bytes(im.tobytes())
    (root/'case.json').write_text(json.dumps(case))
    for trial,order in enumerate([(0,2,4,8),(4,8,0,2),(8,0,2,4)],1):
        for size in order:
            (root/'measure.cjs').write_text(source.replace('const occupancyBrick=4;',f'const occupancyBrick={size or 4};')+'\n'+script)
            p=subprocess.run(['/usr/bin/time','-l','node','measure.cjs','build' if size else 'inputs'],
                cwd=root,capture_output=True,text=True,check=True)
            rss=int(re.search(r'(\d+)\s+maximum resident set size',p.stderr)[1])
            sizes=json.loads(p.stdout)
            assert sizes==([(192//size)**3]*3 if size else [])
            row=dict(trial=trial,brick=size,bytes_three_maps=sum(sizes),peak_process_bytes=rss)
            print(row,flush=True)
            rows.append(row)
with (out/'memory.csv').open('w') as f:
    w=csv.DictWriter(f,fieldnames=rows[0].keys());w.writeheader();w.writerows(rows)
