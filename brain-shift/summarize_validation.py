"""Validate coverage, aggregate matched conditions and report logical storage."""
import sys,json,csv,itertools
from statistics import median
from pathlib import Path
root=Path(sys.argv[1])
def save(name,rows):
    with (root/name).open('w') as f:
        writer=csv.DictWriter(f,fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)

def mismatch(r):
    return any(r[k]['count'] for k in ['color','hit','depth'])
methods=['full','static','global','current','swept']
details=[]
rows=[]
builds=[]
for case,size in itertools.product([1,2,3],[2,4,8]):
    d=json.loads((root/f'bounds-{case}-{size}.json').read_text())
    assert (d['subject'],d['brick'],d['mapBytes'])==(case,size,(192//size)**3)
    assert len(d['rows'])==400 and d['size']==320 and len(d['builds'])==12
    assert set((r['stage'],r['gain'],r['round'],r['t'],r['method']) for r in d['rows'])==set(itertools.product(['before','after'],[1,4],range(4),[0,.25,.5,.75,1],methods))
    for r in d['rows']:
        assert r['clip']==(85 if r['round']%2 else 0)
        if mismatch(r):
            assert r['method']=='static' and r['t']>0
            assert all(r[k]['first'] is None or r[k]['first'][0]>=320 for k in ['color','hit','depth'])
        rows.append(dict(r,case=case,brick=size))
    builds.extend(dict(b,case=case,brick=size) for b in d['builds'])

for case,size,gain,method in itertools.product([1,2,3],[2,4,8],[1,4],methods):
    a=[r for r in rows if (r['case'],r['brick'],r['gain'],r['method'])==(case,size,gain,method)]
    x=[r for r in a if r['t']>0]
    assert len(a)==40 and len(x)==32
    details.append(dict(case=case,brick=size,gain=gain,method=method,views=len(a),
        mismatches=sum(map(mismatch,a)),color_pixels=sum(r['color']['count'] for r in a),
        hit_pixels=sum(r['hit']['count'] for r in a),depth_pixels=sum(r['depth']['count'] for r in a),
        median_draw_ms=round(median(r['renderMs'] for r in x),3),
        median_step_ms=round(median(r['renderMs']+r['buildMs']+r['uploadMs'] for r in x),3)))
save('results.csv',details)
save('builds.csv',builds)
blocks=list(csv.DictReader((root/'neighborhood.csv').open()))
assert len(blocks)==36
for row in blocks:
    for b in builds:
        if all(str(b[k])==row[k] for k in ['case','stage','brick','gain']):
            row[b['method']]=b['occupied']
    assert int(row['rest'])<=row['swept']<=row['global']<=int(row['neighborhood'])
save('bounds-comparison.csv',blocks)
for size in [2,4,8]:
    a=[r for r in rows if r['brick']==size and r['gain']==1]
    b=[r for r in builds if r['brick']==size and r['gain']==1]
    print('Brick',size,'per-map KiB',(192//size)**3/1024)
    for m in methods:
        x=[r for r in a if r['method']==m and r['t']>0]
        h=[r for r in b if r['method']==m]
        print(m, 'mismatch',sum(map(mismatch,x)),'stress',sum(mismatch(r) for r in rows if r['brick']==size and r['gain']==4 and r['method']==m),
            'median draw, update, upload, initial, occupied',
            *[round(median(r[k] for r in x),3) for k in ('renderMs','buildMs','uploadMs')],
            *([round(median(r[k] for r in h),3) for k in ('buildMs','occupied')] if h else []))
    if size==4:
        n=[r for r in blocks if r['brick']=='4' and r['gain']=='1']
        print('4mm native occupied totals',[(k,sum(int(r[k]) for r in n)) for k in ['neighborhood','global','swept','current']])
        print('Native 4mm static details',[r for r in details if r['brick']==4 and r['method']=='static' and r['gain']==1])
