"""Verify the timing aggregates and compare registered Chrome framebuffers."""
import json
from pathlib import Path
from statistics import mean
from math import ceil, isclose
from PIL import Image
import numpy as np

root = Path(__file__).resolve().parent
data = json.loads((root/'benchmark.json').read_text())
modes = ('off', 'motion', 'tissue')
assert len(data['runs']) == 18 and len(data['summary']) == 6
for size in (432, 640):
    rows = [r for r in data['runs'] if r['size'] == size]
    for i, r in enumerate(rows):
        assert r['round'] == i//3 and r['mode'] == modes[(i//3+i%3)%3]
        for series in ('intervals', 'latencies'):
            assert len(r[series]) == 36 and all(0 < t < float('inf') for t in r[series])
    for mode in modes:
        subset = [r for r in rows if r['mode'] == mode]
        dt = [v for r in subset for v in r['intervals']]
        ms = sorted(v for r in subset for v in r['latencies'])
        assert len(dt) == len(ms) == 108
        row, = [s for s in data['summary'] if (s['size'],s['mode']) == (size,mode)]
        for k, value in dict(fps=1000/mean(dt), interval=mean(dt), mean=mean(ms),
                             p95=ms[ceil(.95*len(ms))-1]).items():
            assert isclose(value, row[k], abs_tol=.00501), (size,mode,k)
        print(size,mode,'FPS',row['fps'],'interval',row['interval'],'sync',row['mean'],'p95',row['p95'])
images = []
for mode in modes:
    with Image.open(root/f'bench-{mode}.png') as im:
        assert im.size == (1280,640)
        a = np.array(im.convert('RGB'),dtype=np.int16)
        assert a.std() > 10 and not np.array_equal(a[:,:640],a[:,640:])
        images.append(a)
for i,j in [(0,1),(0,2),(1,2)]:
    diff = np.abs(images[i]-images[j]).max(axis=2) >= 8
    assert diff[:,:640].any() and diff[:,640:].any()
    print(modes[i],modes[j], 'changed by >=8 in any channel, right pane',diff[:,640:].sum())
print('PASS: 18 runs, 648 intervals, 648 synchronized draws and three distinct captures')
