"""Build the browser textures for the pinned EASY-RESECT training fixed image."""
import base64
import gzip
import hashlib
from io import BytesIO
from pathlib import Path
import struct
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

digest = 'd7c59c143145a0d4bd97f07d103755e11ef1e10e9e794890331a5feb0f976c48'
credit = ('// Xiao, Fortin, Unsgård, Rivaz & Reinertsen (2020), EASY-RESECT, '
          'https://doi.org/10.11582/2020.00025 CC BY 4.0 https://creativecommons.org/licenses/by/4.0/\n'
          '// UCL-CANDI dataset_resect train/fixed_images Case1. Display filtering, pad, pool, window. Index axes only.\n')


def read_case(path):
    source = Path(path).read_bytes()
    if hashlib.sha256(source).hexdigest() != digest:
        raise ValueError('File does not match the checked UCL-CANDI Case 1 fixed image')
    raw = gzip.decompress(source)
    assert len(raw) == 352 + 256*256*288*4 and raw[344:348] == b'n+1\0'
    assert struct.unpack_from('<4h',raw,40) == (3,256,256,288)
    assert struct.unpack_from('<hh',raw,70) == (16,32)
    assert struct.unpack_from('<hh',raw,252) == (0,0) and raw[123] == 0
    offset, slope, intercept = struct.unpack_from('<fff',raw,108)
    assert offset == 352 and (slope == 0 or (slope == 1 and intercept == 0))
    image = np.frombuffer(raw,'<f4',offset=352).reshape(288,256,256)
    assert np.isfinite(image).all()
    return image


def largest(binary):
    labels, _ = ndi.label(binary)
    return labels == np.bincount(labels.ravel())[1:].argmax()+1


def display_signal(image):
    # Case-specific visibility filter. No anatomical or diagnostic labels.
    # Reject thin bright layers outside the dominant mid-intensity region.
    ref = ndi.gaussian_filter(image, 1)
    core = largest(ndi.minimum_filter((ref > 52) & (ref < 89), 9))
    support = ndi.maximum_filter(core, 15)
    # Suppress bright streaks, then remove detached and very thin responses.
    band = np.minimum(ref, 158-ref).clip(34, 79)
    signal = ndi.gaussian_filter(band, 1)
    dense = largest(ndi.minimum_filter((signal > 59) & support, 5))
    support = ndi.maximum_filter(dense, 7)
    return ndi.gaussian_filter((signal-45).clip(0, 34)*support, 1.5)


def pool(v):
    # X fastest. Pad X and Y only. Every 2x2x2 source block becomes one texel.
    padded = np.pad(v, ((0,0),(16,16),(16,16)))
    return padded.reshape(144,2,144,2,144,2).mean(axis=(1,3,5), dtype=float)


def window(v, low, high):
    return np.rint(np.clip((v-low)*255/(high-low), 0, 255)).astype('u1')


def build(path):
    image = read_case(path)
    raw = window(pool(image), 35, 100)
    # Independent checks at asymmetric coordinates along all three axes.
    for x,y,z in [(35,60,100),(91,38,79),(66,105,47),(72,72,75)]:
        i,j,k = 2*x-16,2*y-16,2*z
        assert raw[z,y,x] == window(image[k:k+2,j:j+2,i:i+2].mean(dtype=float), 35, 100)
    surface = pool(display_signal(image))
    # Smoothed local occupancy gives a soft cavity shading cue.
    occupancy = ndi.gaussian_filter(np.clip((surface-15)/6, 0, 1), 3.5)
    rgb = np.stack((raw, window(surface, 0, 34), window(occupancy, 0, 1)), axis=-1)
    # PNG is a lossless byte container. Same linear order as the 3D texture.
    buf = BytesIO()
    Image.fromarray(rgb.reshape(1728,1728,3)).save(buf, format='PNG')
    np.testing.assert_array_equal(np.asarray(Image.open(buf)).reshape(rgb.shape), rgb)
    return credit+"const caseOne = 'data:image/png;base64,"+base64.b64encode(buf.getvalue()).decode()+"';\n"


if __name__ == '__main__':
    js = build(sys.argv[1])
    dest = Path(__file__).with_name('case1.js')
    if dest.exists() and '--rebuild' not in sys.argv:
        assert dest.read_text() == js
    else:
        dest.write_text(js)
    print('PASS: Case 1 SHA-256, gzip, header, finite values, 4 index checks and 144³ RGB round trip')
