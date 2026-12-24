"""Check the landmark results in the paper against simpler baselines and against pair 9.

    python -B validate_landmarks.py           # recompute and compare with validation-results.json
    python -B validate_landmarks.py --build   # write validation-results.json

Every error is leave-one-out: a pair is predicted from US to MRI by a model fitted to the others.
Pair 9 has the largest offset in both files. Luo et al. (2020, arXiv:2003.09483, Table 1) list it as
a problematic annotation of patient 1 for MRI-beforeUS and MRI-afterUS, so each result is repeated
with pair 9 removed from both fitting and scoring.
"""
from itertools import product
import json
import sys

import numpy as np
from scipy.stats import spearmanr

from prepare_landmarks import ROOT, STAGES, fit, landmarks, pullback

FLAGGED = 9
OUT = ROOT/'validation-results.json'
norm = np.linalg.norm


def identity(mri, us):
    return lambda x: x


def translation(mri, us):
    shift = (mri-us).mean(axis=0)
    return lambda x: x+shift


def rigid(mri, us):
    # Least-squares rotation and translation (Kabsch 1976), reflection excluded.
    a, b = us.mean(axis=0), mri.mean(axis=0)
    u, _, vt = np.linalg.svd((us-a).T @ (mri-b))
    turn = vt.T @ np.diag([1, 1, np.sign(np.linalg.det(vt.T @ u.T))]) @ u.T
    return lambda x: (x-a) @ turn.T+b


def affine(mri, us):
    coeff = np.linalg.lstsq(np.c_[us, np.ones(len(us))], mri, rcond=None)[0]
    return lambda x: np.c_[x, np.ones(len(x))] @ coeff


def warp(mri, us):
    steps = fit(mri, us)
    return lambda x: pullback(x, steps)


MODELS = dict(identity=identity, translation=translation, rigid=rigid, affine=affine, warp=warp)


def held_out(mri, us, model):
    errors = []
    for i in range(len(us)):
        keep = np.arange(len(us)) != i
        errors.append(norm(model(mri[keep], us[keep])(us[i:i+1])[0]-mri[i]))
    return np.array(errors)


def sign_flip(difference):
    """Exact two-sided paired sign-flip test. Folds share data, so read p as descriptive."""
    signs = np.array(list(product([1, -1], repeat=len(difference))))
    return float(np.mean(np.abs(signs @ difference) >= abs(difference.sum())-1e-9))


def evaluate(mri, us):
    errors = {name: held_out(mri, us, model) for name, model in MODELS.items()}
    return dict(pairs=len(us),
                mean={k: round(float(v.mean()), 3) for k, v in errors.items()},
                max={k: round(float(v.max()), 3) for k, v in errors.items()},
                pAgainstWarp={k: round(sign_flip(v-errors['warp']), 3) for k, v in errors.items() if k != 'warp'})


def rank_test(rows):
    """Permutation p for the nested spread against held-out error."""
    nested, held = (np.array([r[k] for r in rows]) for k in ('nested', 'held'))
    rho = spearmanr(nested, held)[0]
    rng = np.random.default_rng(0)
    hits = [abs(spearmanr(nested, rng.permutation(held))[0]) >= abs(rho)-1e-9 for _ in range(20000)]
    return dict(rho=round(float(rho), 3), p=round(float(np.mean(hits)), 2))


if __name__ == '__main__':
    saved = json.loads((ROOT/'sensitivity-results.json').read_text())
    result = {}
    for stage in STAGES:
        mri, us = landmarks(stage)
        keep = np.arange(len(us)) != FLAGGED-1
        offsets = norm(mri-us, axis=1)
        rows = saved[stage]['rows']
        # At a landmark, one refit misses by the held-out error and the others interpolate it.
        # The displayed spread there is therefore the same error times sqrt(q-1)/q.
        q = len(us)
        np.testing.assert_allclose([r['spread'] for r in rows],
                                   [r['held']*np.sqrt(q-1)/q for r in rows], atol=1e-9)
        result[stage] = dict(all=evaluate(mri, us), withoutPair9=evaluate(mri[keep], us[keep]),
                             pair9=dict(offset=round(float(offsets[FLAGGED-1]), 3),
                                        rank=int((offsets > offsets[FLAGGED-1]).sum())+1),
                             nestedSpread=rank_test(rows))
        for name in ('identity', 'translation'):
            np.testing.assert_allclose(result[stage]['all']['mean'][name], saved[stage]['means'][name], atol=6e-4)
        np.testing.assert_allclose(result[stage]['all']['mean']['warp'], saved[stage]['means']['held'], atol=6e-4)
        for key in ('all', 'withoutPair9'):
            print(stage, key, json.dumps(result[stage][key]))
        print(stage, 'pair 9', result[stage]['pair9'], 'nested spread', result[stage]['nestedSpread'])
    if '--build' in sys.argv:
        OUT.write_text(json.dumps(result, indent=2)+'\n')
    assert json.loads(OUT.read_text()) == result, 'validation-results.json differs'
    print('PASS: Table 1, baselines and the pair 9 check')
