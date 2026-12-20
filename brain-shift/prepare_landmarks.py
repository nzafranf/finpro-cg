"""Offline RESECT Case 1 conversion. See README for sources and conventions."""
import argparse
import base64
import gzip
import hashlib
from io import BytesIO
import json
from pathlib import Path
import struct

import numpy as np
from PIL import Image
from scipy.ndimage import affine_transform, gaussian_filter
from scipy.spatial.distance import cdist

ROOT = Path(__file__).resolve().parent
STAGES = ('before', 'after')
HASHES = {
    'FLAIR.nii.gz': 'bf3a8e47c95a5e2a24fa5afdcdd0728ca50faca48b8eeeb2477d907eed87ae80',
    'T1.nii.gz': '56c8788385e6945c2a26a9cf93aaf4fa3da7f7b3ad29b0ceca7e59d77bd6d66a',
    'US-before.nii.gz': '3e3e7911c8291886bed7d816b369b73c608a029ffec3ae3e7fa88fa8b6f4b275',
    'US-after.nii.gz': 'd8232534cf6cfe38885e6ae28b77bf2f1feb44e0adb5547b8a748a641db72706',
    'MRI-beforeUS.tag': '46a8ef5c4e0f07f2842236b3ee5205aa1d52046bf32dd673028fdc0947234dfd',
    'MRI-afterUS.tag': '262d2d99d779fd2973ff217ceaf0a4cfa51130c4eaebd402a3a9a00171f3c16b'
}
STEPS = 16
MRI_N, FIELD_N, US_N = 192, 144, 128
MRI_CENTER = np.array([0., -17., 9.])
PREFIX = """// Xiao et al., RESECT Case 1 (2017), doi:10.11582/2017.00004, CC BY 4.0
// Via MedOtter/RESECT-SEG. Cropped, resampled and windowed. Estimated inverse fields.
// See README and prepare_landmarks.py for attribution and transformations.
const RESECT = """


def read_checked(directory, name):
    raw = (Path(directory)/('Case1-'+name)).read_bytes()
    if hashlib.sha256(raw).hexdigest() != HASHES[name]:
        raise ValueError('Unexpected Case 1 file: '+name)
    return raw


def landmarks(stage):
    raw = read_checked(ROOT/'resect', 'MRI-'+stage+'US.tag')
    head, rows = raw.decode('ascii').split('Points =')
    if 'Volumes = 2;' not in head or 'MRI-'+stage+'US' not in head:
        raise ValueError('Expected MRI and US in this order')
    table = np.loadtxt([s.split('"')[0] for s in rows.strip().splitlines()])
    if table.shape != (15 if stage == 'before' else 12, 6) or not np.isfinite(table).all():
        raise ValueError('Expected six finite world coordinates per pair')
    return table[:, :3], table[:, 3:]


def volume(directory, name, points):
    raw = gzip.decompress(read_checked(directory, name+'.nii.gz'))
    def header(fmt, offset):
        return struct.unpack_from('<'+fmt, raw, offset)
    dims, *shape = header('4h', 40)
    offset, slope, intercept = header('3f', 108)
    if (raw[344:348] != b'n+1\0' or header('i', 0)[0] != 348 or dims != 3
            or header('2h', 70) != (16,32) or raw[123] & 7 != 2 or offset != 352
            or header('2h', 252) != (0,1) or len(raw) != 352+4*np.prod(shape)):
        raise ValueError('Unexpected NIfTI layout for '+name)
    affine = np.array(header('12f', 280)).reshape(3,4)
    basis = affine[:, :3]
    if np.linalg.det(basis) <= 0 or not np.allclose(np.linalg.norm(basis,axis=0),header('3f',80),atol=1e-5):
        raise ValueError('Inconsistent sform for '+name)
    index = np.linalg.solve(basis, (points-affine[:,3]).T).T
    if np.any(index<0) or np.any(index>np.array(shape)-1):
        raise ValueError('Landmarks outside '+name)
    np.testing.assert_allclose(index@basis.T+affine[:,3],points,atol=1e-10)
    img = np.frombuffer(raw,offset=352,dtype='<f4').reshape(shape,order='F')
    if slope:
        img = img*slope + intercept
    if not np.isfinite(img).all() or not np.all(img[tuple(index.round().astype(int).T)]>0):
        raise ValueError('Invalid signal at a landmark in '+name)
    return img, dict(shape=shape,sform=affine.tolist(),slope=slope,intercept=intercept)


def resample(source, meta, center, n, spacing):
    mat = np.array(meta['sform'])
    inv = np.linalg.inv(mat[:,:3])
    origin = center - spacing*(n-1)/2
    # Prefilter only when downsampling. Array order here is X,Y,Z.
    sigma = .5*np.sqrt(np.maximum(0,(spacing/np.linalg.norm(mat[:,:3],axis=0))**2-1))
    if sigma.max() > .01:
        source = gaussian_filter(source,sigma)
    return affine_transform(source,inv*spacing,inv@(origin-mat[:,3]),(n,)*3,order=1)


def kernel(r):
    # Compactly supported C2 radial function of Wendland (1995).
    return np.maximum(1-r,0)**4*(1+4*r)


def fit(mri, us):
    """Interpolating pullback, US world position -> pre-op MRI position."""
    radius = cdist(mri,mri).max()
    delta = (mri-us)/STEPS
    steps = []
    for i in range(STEPS):
        at = us+i*delta
        coeff = np.linalg.solve(kernel(cdist(at,at)/radius),delta)
        # max |phi'| = 135/64. A displacement Lipschitz constant below one
        # makes each unquantized step injective by the reverse triangle inequality.
        bound = (135/64)*np.linalg.norm(coeff,axis=1).sum()/radius
        if bound >= 1:
            raise ValueError('Step too large: '+str(bound))
        steps.append((at,coeff,radius,bound))
    return steps


