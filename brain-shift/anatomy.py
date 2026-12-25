"""Case-specific tissue estimates from the bundled RESECT MRI, independent of US."""
import json
import sys
import numpy as np
from scipy import ndimage as nd
from prepare_landmarks import ROOT, PREFIX, png
from test_landmarks import unpack


def largest(mask):
    labels, count = nd.label(mask)
    assert count
    return labels == 1 + np.argmax(np.bincount(labels.ravel())[1:])


def segment(image):
    t1, support, flair = np.moveaxis(image.astype('f4'), -1, 0)
    x, y, z = np.ogrid[:192, :192, :192]
    central = ((x-96)/42)**2 + ((y-96)/58)**2 + ((z-112)/31)**2 < 1
    fluid = largest(central & (z >= 105) & (t1 < 76) & (flair < 57))
    fluid = nd.binary_closing(fluid, iterations=1)
    # Estimate local tissue contrast to accommodate low-frequency intensity drift.
    brain = largest(~fluid & (support > 55) & (t1 < 195) & (flair > 25))
    def blur(a):
        return nd.gaussian_filter(a.astype('f4'), 10)
    weight = np.maximum(blur(brain), .001)
    mean = blur(t1*brain)/weight
    sigma = np.sqrt(np.maximum(0, blur(t1*t1*brain)/weight-mean**2))
    labels = np.zeros_like(image)
    for k, mask in enumerate([fluid, brain & (t1 > mean+.23*sigma), brain]):
        labels[..., k] = np.rint(255*nd.gaussian_filter(mask.astype('f4'), .85))
    return labels


if __name__ == '__main__':
    data = json.loads((ROOT/'resect-case1.js').read_text()[len(PREFIX):-2])
    image = unpack(data['mri'], 192, 3)
    labels = segment(image)
    f, w, b = np.moveaxis(labels >= 128, -1, 0)
    assert not (w & ~b).any() and not (f & b).any()
    assert nd.label(f)[1] == 1 and not f[:, :, :105].any()
    print('Fluid, white-like, gray-like voxels:', f.sum(), w.sum(), (b & ~w).sum())
    encoded = png(labels)
    np.testing.assert_array_equal(unpack(encoded, 192, 3), labels)
    js = '// Derived from Xiao et al., RESECT Case 1, CC BY 4.0. See anatomy.py and README.\nconst anatomyAtlas='+json.dumps(encoded)+';\n'
    dest = ROOT/'anatomy.js'
    if '--build' in sys.argv:
        dest.write_text(js)
    assert dest.read_text() == js
    print('PASS: anatomy atlas, nesting, connectivity and XYZ round trip')
