"""Prepares the media for the HyperFrames cut in brag-output/composition/assets/.

    node video/capture_video.mjs            # render panes
    node video/capture_ui.mjs ...           # the page at phone and laptop size (see README)
    python -B video/hf_assets.py            # encode clips, diagrams and stills

Each clip is one pane of a viewer render or one recording of the page, encoded as muted H.264.
The diagrams are drawn without labels; the composition sets its own type over them.
"""
import json
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import make_video as mv  # noqa: E402

ASSETS = HERE.parent / 'brag-output' / 'composition' / 'assets'
CLIPS, STILLS = ASSETS / 'clips', ASSETS / 'stills'
FF = mv.ffmpeg()


def encode(shot, pane=None, name=None, scale=None):
    """One pane (or the whole frame) of a frame sequence as an MP4."""
    src = mv.FRAMES / shot
    first = Image.open(next(iter(sorted(src.glob('*.png')))))
    h = first.height
    filters = []
    if pane is not None:
        # Skip the viewer's 1 px divider at the left of each pane.
        filters.append(f'crop={h - 2}:{h}:{pane * h + 2}:0,scale={h}:{h}')
    if scale:
        filters.append(f'scale={scale}:flags=lanczos')
    out = CLIPS / f'{name or shot}.mp4'
    cmd = [FF, '-y', '-loglevel', 'error', '-framerate', '30', '-i', str(src / '%05d.png')]
    if filters:
        cmd += ['-vf', ','.join(filters)]
    cmd += ['-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p', '-an',
            '-movflags', '+faststart', str(out)]
    subprocess.run(cmd, check=True)
    return out


class FileClip(mv.Clip):
    """A make_video.Clip that writes into assets/clips without the silent track."""

    def __init__(self, name):
        self.path = CLIPS / f'{name}.mp4'
        self.frames = 0
        self.proc = subprocess.Popen(
            [FF, '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{mv.W}x{mv.H}',
             '-r', str(mv.FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', '16',
             '-pix_fmt', 'yuv420p', '-an', '-movflags', '+faststart', str(self.path)], stdin=subprocess.PIPE)


def diagrams(which):
    import diagrams as dg
    dg.CLEAN[0] = True
    jobs = {'d-ray': dg.part3_drawing_a_volume, 'd-warp': dg.part4_warping,
            'd-skip': dg.part6_skipping, 'd-normal': dg.part7_normal}
    for name in which:
        clip = FileClip(name)
        jobs[name](clip, None)
        clip.close()


def stills():
    """Plane triplets, samples-per-pixel maps and the ray-step images with their difference maps."""
    STILLS.mkdir(parents=True, exist_ok=True)
    for shot in ('p2-planes-9', 'p2-planes-3', 'p2-planes-b'):
        img = np.asarray(Image.open(mv.FRAMES / shot / '00000.png').convert('RGB'))
        s = img.shape[0]
        for k in range(3):
            pane = img[:, k * s:(k + 1) * s].copy()
            pane[:, 0] = pane[:, 1]
            Image.fromarray(pane).save(STILLS / f'{shot}-{k}.png')
    raw = HERE.parent / 'figures' / 'raw'
    smp = json.loads((raw / 'samples.json').read_text())
    size = smp['size']
    for key in ('plain', 'skip'):
        v = np.sqrt(np.clip(np.asarray(smp[key], np.float32).reshape(size, size) / 200, 0, 1))[..., None]
        lo, mid, hi = np.array(mv.GROUND, np.float32), np.array(mv.TEAL, np.float32) * .75, np.array((214, 236, 232), np.float32)
        rgb = np.where(v < .5, lo + (mid - lo) * v * 2, mid + (hi - mid) * (v * 2 - 1))
        Image.fromarray(rgb.astype(np.uint8)).resize((720, 720), Image.LANCZOS).save(STILLS / f'samples-{key}.png')
    ref = np.asarray(Image.open(raw / 'reference.png').convert('RGB')).astype(int)
    for name in ('step6', 'step3', 'step0.75', 'reference'):
        img = np.asarray(Image.open(raw / f'{name}.png').convert('RGB'))
        Image.fromarray(img).save(STILLS / f'{name}.png')
        if name != 'reference':
            diff = np.abs(img.astype(int) - ref).max(axis=2) >= 8
            m = np.where(diff[..., None], np.array((240, 240, 240)), img * .18 + np.array(mv.GROUND) * .82)
            Image.fromarray(m.astype(np.uint8)).save(STILLS / f'{name}-diff.png')


PANES = [  # (shot, pane, name, scale)
    ('p1-open', 1, 'open', None), ('p2-preop', 1, 'preop', None), ('p2-shift', 1, 'shift', None),
    ('p2-points', 1, 'points', None),
    ('p5-spread', 0, 'spread-0', '760:760'), ('p5-spread', 1, 'spread-1', '760:760'),
    ('p5-effect', 0, 'effect-0', '760:760'), ('p5-effect', 1, 'effect-1', '760:760'),
    ('p5-scrub', 0, 'scrub-0', '760:760'), ('p5-scrub', 1, 'scrub-1', '760:760'),
    *[(f'p7-shade-{k}', 1, f'shade-{k}', None) for k in range(4)],
    ('p8-pair', 0, 'pair-0', None), ('p8-pair', 1, 'pair-1', None),
    *[('p8-hidden', k, f'hidden-{k}', None) for k in range(3)],
    ('p8-stage-before', 2, 'stage-before', '760:760'), ('p8-stage-after', 2, 'stage-after', '760:760'),
    *[('p8-diff', k, f'diff-{k}', None) for k in range(3)],
    ('p8-arrows-off', 1, 'arrows-off', None), ('p8-arrows-on', 1, 'arrows-on', None),
    *[('p8-all', k, f'all-{k}', None) for k in range(3)],
    ('p10-before', 1, 'before', '760:760'), ('p10-after', 1, 'after', '760:760'),
    ('p10-tissue', 1, 'g-tissue', None), ('p10-motion', 1, 'g-motion', None), ('p10-sens', 1, 'g-sens', None),
    ('p10-hidden', 2, 'g-hidden', None), ('p11-wide', 1, 'wide', None),
]
UI = [('ui-phone', 'phone', '780:-2'), ('ui-phone-mri', 'phone-mri', '780:-2'),
      ('ui-laptop', 'laptop', '1600:-2'), ('ui-laptop-compare', 'laptop-compare', '1600:-2')]


def music():
    src = Path.home() / '.claude' / 'skills' / 'brag' / 'assets' / 'music' / 'happy-beats-business-moves-vol-11-by-ende-dot-app.mp3'
    (ASSETS / 'music').mkdir(parents=True, exist_ok=True)
    shutil.copy(src, ASSETS / 'music' / src.name)


if __name__ == '__main__':
    CLIPS.mkdir(parents=True, exist_ok=True)
    what = sys.argv[1:] or ['panes', 'ui', 'stills', 'music', 'diagrams']
    if 'panes' in what:
        for shot, pane, name, scale in PANES:
            encode(shot, pane, name, scale)
            print('clip', name)
    if 'ui' in what:
        for shot, name, scale in UI:
            encode(shot, None, name, scale)
            print('clip', name)
    if 'stills' in what:
        stills()
    if 'music' in what:
        music()
    if 'diagrams' in what:
        diagrams(['d-ray', 'd-warp', 'd-skip', 'd-normal'])
