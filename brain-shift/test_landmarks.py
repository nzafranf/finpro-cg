"""Offline checks for the bundled Case 1 data. No source volumes needed."""
from io import BytesIO
import base64
import json
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates
from prepare_landmarks import ROOT, PREFIX, STAGES, landmarks, fit, pullback, stats


def unpack(data, n, channels):
    raw = base64.b64decode(data.split(',')[1], validate=True)
    with Image.open(BytesIO(raw)) as img:
        arr = np.array(img)
    return arr.reshape(n,n,n,channels).transpose(2,1,0,3)


def sample(field, xyz):
    return np.stack([map_coordinates(layer, xyz.T, order=1,mode='nearest')
                     for layer in np.moveaxis(field,-1,0)],axis=-1)


def inspect(data, stage):
    block = data[stage]
    mri, us = landmarks(stage)
    np.testing.assert_array_equal(block['points'],np.c_[mri,us])
    dist = np.linalg.norm(us-mri, axis=1)
    # Table II, patient 1, Xiao et al. (2017). Check both ranges and means.
    reported = [15,1.82,.56,3.84] if stage=='before' else [12,3.56,1.07,9.65]
    assert np.round([len(us),dist.mean(),dist.min(),dist.max()],2).tolist()==reported
    steps = fit(mri,us)
    for k,v in stats(mri,us,steps).items():
        np.testing.assert_allclose(v,block[k],atol=1e-9)
    assert block['bound']<1
    np.testing.assert_allclose(pullback(us,steps),mri,atol=1e-9,rtol=0)
    # Independent scalar formula at every intermediate landmark, including sign.
    for i,(at,w,radius,_) in enumerate(steps):
        for p,target in zip(at, (mri-us)/len(steps)):
            delta = np.zeros(3)
            for q,coeff in zip(at,w):
                d = np.linalg.norm(p-q)/radius
                if d<1:
                    delta += (1-d)**4*(4*d+1)*coeff
            np.testing.assert_allclose(delta,target,atol=1e-10)
    n,step = data['grid'],block['spacing']
    field = (unpack(block['field'],n,3).astype(np.float32)-128)*block['unit']
    center = block['center']
    idx = (us-center)/step+(n-1)/2
    error = np.linalg.norm(us+sample(field,idx)-mri,axis=1)
    # Test the actual cache away from training points as well.
    rng = np.random.default_rng(1234)
    grid = rng.uniform(0,n-1,(4096,3))
    xyz = (grid-(n-1)/2)*step+center
    discrepancy = np.linalg.norm(sample(field,grid)+xyz-pullback(xyz,steps),axis=1)
    assert max(error.max(),discrepancy.max())<.25
    # Central differences at interior nodes. This is a discrete diagnostic.
    det_min,det_max = 1.,1.
    for x in range(1,n-1,8):
        slab = field[x-1:min(x+9,n)]
        jac = np.stack(np.gradient(slab,step,axis=(0,1,2)),axis=-1)[1:-1,1:-1,1:-1]
        det = np.linalg.det(jac+np.eye(3))
        det_min,det_max = min(det_min,det.min()),max(det_max,det.max())
    assert det_min > 0
    usn = data['usN']
    us_volume = unpack(block['ultrasound'],usn,1)
    assert np.all(sample(us_volume,(us-center)/block['usSpacing']+(usn-1)/2)>0)
    print(f"{stage}: n={len(us)}, mean={dist.mean():.3f}, range={dist.min():.3f}..{dist.max():.3f} mm, "
          f"LOO mean={np.mean(block['held']):.3f}, max={max(block['held']):.3f} mm, "
          f"cache max at pairs={error.max():.3f}, random={discrepancy.max():.3f} mm, "
          f"step bound={block['bound']:.3f}, sampled det={det_min:.3f}..{det_max:.3f}")


def check_frame(data,stage,volume):
    """Predict off-marker pixels from RAS geometry and the stored arrays."""
    entry=data[stage]
    p,q=landmarks(stage)
    i=np.linalg.norm(q-p,axis=1).argmax()
    u=(q[i]-p[i])/np.linalg.norm(q[i]-p[i])
    vertical=np.array([0.,0.,1.])
    v=vertical-vertical.dot(u)*u
    v/=np.linalg.norm(v)
    # Saved PNG has a top-left origin, unlike the framebuffer.
    x,y=np.meshgrid(np.arange(9,506,11),np.arange(9,483,11))
    valid=np.abs(y-255.5)>24
    x,y=x[valid],y[valid]
    world=(p[i]+q[i])/2+48/512*((x[:,None]-255.5)*u+(255.5-y[:,None])*v)
    field=(unpack(entry['field'],data['grid'],3).astype(float)-128)*entry['unit']
    delta=sample(field,(world-entry['center'])/entry['spacing']+(data['grid']-1)/2)
    scan=unpack(entry['ultrasound'],data['usN'],1).astype(float)
    coords=(world-entry['center'])/entry['usSpacing']+(data['usN']-1)/2
    inside=((coords>=0)&(coords<data['usN']-1)).all(axis=1)
    raw=sample(scan,coords[inside])[:,0]
    frame=np.asarray(Image.open(ROOT/('resect-'+stage+'.png'))).astype(float)
    errors=[]
    for k,points in enumerate((world,world+delta)):
        expected=sample(volume,(points-data['center'])+(data['n']-1)/2)[:,2]
        errors.append(abs(expected-frame[y,x+512*k,0]).max())
    errors.append(abs(raw-frame[y[inside],x[inside]+1024,0]).max())
    print(stage, 'frame counts',len(y),len(y),len(raw),'max gray errors',*[round(z,2) for z in errors])
    assert max(errors)<=4


if __name__ == '__main__':
    bundle = (ROOT/'resect-case1.js').read_text()
    assert bundle.startswith(PREFIX)
    data = json.loads(bundle[len(PREFIX):-2])
    mri = unpack(data['mri'],data['n'],3)
    assert np.all(mri.max(axis=(0,1,2))>200)
    for stage in STAGES:
        inspect(data,stage)
        if "--frames" in sys.argv:
            check_frame(data,stage,mri.astype(np.float32))
    print('PASS: RESECT Case 1 pairs, table, inverse mapping, leave-one-out, textures and sampled Jacobians')
