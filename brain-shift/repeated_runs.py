"""Paired measurements for 4 mm maps. Run from brain-shift after reproduce-validation.sh."""
from pathlib import Path
from statistics import median, mean
import sys,json,math
root=Path(sys.argv[1]) if len(sys.argv)>1 else Path('validation/results')
methods=['global','swept','current','static','full']
records={}
def failure(r):
    return any(r[k]['count'] for k in ['color','depth','hit'])
def key(r):
    return r['stage'],r['gain'],r['round'],r['clip'],r['t'],r['method']
for run in [1,2,3]:
    rows=[]
    for case in [1,2,3]:
        file=(root if run==1 else root/f'run{run}')/f'bounds-{case}-4.json'
        d=json.loads(file.read_text())
        assert d['subject']==case and d['brick']==4 and len(d['rows'])==400
        assert len(set(map(key,d['rows'])))==400
        assert all(not failure(r) or r['method']=='static' for r in d['rows'])
        counts={key(r):tuple(r[k]['count'] for k in ('color','depth','hit')) for r in d['rows']}
        if run==1: records[case]=counts
        else: assert counts==records[case]
        for stage in ('before','after'):
            costs={}
            for m in ('global','swept'):
                a=[r for r in d['rows'] if r['gain']==1 and r['stage']==stage and r['method']==m and r['t']>0]
                assert len(a)==16
                build=next(b['buildMs'] for b in d['builds'] if b['stage']==stage and b['gain']==1 and b['method']==m)
                uploads=[r['uploadMs'] for r in a if r['uploadMs']>0]
                costs[m]=(build+median(uploads),mean(r['renderMs'] for r in a))
            (bg,tg),(bs,ts)=costs.values()
            frames=math.ceil((bs-bg)/(tg-ts)) if tg>ts else 'none'
            print(f'Run {run} case {case} {stage} draw saving {tg-ts:.3f} ms, extra setup {bs-bg:.2f} ms, estimated crossover (frames) {frames}')
        rows.extend(r for r in d['rows'] if r['t']>0 and r['gain']==1)
    print('Run',run,'median ms',[(m,round(median(r['renderMs'] for r in rows if r['method']==m),3)) for m in methods])
    print('Static mismatches at normal scale',sum(failure(r) for r in rows if r['method']=='static'))
