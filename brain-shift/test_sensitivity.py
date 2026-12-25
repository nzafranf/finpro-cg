"""Check the shipped sensitivity maps against independent pointwise calculations."""
import json
import numpy as np
from scipy.ndimage import map_coordinates
from sensitivity import ROOT, PREFIX, STAGES, HEADER, N, UNIT, fit, landmarks, pullback
from test_landmarks import unpack

data = json.loads((ROOT/'resect-case1.js').read_text()[len(PREFIX):-2])
atlas = json.loads((ROOT/'sensitivity-data.js').read_text()[len(HEADER):-2])
results = json.loads((ROOT/'sensitivity-results.json').read_text())
assert atlas['n']==N and atlas['unit']==UNIT
rng = np.random.default_rng(2026)
for stage in STAGES:
    block, stored = data[stage], atlas[stage]
    mri, us = landmarks(stage)
    count = len(us)
    assert len(stored['effect']) == len(results[stage]['rows']) == count
    spacing = block['spacing']*data['grid']/N
    ijk = np.vstack([rng.integers(0,N,(256,3)), rng.integers(N//3,2*N//3,(256,3))])
    xyz = (ijk-(N-1)/2)*spacing + block['center']
    def decode(url):
        a = unpack(url,N,1)[...,0]
        assert all(not np.take(a,[0,-1],axis=k).any() for k in range(3))
        return a.astype(float)*UNIT
    full = pullback(xyz,fit(mri,us))
    predictions, held, nested, translations = [], [], [], []
    worst = 0
    def refit_without(ids, x):
        return pullback(x,fit(np.delete(mri,ids,0),np.delete(us,ids,0)))
    for i in range(count):
        pred = refit_without([i], np.vstack([xyz,us]))
        predictions.append(pred)
        effect = decode(stored['effect'][i])
        expected = np.linalg.norm(pred[:len(xyz)]-full,axis=1)
        np.testing.assert_allclose(effect[tuple(ijk.T)],expected,atol=UNIT/2+1e-8)
        held.append(np.linalg.norm(pred[len(xyz)+i]-mri[i]))
        translations.append(np.linalg.norm(np.delete(mri-us,i,0).mean(axis=0)+us[i]-mri[i]))
        inner = [refit_without([i,j],us[i:i+1])[0] for j in range(count) if j!=i]
        nested.append(np.sqrt(np.var(inner,axis=0).sum()))
        loc = ((us[i]-block['center'])/spacing+(N-1)/2).reshape(3,1)
        worst = max(worst, abs(map_coordinates(effect,loc,order=1)[0]-held[-1]))
    rms = np.sqrt(np.var(predictions,axis=0).sum(axis=1))
    spread = decode(stored['spread'])
    np.testing.assert_allclose(spread[tuple(ijk.T)],rms[:len(xyz)],atol=UNIT/2+1e-8)
    np.testing.assert_allclose(stored['points'],rms[len(xyz):],atol=.000051)
    np.testing.assert_allclose(held,block['held'],atol=1e-8)
    assert worst < .25
    for key,values in dict(identity=np.linalg.norm(mri-us,axis=1),translation=translations,
                           spread=rms[len(xyz):],held=held,nested=nested).items():
        np.testing.assert_allclose([row[key] for row in results[stage]['rows']],values,atol=1e-8)
        np.testing.assert_allclose(results[stage]['means'][key],np.mean(values),atol=1e-8)
    def ranks(x):
        assert len(set(x))==count
        return np.argsort(np.argsort(x))
    rho=np.corrcoef(ranks(nested),ranks(held))[0,1]
    np.testing.assert_allclose(rho,results[stage]['nestedSpearman'],atol=1e-8)
    print(f'PASS {stage}: {count+1} maps x 512 samples, max interpolated effect error {worst:.4f} mm, nested rho {rho:.4f}')
