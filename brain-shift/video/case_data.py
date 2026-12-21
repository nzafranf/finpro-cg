"""RESECT Case 1 as the viewer sees it, for the method diagrams in the video.

Decodes the same bundled asset the viewer loads (resect-case1.js) and refits the same warp with
prepare_landmarks.fit, so every diagram is drawn from the data rather than by hand.
"""
import base64
import json
import sys
from functools import lru_cache
from io import BytesIO
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from prepare_landmarks import fit, pullback   # noqa: E402

SURFACE = 0.49          # landmark-shader.js: a sample is inside when the G channel is at least .49
STEP = 0.75             # mm, the standard ray step
REFINE = 5              # bisection steps after the first hit


@lru_cache(None)
def asset():
    text = (ROOT / 'resect-case1.js').read_text('utf-8')
    start = text.index('{')
    return json.loads(text[start:text.rindex('}') + 1])


def _png(url):
    return np.asarray(Image.open(BytesIO(base64.b64decode(url.split(',', 1)[1]))))


@lru_cache(None)
def mri():
    """float32 array [x, y, z, channel] in 0..1. Channels: T1, surface signal, FLAIR."""
    a = asset()
    n = a['n']
    pixels = _png(a['mri'])[..., :3]
    # prepare_landmarks.png stores z slowest and x fastest.
    return (pixels.reshape(n, n, n, 3).transpose(2, 1, 0, 3).astype(np.float32) / 255)


def to_index(p):
    a = asset()
    return np.asarray(p, float) - np.asarray(a['center']) + (a['n'] - 1) / 2


def sample(points, channel):
    """Trilinear lookup at world points (..., 3), like the GPU texture."""
    p = to_index(points)
    shape = p.shape[:-1]
    flat = p.reshape(-1, 3).T
    return map_coordinates(mri()[..., channel], flat, order=1, mode='nearest').reshape(shape)


def pairs(stage):
    pts = np.asarray(asset()[stage]['points'])
    return pts[:, :3], pts[:, 3:]           # MRI point, ultrasound point (world mm)


@lru_cache(None)
def steps(stage):
    m, u = pairs(stage)
    return fit(m, u)


def offset(points, stage='after'):
    """D(p): the viewer reads the MRI at p + amount * D(p). Same fit as the packed field."""
    p = np.asarray(points, float)
    shape = p.shape
    flat = p.reshape(-1, 3)
    return (pullback(flat, steps(stage)) - flat).reshape(shape)


def plane(center, u_axis, v_axis, width, height, px_per_mm):
    """World positions of the pixel centres of an image lying in a plane."""
    w, h = int(round(width * px_per_mm)), int(round(height * px_per_mm))
    xs = (np.arange(w) + .5) / px_per_mm - width / 2
    ys = height / 2 - (np.arange(h) + .5) / px_per_mm
    u, v = np.asarray(u_axis, float), np.asarray(v_axis, float)
    return np.asarray(center, float) + xs[None, :, None] * u + ys[:, None, None] * v
