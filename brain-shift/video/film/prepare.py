"""Turns captured viewer frames and Manim clips into the film's assets.

Frames: brain-shift/video/frames-film/<shot>/ (15 fps, capture_film.mjs) and frames/ (30 fps, part 7).
Each frame holds the panes side by side; most shots keep only the warped (last) pane.
Run: python3 prepare.py [name ...]   (skips shots whose frames are not there yet)
"""
import json
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]                      # brain-shift/
FILM = HERE / 'frames-film'                 # capture_film.mjs
P7 = REPO / 'video' / 'frames'
ANIM = HERE / 'manim'                       # Manim renders with the Outfit font (see README.md)
OUT = Path(__file__).parent / 'finpro' / 'assets'
GROUND = (5, 8, 13)


def frames(d):
    return sorted(d.glob('*.png'))


def panes(path):
    im = Image.open(path)
    h = im.height
    return [im.crop((k * h, 0, (k + 1) * h, h)) for k in range(im.width // h)]


def encode(src_dir, name, crop='last', fps=15, size=None):
    """crop: 'last' keeps the last pane, 'all' keeps the whole frame."""
    fs = frames(src_dir)
    if not fs:
        print('missing', src_dir.name); return
    im = Image.open(fs[0])
    h = im.height
    k = im.width // h
    vf = []
    if crop == 'last' and k > 1:
        vf.append(f'crop={h}:{h}:{(k - 1) * h}:0')
    if size:
        vf.append(f'scale={size}:-2:flags=lanczos')
    vf.append('fps=30')
    out = OUT / 'footage' / f'{name}.mp4'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', str(fps), '-i', str(src_dir / '%05d.png'),
                    '-vf', ','.join(vf), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-g', '30', '-pix_fmt', 'yuv420p',
                    '-movflags', '+faststart', '-an', str(out)], check=True)
    print('footage', name, len(fs), 'frames')


def still(src, name, pane=None):
    fs = frames(src)
    if not fs:
        print('missing', src.name); return None
    im = Image.open(fs[0]).convert('RGB')
    if pane is not None:
        im = panes(fs[0])[pane].convert('RGB')
    im.save(OUT / 'stills' / f'{name}.png')
    return im


def differs(img, ref, levels=8):
    """check-accuracy.mjs's test: white where any channel is off by 8+ levels, the reference dimmed elsewhere."""
    a, b = np.asarray(img).astype(np.int16), np.asarray(ref).astype(np.int16)
    off = np.abs(a - b).max(axis=2) >= levels
    out = (np.asarray(ref).astype(np.float32) * .22 + np.array(GROUND) * .78).astype(np.uint8)
    out[off] = 255
    return Image.fromarray(out)


def heat(v, top):
    stops = np.array([GROUND, (40, 84, 150), (110, 170, 240), (240, 246, 255)], np.float32)
    x = np.sqrt(np.clip(v / top, 0, 1)) * (len(stops) - 1)
    k = np.minimum(x.astype(int), len(stops) - 2)
    f = (x - k)[..., None]
    return Image.fromarray((stops[k] * (1 - f) + stops[k + 1] * f).astype(np.uint8))


def counts(shot):
    a = np.asarray(panes(frames(FILM / shot)[0])[-1].convert('RGB')).astype(np.int32)
    return a[..., 0] * 256 + a[..., 1]


JOBS = {}


def job(fn):
    JOBS[fn.__name__] = fn
    return fn


@job
def anim():
    for src, dst in [('03-drawing-a-volume-S1a.mp4', None)]:
        pass
    shutil.copy(REPO / 'video' / 'out' / '03-drawing-a-volume-sean.mp4', OUT / 'anim' / '03-S1.mp4')
    shutil.copy(REPO / 'video' / 'out' / '07-light-and-accuracy-S5.mp4', OUT / 'anim' / '07-S5.mp4')
    for k in 'abcd':
        src = ANIM / f'S4{k}.mp4'
        if src.exists():
            shutil.copy(src, OUT / 'anim' / f'06-S4{k}.mp4')
        else:
            print('missing S4' + k)


@job
def part7():
    for lv in [3, 2, 1, 0]:
        encode(P7 / f'p7-shade-{lv}', f'p7-shade-{lv}', fps=30)
    encode(P7 / 'p7-sweep', 'p7-sweep', fps=30)
    ref = panes(frames(P7 / 'p7-step-ref')[0])[1].convert('RGB')
    for n in ['6', '3', '0.75', 'ref']:
        im = panes(frames(P7 / f'p7-step-{n}')[0])[1].convert('RGB')
        im.save(OUT / 'stills' / f'p7-step-{n}.png')
        if n != 'ref':
            differs(im, ref).save(OUT / 'stills' / f'p7-diff-{n}.png')


@job
def stills():
    for s in ['p2-planes-9', 'p2-planes-3', 'p2-planes-b']:
        still(FILM / s, s)
    if frames(FILM / 'p6-count-off') and frames(FILM / 'p6-count-on'):
        off, on = counts('p6-count-off'), counts('p6-count-on')
        top = float(off.max())
        heat(off, top).save(OUT / 'stills' / 'p6-count-off.png')
        heat(on, top).save(OUT / 'stills' / 'p6-count-on.png')
        print('counts: mean off', off[off > 0].mean().round(1), 'on', on[on > 0].mean().round(1))


@job
def footage():
    for shot in ['f-open', 'p2-preop', 'p2-shift', 'p2-points', 'p5-spread', 'p5-omit', 'p5-scrub', 'p6-off', 'p6-on',
                 'p8-hidden', 'p8-stage-before', 'p8-stage-after', 'p8-diff', 'p8-arrows-off', 'p8-arrows-on', 'p8-all',
                 'p11-end']:
        out = OUT / 'footage' / f'{shot}.mp4'
        d = FILM / shot
        if out.exists() and out.stat().st_mtime > max((f.stat().st_mtime for f in frames(d)), default=0):
            continue
        encode(d, shot)
    if frames(FILM / 'p8-pair'):
        encode(FILM / 'p8-pair', 'p8-pair-both', crop='all', size=1800)


if __name__ == '__main__':
    for d in ['footage', 'stills', 'anim']:
        (OUT / d).mkdir(parents=True, exist_ok=True)
    for name in sys.argv[1:] or JOBS:
        JOBS[name]()
