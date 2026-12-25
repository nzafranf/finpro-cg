"""Can a landmark warp beat a rigid map? And does refit spread flag errors in every patient?

Usage: python validate_smoothing.py DIR    (the landmark files, as for validate_all_cases.py)

smoothed: rigid map, then a Wendland field fitted to its residuals with ridge
weight lam. For each held-out pair, lam is chosen by leave-one-out on the
remaining pairs only, so the held-out pair never influences it.
tps: the 3D thin-plate spline (kernel r) with an affine term, exact at the landmarks.
spread: Spearman correlation between nested refit spread and held-out error.
"""
import csv, re, sys
from pathlib import Path
import numpy as np
from scipy.interpolate import RBFInterpolator
from scipy.spatial.distance import cdist
from scipy.stats import spearmanr, wilcoxon
from prepare_landmarks import kernel
from validate_all_cases import FLAGGED, composed, read
from validate_landmarks import rigid

LAMBDAS = (0, .1, .3, 1, 3, 10, 30, np.inf)       # infinity is the rigid map itself
norm = np.linalg.norm


def smoothed(m, u, x):
    """Predictions at x for every lam, one row each."""
    turn = rigid(m, u); at = turn(u); y = turn(x)
    radius = cdist(m, m).max()
    k, q, r = kernel(cdist(at, at)/radius), kernel(cdist(y, at)/radius), m-at
    return np.stack([y if np.isinf(l) else y+q@np.linalg.solve(k+l*np.eye(len(m)), r) for l in LAMBDAS])


def loo(n):
    return [(i, np.arange(n) != i) for i in range(n)]


rows = []
for path in sorted(Path(sys.argv[1]).glob('Case*-MRI-*US.tag')):
    case, stage = int(re.match(r'Case(\d+)', path.name)[1]), 'before' if 'before' in path.name else 'after'
    allm, allu = read(path)
    for drop in (0, 1):
        use = np.array([not drop or i+1 not in FLAGGED[stage].get(case, ()) for i in range(len(allm))])
        m, u = allm[use], allu[use]
        e = {k: [] for k in ('rigid', 'smoothed', 'tps')}; chosen = []; spread = []; warp = []
        for i, keep in loo(len(m)):
            a, b, x = m[keep], u[keep], u[i:i+1]
            inner = np.mean([norm(smoothed(a[k], b[k], b[j:j+1])[:, 0]-a[j], axis=1) for j, k in loo(len(a))], axis=0)
            best = int(np.argmin(inner)); chosen.append(LAMBDAS[best])
            guess = smoothed(a, b, x)[:, 0]
            e['smoothed'].append(norm(guess[best]-m[i])); e['rigid'].append(norm(guess[-1]-m[i]))
            e['tps'].append(norm(RBFInterpolator(b, a, kernel='linear', degree=1)(x)[0]-m[i]))
            if not drop:
                warp.append(norm(composed(a, b)[0](x)[0]-m[i]))
                p = np.array([composed(a[k], b[k])[0](x)[0] for _, k in loo(len(a))])
                spread.append(np.sqrt(((p-p.mean(0))**2).sum(1).mean()))
        rows.append(dict(case=case, stage=stage, flagged_removed=drop, pairs=len(m),
                         **{k: round(float(np.mean(v)), 4) for k, v in e.items()},
                         median_lambda=float(np.median(chosen)),
                         spread_rho=round(float(spearmanr(spread, warp)[0]), 4) if spread else ''))
rows.sort(key=lambda r: (r['flagged_removed'], r['stage'] == 'after', r['case']))
with (Path(__file__).with_name('validation')/'results'/'smoothing-all-cases.csv').open('w', newline='') as f:
    w = csv.DictWriter(f, rows[0], lineterminator='\n'); w.writeheader(); w.writerows(rows)
for drop in (0, 1):
    for stage in ('before', 'after'):
        r = [x for x in rows if x['stage'] == stage and x['flagged_removed'] == drop]
        v = {k: np.array([x[k] for x in r]) for k in ('rigid', 'smoothed', 'tps')}
        print(stage, 'flagged removed' if drop else 'all pairs', len(r), 'patients', {k: round(float(a.mean()), 3) for k, a in v.items()})
        for k in ('smoothed', 'tps'):
            d = v[k]-v['rigid']; print(f'   {k} vs rigid: lower in {(d<0).sum()}, equal {(d==0).sum()}, median {np.median(d):+.3f}, p={wilcoxon(d).pvalue:.4f}')
        if not drop:
            q = np.array([x['spread_rho'] for x in r]); print('   spread rho: median %.2f, range %.2f to %.2f, Wilcoxon p=%.3f' % (np.median(q), q.min(), q.max(), wilcoxon(q).pvalue))
