"""Transfer the estimated endpoint magnitudes to the original MRI coordinates."""
import json
import numpy as np
from scipy.ndimage import gaussian_filter
from prepare_landmarks import ROOT, PREFIX, STAGES, png
from test_landmarks import unpack


def region(data,stage):
    block=data[stage]
    n=data['grid']
    shift=(unpack(block['field'],n,3).astype(np.float32)-128)*block['unit']
    distance=np.linalg.norm(shift,axis=-1)
    # Deposit each US-grid sample at the MRI position reached by its inverse offset.
    sums=np.zeros(n**3)
    weights=np.zeros(n**3)
    for z in range(n):
        coords=np.indices((n,n,1),dtype=float).reshape(3,-1).T
        coords[:,2]=z
        coords+=shift[:,:,z].reshape(-1,3)/block['spacing']
        base=np.floor(coords).astype(int)
        frac=coords-base
        for corner in np.ndindex(2,2,2):
            idx=np.ravel_multi_index((base+corner).T,(n,)*3,mode='clip')
            w=np.prod(np.where(corner,frac,1-frac),axis=1)
            np.add.at(sums,idx,w*distance[:,:,z].ravel())
            np.add.at(weights,idx,w)
    def smooth(a):
        return gaussian_filter(a.reshape((n,)*3),.8)
    magnitude=smooth(sums)/np.maximum(smooth(weights),1.e-8)
    assert magnitude.max()<12.75 and magnitude.min()>=0
    print(stage,'maximum display magnitude',round(magnitude.max(),3),'mm')
    return png(np.rint(magnitude*20).astype('u1'))


if __name__=='__main__':
    data=json.loads((ROOT/'resect-case1.js').read_text()[len(PREFIX):-2])
    result={stage:region(data,stage) for stage in STAGES}
    dest=ROOT/'motion-regions.js'
    js='// RESECT Case 1 (Xiao et al. 2017), CC BY 4.0. Derived motion bands. See README.\nconst zones='+json.dumps(result)+';\n'
    import sys
    if '--build' in sys.argv:
        dest.write_text(js)
    elif dest.read_text()!=js:
        raise ValueError('Motion atlas differs')
    print('PASS: both motion atlases')
