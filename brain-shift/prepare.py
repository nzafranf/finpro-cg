"""Convert a single preoperative RESECT NIfTI-1 volume. No network access.

Intended source: Xiao, Fortin, Unsgård, Rivaz & Reinertsen (2017),
RESECT, NIRD RDA, https://doi.org/10.11582/2017.00004, CC BY 4.0.
Supply a public case identifier only. No free-text headers are copied.
"""
import base64
import gzip
import hashlib
import json
from pathlib import Path
import re
import struct
import sys

import numpy as np
from scipy.ndimage import affine_transform, gaussian_filter


def convert(raw, case):
    if not re.fullmatch(r'Case[0-9]+-(T1|FLAIR)', case):
        raise ValueError('Expected Case<number>-T1 or Case<number>-FLAIR')
    if raw[:2] == b'\x1f\x8b':
        raw = gzip.decompress(raw)
    if raw[344:348] != b'n+1\0' or raw[:4] != struct.pack('<i', 348):
        raise ValueError('Expected little-endian single-file NIfTI-1')
    dim = struct.unpack_from('<8h', raw, 40)
    shape = dim[1:4]
    if dim[0] != 3 or min(shape) < 2 or raw[123] & 7 != 2:
        raise ValueError('Require a 3D volume with millimetre units')
    if struct.unpack_from('<h', raw, 254)[0] <= 0:
        raise ValueError('Missing sform. Refusing to guess orientation.')
    affine = np.array(struct.unpack_from('<12f', raw, 280)).reshape(3,4)
    basis = affine[:,:3]
    if not np.isfinite(affine).all() or abs(np.linalg.det(basis)) < 1e-8:
        raise ValueError('Invalid sform')
    types = {2:'u1',4:'<i2',8:'<i4',16:'<f4',64:'<f8',512:'<u2'}
    dtype = np.dtype(types[struct.unpack_from('<h',raw,70)[0]])
    offset, slope, intercept = struct.unpack_from('<3f',raw,108)
    if offset < 352 or not offset.is_integer():
        raise ValueError('Invalid image offset')
    data = np.frombuffer(raw,dtype,np.prod(shape),int(offset)).reshape(shape,order='F')
    data = data.astype(float)
    if slope:
        data = data*slope + intercept
    if not np.isfinite(data).all():
        raise ValueError('Invalid intensity')
    # World-aligned bounding cube about the source center. Inverse-map
    # destination voxel centers into the original oblique index frame.
    spacing = float(max(abs(basis) @ shape)/96)
    matrix = np.linalg.inv(basis)*spacing
    origin = (np.array(shape)-1)/2 - matrix @ np.full(3,47.5)
    sigma = .5*np.sqrt(np.maximum(0,(spacing/np.linalg.norm(basis,axis=0))**2-1))
    high = float(np.percentile(data[data>0],99.5))
    scalar = affine_transform(gaussian_filter(data,sigma),matrix,origin,(96,)*3,order=1)
    output = np.rint(np.clip(scalar/high,0,1)*255).astype('u1')
    if not output.any():
        raise ValueError('Empty result')
    return dict(id=case, spacing=spacing, axes='RAS+', size=96,
                sourceShape=shape, sform=affine.tolist(), window=[0,high],
                bytes=base64.b64encode(output.tobytes(order='F')).decode())


if __name__ == '__main__':
    _, filename, case, dest = sys.argv
    raw = Path(filename).read_bytes()
    result = convert(raw,case)
    result['sha256'] = hashlib.sha256(raw).hexdigest()
    with open(dest,'x') as out:
        json.dump(result,out,allow_nan=False)
