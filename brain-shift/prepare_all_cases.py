"""Build skipping inputs for every RESECT patient, outside the viewer.

Usage: python prepare_all_cases.py DIR CASE [CASE ...]
Writes DIR/all/caseN-warp.json (the landmark warp of the paper) and
DIR/all/caseN-residual.json (the same warp after a least-squares rigid map has
aligned the ultrasound landmarks, so global misalignment is removed).
Every patient uses the same steps. The 192 mm cube follows the head.
"""
import gzip, hashlib, json, struct, sys
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter
import prepare_landmarks as p
from prepare_demo import display_signal
from validate_all_cases import composed, read
from validate_landmarks import rigid

root = Path(sys.argv[1])
manifest = json.loads((Path(__file__).with_name('validation')/'inputs-all.json').read_text())
(root/'all').mkdir(exist_ok=True)


def checked(directory, name):
    data = (Path(directory)/name).read_bytes()
    if hashlib.sha256(data).hexdigest() != manifest[name]:
        raise ValueError('Unexpected file: '+name)
    return data


def right_handed(data):
    """Reverse the first voxel axis of a left-handed scan (Case 11). World positions stay the same."""
    raw = bytearray(gzip.decompress(data))
    shape = struct.unpack_from('<3h', raw, 42)
    mat = np.array(struct.unpack_from('<12f', raw, 280)).reshape(3, 4)
    if np.linalg.det(mat[:, :3]) > 0:
        return data
    mat[:, 3] += (shape[0]-1)*mat[:, 0]
    mat[:, 0] *= -1
    struct.pack_into('<12f', raw, 280, *mat.ravel())
    image = np.frombuffer(bytes(raw[352:]), '<f4').reshape(shape, order='F')[::-1]
    return gzip.compress(bytes(raw[:352])+image.tobytes(order='F'), 1)


def head_center(image, meta):
    """Centre of the head in x and y, with 6 mm above its top, in world mm."""
    small = gaussian_filter(image, 2)[::4, ::4, ::4]
    at = np.argwhere(small > .15*np.percentile(image, 99))*4
    mat = np.array(meta['sform'])
    world = at@mat[:, :3].T+mat[:, 3]
    top = np.percentile(world[:, 2], 99.9)
    slab = world[world[:, 2] > top-150]
    x, y = (np.percentile(slab[:, :2], 1, axis=0)+np.percentile(slab[:, :2], 99, axis=0))/2
    return np.round([x, y, top+6-p.MRI_N/2])


for case in map(int, sys.argv[2:]):
    pairs = {}
    for stage in p.STAGES:
        path = root/f'Case{case}-MRI-{stage}US.tag'
        if path.exists():
            checked(root, path.name)
            pairs[stage] = read(path)
    p.read_checked = lambda directory, name: right_handed(checked(directory, f'Case{case}-{name}'))
    image, meta = p.volume(root, 'T1', np.vstack([m for m, _ in pairs.values()]))
    center = head_center(image, meta)
    t1 = p.resample(image, meta, center, p.MRI_N, 1.)
    del image
    t1 *= 650/np.percentile(t1, 99)
    support = display_signal((t1+150)*(255/1850))
    surface = gaussian_filter(np.clip((t1-200)/240, 0, 1)*np.clip(support/13, 0, 1), .58)
    color = p.window(t1, 90, 655)
    mri = p.png(np.stack([color, p.window(surface, 0, 1), color], axis=-1))
    for kind in ('warp', 'residual'):
        data = dict(case=case, kind=kind, center=center.tolist(), mri=mri, stages=list(pairs),
                    surfaceShare=float((surface >= .49).mean()))
        for stage, (m, u) in pairs.items():
            if kind == 'residual':
                u = rigid(m, u)(u)
            _, bound = composed(m, u)
            steps = []
            radius, delta = p.cdist(m, m).max(), (m-u)/p.STEPS
            for i in range(p.STEPS):
                at = u+i*delta
                steps.append((at, np.linalg.solve(p.kernel(p.cdist(at, at)/radius), delta), radius, bound))
            xyz = np.vstack((m, u))
            mid = (xyz.min(0)+xyz.max(0))/2
            spacing = 2*(np.abs(xyz-mid).max()+radius+2)/(p.FIELD_N-1)
            packed, unit = p.dense(steps, mid, spacing)
            data[stage] = dict(radius=radius, bound=bound, center=mid.tolist(), spacing=spacing, unit=unit,
                               held=[0.]*len(m), meanOffset=float(np.linalg.norm(m-u, axis=1).mean()),
                               points=np.column_stack((m, u)).tolist(), field=p.png(packed))
        (root/'all'/f'case{case}-{kind}.json').write_text(json.dumps(data, allow_nan=False))
    print(case, 'center', center, 'surface share %.3f' % (surface >= .49).mean(),
          {s: '%.2f mm' % np.linalg.norm(m-u, axis=1).mean() for s, (m, u) in pairs.items()}, flush=True)
