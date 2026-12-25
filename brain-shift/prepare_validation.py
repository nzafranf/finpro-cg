"""Generate T1-only benchmark inputs for RESECT Cases 2 and 3, outside the viewer."""
import hashlib, json, sys
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter
import prepare_landmarks as p
from prepare_demo import display_signal

root = Path(sys.argv[1])
manifest = json.loads(Path(__file__).with_name('validation-inputs.json').read_text())
for case in (2, 3):
    def verified(name):
        filename = f'Case{case}-{name}'
        data = (root / filename).read_bytes()
        if hashlib.sha256(data).hexdigest() != manifest[filename]:
            raise ValueError(filename)
        return data

    pairs = {}
    for stage in p.STAGES:
        head, rows = verified(f'MRI-{stage}US.tag').decode().split('Points =')
        if 'Volumes = 2;' not in head or f'MRI-{stage}US' not in head:
            raise ValueError(head)
        pts = np.loadtxt([s.split('"')[0] for s in rows.strip().splitlines()])
        if pts.shape[1] != 6 or not np.isfinite(pts).all():
            raise ValueError(stage)
        pairs[stage] = pts
    p.read_checked = lambda directory, name: verified(name)
    points = np.vstack(list(pairs.values()))[:, :3]
    image, meta = p.volume(root, 'T1', points)
    t1 = p.resample(image, meta, p.MRI_CENTER, p.MRI_N, 1.)
    t1 *= 650 / np.percentile(t1,99)
    support = display_signal((t1+150)*(255/1850))
    surface = gaussian_filter(np.clip((t1-200)/240,0,1)*np.clip(support/13,0,1),.58)
    color = p.window(t1,90,655)
    data = dict(mri=p.png(np.stack([color,p.window(surface,0,1),color],axis=-1)))
    print(case,np.percentile(t1,[50,95,99]),(surface>=.49).mean(),flush=True)
    for stage, pts in pairs.items():
        steps = p.fit(pts[:,:3],pts[:,3:])
        summary = p.stats(pts[:,:3],pts[:,3:],steps)
        xyz = pts.reshape(-1,3)
        center = (xyz.min(0)+xyz.max(0))/2
        spacing = 2*(np.abs(xyz-center).max()+summary['radius']+2)/(p.FIELD_N-1)
        packed,unit = p.dense(steps,center,spacing)
        data[stage] = dict(summary,center=center.tolist(),spacing=spacing,unit=unit,
                           points=pts.tolist(),field=p.png(packed))
        print(case,stage,len(pts),summary['fitMax'],flush=True)
    (root/f'case{case}.json').write_text(json.dumps(data,allow_nan=False))
