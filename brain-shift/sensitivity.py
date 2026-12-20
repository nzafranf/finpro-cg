"""Task A. Refit RESECT Case 1 (Xiao et al., CC BY 4.0) from the bundled tags.
OpenAI Codex implementation for Aldo. See SENSITIVITY.md for interpretation.
"""
import json
import sys
import numpy as np
from scipy.spatial.distance import cdist
from scipy.stats import spearmanr
from prepare_landmarks import ROOT, PREFIX, STAGES, fit, landmarks, png, pullback

N = 108
UNIT = .05  # mm per byte; reject overflow rather than clipping
HEADER = '// RESECT Case 1, Xiao et al. (2017), CC BY 4.0. Derived by sensitivity.py.\nconst sensitivityData='


def refits(mri, us):
    for i in range(len(us)):
        keep = np.arange(len(us)) != i
        yield fit(mri[keep], us[keep])


def evaluate(x, steps):
    # A sample outside all step supports cannot start moving at any step.
    centers, _, radius, _ = steps[0]
    reach = radius + np.linalg.norm(steps[-1][0]-centers, axis=1).max()
    offsets = np.zeros_like(x)
    for start in range(0, len(x), 8192):
        chunk = x[start:start+8192]
        active = cdist(chunk, centers).min(axis=1) <= reach
        p = chunk[active]
        if len(p):
            offsets[start:start+len(chunk)][active] = pullback(p, steps)-p
    return offsets


def metrics(mri, us, folds):
    # Each inner ensemble excludes the outer test pair even from its support radii.
    rows = []
    norm = np.linalg.norm
    at_points = np.array([pullback(us, f) for f in folds])
    spread = norm(at_points-at_points.mean(axis=0), axis=2)
    rms = np.sqrt(np.mean(spread**2, axis=0))
    for i, steps in enumerate(folds):
        keep = np.arange(len(us)) != i
        p = us[i:i+1]
        inner = np.array([pullback(p, f)[0] for f in refits(mri[keep], us[keep])])
        rows.append(dict(pair=i+1, identity=norm(us[i]-mri[i]),
                         translation=norm(us[i]+(mri-us)[keep].mean(axis=0)-mri[i]),
                         held=norm(at_points[i,i]-mri[i]), spread=rms[i],
                         nested=np.sqrt(np.mean(norm(inner-inner.mean(axis=0),axis=1)**2))))
    columns = {key: np.array([r[key] for r in rows]) for key in rows[0]}
    return dict(rows=rows, means={k:v.mean() for k,v in columns.items() if k!='pair'},
                nestedSpearman=float(spearmanr(columns['nested'],columns['held'])[0]))


def build(stage, block, grid):
    mri, us = landmarks(stage)
    np.testing.assert_array_equal(block['points'], np.c_[mri,us])
    full = fit(mri, us)
    folds = list(refits(mri, us))
    evidence = metrics(mri, us, folds)
    np.testing.assert_allclose([r['held'] for r in evidence['rows']], block['held'], atol=1e-9)
    print(stage, evidence['means'], 'nested rank correlation', evidence['nestedSpearman'], flush=True)
    # Same physical extent as the shader's field, at three quarters of its linear resolution.
    axis = ((np.arange(N)+.5)/N-.5)*grid*block['spacing']
    x = np.stack(np.meshgrid(axis,axis,axis,indexing='ij'),-1).reshape(-1,3)+block['center']
    baseline = evaluate(x, full)
    mean = np.zeros_like(x)
    m2 = np.zeros(len(x))
    maps = []
    def encode(values):
        cube = np.rint(values.reshape((N,)*3)/UNIT)
        assert cube.min() >= 0 and cube.max() <= 255
        for axis in range(3):
            assert not np.take(cube,[0,-1],axis=axis).any()
        return png(cube.astype('u1'))
    for count, steps in enumerate(folds,1):
        field = evaluate(x,steps)
        maps.append(encode(np.linalg.norm(field-baseline,axis=1)))
        # Vector Welford update, trace of the population covariance.
        delta = field-mean
        mean += delta/count
        m2 += np.sum(delta*(field-mean),axis=1)
    return dict(spread=encode(np.sqrt(np.maximum(m2,0)/len(folds))), effect=maps), evidence


if __name__ == '__main__':
    data = json.loads((ROOT/'resect-case1.js').read_text()[len(PREFIX):-2])
    atlas = dict(n=N,unit=UNIT)
    stats = {}
    for stage in STAGES:
        atlas[stage], stats[stage] = build(stage, data[stage], data['grid'])
        atlas[stage]['points'] = [round(r['spread'],4) for r in stats[stage]['rows']]
    for name, content in [('sensitivity-data.js', HEADER+json.dumps(atlas,separators=(',',':'))+';\n'),
                          ('sensitivity-results.json',json.dumps(stats,indent=2)+'\n')]:
        if '--build' in sys.argv:
            (ROOT/name).write_text(content)
        else:
            assert (ROOT/name).read_text()==content, name
    print('PASS: both stages, per-pair maps and evaluation')
