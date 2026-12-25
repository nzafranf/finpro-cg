"""Compare an aligned block-neighborhood proxy with per-axis global and local bounds."""
import sys, json, csv, base64, io
from pathlib import Path
import numpy as np
from scipy.ndimage import maximum_filter
from PIL import Image

root = Path(sys.argv[1])
def decode(url, n):
    raw = base64.b64decode(url.split(',')[1])
    return np.asarray(Image.open(io.BytesIO(raw))).reshape(n,n,n,3)

def source(case):
    if case == 1:
        return json.loads(Path('resect-case1.js').read_text().split('const RESECT = ')[1].strip().rstrip(';'))
    return json.loads((root / f'case{case}.json').read_text())

rows=[]
for case in [1,2,3]:
    data=source(case)
    possible=decode(data['mri'],192)[:,:,:,1]>=123
    # A one-texel halo includes interpolation and 0.05 mm position padding.
    padded=maximum_filter(possible,size=3,mode='constant')
    for stage in ['before','after']:
        field=decode(data[stage]['field'],144)
        amplitude=np.abs(field.astype(np.int16)-128).max()*data[stage]['unit']
        for size in [2,4,8]:
            n=192//size
            rest=padded.reshape(n,size,n,size,n,size).max(axis=(1,3,5))
            for gain in [1,4]:
                # Uniform symmetric component limit rounded out to whole blocks.
                radius=int(np.ceil(amplitude*gain/size))
                envelope=maximum_filter(rest,size=2*radius+1,mode='constant')
                rows.append(dict(case=case,stage=stage,brick=size,gain=gain,
                    limit_mm=round(amplitude*gain,5),radius_blocks=radius,
                    rest=int(rest.sum()),neighborhood=int(envelope.sum()),total=n**3))
with (root/'neighborhood.csv').open('w') as f:
    out=csv.DictWriter(f,fieldnames=list(rows[0]))
    out.writeheader()
    out.writerows(rows)
