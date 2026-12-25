"""Leave-one-out landmark prediction for every RESECT patient with MRI-to-US pairs.

Usage: python validate_all_cases.py DIR    (DIR holds CaseN-MRI-beforeUS.tag and -afterUS.tag)

The warp is the one in prepare_landmarks.py, refitted without the held-out pair.
Baselines: identity, mean translation, least-squares rigid and affine maps.
rigid_warp fits the rigid map first and the same warp to what it leaves.
The patient is the unit of analysis: errors are averaged within a patient first.
"""
import csv, hashlib, json, re, sys
from pathlib import Path
import numpy as np
from scipy.stats import wilcoxon
from scipy.spatial.distance import cdist
from prepare_landmarks import STEPS, kernel, pullback
from validate_landmarks import affine, rigid, translation

METHODS = ('identity', 'translation', 'rigid', 'affine', 'warp', 'rigid_warp')
# Pairs listed for MRI-to-US in Luo et al. 2020 (arXiv:2003.09483), Table 1,
# as certain or unsure, assuming they count pairs in tag-file order.
FLAGGED = {'before': {1: (9, 13), 2: (14,), 3: (1,), 15: (13,), 16: (6,), 25: (15,)},
           'after': {1: (9,), 2: (8, 10), 3: (5,), 4: (3,), 7: (1, 4), 14: (1,), 19: (11,)}}


def read(path):
    head, rows = path.read_text().split('Points =')
    stage = 'beforeUS' if 'before' in path.name else 'afterUS'
    if 'Volumes = 2;' not in head or 'MRI-'+stage not in head:
        raise ValueError('Expected MRI and US in this order: '+path.name)
    table = np.loadtxt([s.split('"')[0] for s in rows.strip().splitlines()])
    if table.shape[1] != 6 or not np.isfinite(table).all():
        raise ValueError(path.name)
    return table[:, :3], table[:, 3:]


def composed(us, mri):
    """The warp of prepare_landmarks.py, but it reports instead of refusing a
    step whose Lipschitz bound reaches one. Interpolation still holds then;
    only the one-to-one guarantee is lost."""
    radius, delta, steps, bound = cdist(mri, mri).max(), (mri-us)/STEPS, [], 0
    for i in range(STEPS):
        at = us+i*delta
        coeff = np.linalg.solve(kernel(cdist(at, at)/radius), delta)
        bound = max(bound, 135/64*np.linalg.norm(coeff, axis=1).sum()/radius)
        steps.append((at, coeff, radius, bound))
    return (lambda x: pullback(x, steps)), bound


def errors(mri, us):
    out, bounds = {m: [] for m in METHODS}, []
    for i in range(len(mri)):
        keep = np.arange(len(mri)) != i
        a, b, x = us[keep], mri[keep], us[i:i+1]
        turn = rigid(b, a)
        warp, bound = composed(a, b)
        residual, bound2 = composed(turn(a), b)
        guess = dict(identity=x, translation=translation(b, a)(x), rigid=turn(x), affine=affine(b, a)(x),
                     warp=warp(x), rigid_warp=residual(turn(x)))
        bounds.append((bound, bound2))
        for m in METHODS:
            out[m].append(float(np.linalg.norm(guess[m]-mri[i])))
    return out, np.array(bounds)


if __name__ == '__main__':
    root, rows = Path(sys.argv[1]), []
    for path in sorted(root.glob('Case*-MRI-*US.tag')):
        case = int(re.match(r'Case(\d+)-', path.name)[1])
        stage = 'before' if 'before' in path.name else 'after'
        mri, us = read(path)
        for drop in (False, True):
            keep = np.array([not drop or i+1 not in FLAGGED[stage].get(case, ()) for i in range(len(mri))])
            err, bounds = errors(mri[keep], us[keep])
            offset = (mri-us)[keep]
            rows.append(dict(case=case, stage=stage, flagged_removed=int(drop), pairs=int(keep.sum()),
                             uniform=float((offset.mean(0)**2).sum()/(offset**2).sum(1).mean()),
                             folds_without_guarantee=int((bounds[:, 0] >= 1).sum()),
                             folds_without_guarantee_rigid_warp=int((bounds[:, 1] >= 1).sum()),
                             **{m: float(np.mean(err[m])) for m in METHODS},
                             sha256=hashlib.sha256(path.read_bytes()).hexdigest()[:12]))
    out = Path(__file__).with_name('validation')/'results'/'landmarks-all-cases.csv'
    with out.open('w', newline='') as f:
        w = csv.DictWriter(f, rows[0], lineterminator='\n')
        w.writeheader()
        for r in sorted(rows, key=lambda r: (r['flagged_removed'], r['stage'] == 'after', r['case'])):
            w.writerow({k: round(v, 4) if isinstance(v, float) else v for k, v in r.items()})
    for drop in (0, 1):
        for stage in ('before', 'after'):
            r = [x for x in rows if x['stage'] == stage and x['flagged_removed'] == drop]
            e = {m: np.array([x[m] for x in r]) for m in METHODS}
            print(f'\n{stage}, flagged pairs {"removed" if drop else "kept"}: {len(r)} patients, {sum(x["pairs"] for x in r)} pairs')
            for key in ('folds_without_guarantee', 'folds_without_guarantee_rigid_warp'):
                print('  '+key, sum(x[key] for x in r), 'in patients', [x['case'] for x in r if x[key]])
            for m in METHODS:
                print(f'  {m:12s} mean {e[m].mean():.3f}  median {np.median(e[m]):.3f}')
            for one, two in (('warp', 'identity'), ('warp', 'translation'), ('warp', 'rigid'), ('warp', 'affine'),
                             ('rigid_warp', 'warp'), ('rigid_warp', 'rigid')):
                d = e[one]-e[two]
                print(f'  {one} vs {two}: lower in {(d<0).sum()}/{len(d)}, median difference {np.median(d):+.3f} mm, Wilcoxon p={wilcoxon(d).pvalue:.5f}')
            u = np.array([x['uniform'] for x in r])
            print(f'  mean offset, share of squared length: median {np.median(u):.2f}, range {u.min():.2f}-{u.max():.2f}, at least half in {(u>=.5).sum()}')