def pullback(x, steps):
    for at, coeff, radius, _ in steps:
        x = x+kernel(cdist(x,at)/radius)@coeff
    return x


def stats(mri, us, steps):
    fit_error = np.linalg.norm(pullback(us,steps)-mri,axis=1)
    # Recompute the support radius and solve all steps afresh for each fold.
    held = []
    for i in range(len(mri)):
        other = np.arange(len(mri)) != i
        guess = pullback(us[i:i+1],fit(mri[other],us[other]))[0]
        held.append(float(np.linalg.norm(guess-mri[i])))
    return dict(radius=steps[0][2], steps=STEPS, fitMax=fit_error.max(),
                bound=max(s[3] for s in steps), held=held)


def dense(steps, center, spacing):
    n = FIELD_N
    axis = (np.arange(n)-(n-1)*.5)*spacing
    result = np.zeros((n,n,n,3),dtype='f4')
    at,_,radius,_ = steps[0]
    # Outside the first step's support a later center can still reach the point.
    # Pad the union conservatively by the largest path length.
    limit = radius + np.linalg.norm(at-steps[-1][0],axis=1).max()
    xy = np.stack(np.meshgrid(axis,axis,indexing='ij'),axis=-1).reshape(-1,2)
    for k,z in enumerate(axis):
        grid = np.column_stack((xy,np.full(n*n,z))) + center
        inside = cdist(grid,at).min(axis=1) < limit
        p = grid[inside]
        if len(p):
            layer = np.zeros_like(grid)
            layer[inside] = pullback(p,steps)-p
            result[:,:,k] = layer.reshape(n,n,3)
    # Symmetric quantization around code 128 gives an exact identity outside.
    unit = float(np.abs(result).max())/127
    packed = np.rint(result/unit+128).astype('u1')
    for i in range(3):
        if not np.all(np.take(packed,[0,-1],axis=i) == 128):
            raise ValueError('Displacement support crosses the field boundary')
    return packed, unit


def window(v,lo,hi):
    return np.rint(np.clip((v-lo)/(hi-lo),0,1)*255).astype('u1')


def png(a):
    # Transpose spatial axes to X-fastest, retaining consecutive RGB bytes.
    order = (2,1,0) if a.ndim == 3 else (2,1,0,3)
    width = a.shape[0]*12 if a.shape[0] != US_N else 2048
    pixels = a.transpose(order).reshape((-1,width)+a.shape[3:])
    buf = BytesIO()
    Image.fromarray(pixels).save(buf,format='PNG',compress_level=4)
    return 'data:image/png;base64,'+base64.b64encode(buf.getvalue()).decode()


def build(directory):
    pairs = {s:landmarks(s) for s in STAGES}
    points = np.vstack([pair[0] for pair in pairs.values()])
    meta = {}
    t1,meta['T1'] = volume(directory,'T1',points)
    flair,meta['FLAIR'] = volume(directory,'FLAIR',points)
    np.testing.assert_allclose(meta['T1']['sform'],meta['FLAIR']['sform'],atol=1e-6)
    t1 = resample(t1,meta['T1'],MRI_CENTER,MRI_N,1.)
    flair = resample(flair,meta['FLAIR'],MRI_CENTER,MRI_N,1.)
    # G is a display cue only. Retain shorter-scale T1 detail inside the soft support.
    from prepare_demo import display_signal
    support = display_signal((t1+150)*(255/1850))
    surface = gaussian_filter(np.clip((t1-200)/240,0,1)*np.clip(support/13,0,1),.58)
    result = dict(meta=meta, center=MRI_CENTER.tolist(), n=MRI_N, grid=FIELD_N, usN=US_N,
                  mri=png(np.stack([window(t1,90,655),window(surface,0,1),
                                    window(flair,35,157)],axis=-1)))
    del t1, flair, surface, support
    for stage,(mri,us) in pairs.items():
        steps = fit(mri,us)
        summary = stats(mri,us,steps)
        center = (np.vstack([mri,us]).min(0)+np.vstack([mri,us]).max(0))/2
        margin = np.abs(np.vstack([mri,us])-center).max()+summary['radius']
        spacing = 2*(margin+2)/(FIELD_N-1)
        image,meta[stage] = volume(directory,'US-'+stage,us)
        print(stage,len(us),'pairs, mean held-out error',np.mean(summary['held']),flush=True)
        sample = resample(image,meta[stage],center,US_N,.5)
        del image
        packed,unit = dense(steps,center,spacing)
        result[stage] = dict(summary, center=center.tolist(), spacing=spacing, unit=unit,
                             points=np.column_stack((mri,us)).tolist(), field=png(packed),
                             ultrasound=png(window(sample,5,120)),usSpacing=.5)
    return PREFIX+json.dumps(result,separators=(',',':'),allow_nan=False)+';\n'


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory',type=Path)
    parser.add_argument('--build',action='store_true',help='write the packed asset')
    args = parser.parse_args()
    data = build(args.directory)
    path = ROOT/'resect-case1.js'
    if args.build:
        path.write_text(data)
    elif data != path.read_text():
        raise ValueError('Bundled asset differs from rebuild')
    print('PASS: 6 digests, 4 NIfTI headers, both tag tables and packed Case 1 fields')
