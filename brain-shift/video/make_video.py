"""Builds the video clips from the frames that capture_video.mjs rendered.

    node video/capture_video.mjs
    python -B video/make_video.py [clip ...]     writes video/out/<clip>.mp4

Layout follows the NeRF video (Mildenhall et al. 2020) that our lecturer gave as the example:
a white title card with a strip of results, then plain pictures on a dark ground with a short
label above each pane and, where needed, a short line below. Every pane is a frame from our
viewer. Only labels, legends and fades are added here.

The clips are silent. Each member records their own voice-over (video-plan.md), and the
audio track here is silence at 48 kHz so the parts can be joined without re-encoding.
"""
import json
import re
import subprocess
import sys
from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
FRAMES = HERE / 'frames'
OUT = HERE / 'out'
W, H, FPS = 1920, 1080, 30
GROUND = (7, 10, 17)              # the viewer's own background, so panes have no visible edge
INK = (214, 218, 226)             # labels on the dark ground
QUIET = (128, 134, 146)           # secondary lines
TEAL, AMBER, VIOLET = (51, 230, 204), (255, 176, 51), (168, 133, 245)   # compare-shader.js colours
FONT = 'C:/Windows/Fonts/segoeui.ttf'
FONT_LIGHT = 'C:/Windows/Fonts/segoeuil.ttf'
SPEAKER = 'Ganesha Taqwa'


def ffmpeg():
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except ImportError:
        return 'ffmpeg'


@lru_cache(None)
def font(size, light=False):
    for path in ([FONT_LIGHT] if light else []) + [FONT, 'DejaVuSans.ttf']:
        try:
            return ImageFont.truetype(path, size)
        except OSError:
            continue
    return ImageFont.load_default()


@lru_cache(None)
def frame(shot, i):
    files = sorted((FRAMES / shot).glob('*.png'))
    if not files:
        raise SystemExit(f'No frames for {shot}. Run: node video/capture_video.mjs {shot}')
    return np.asarray(Image.open(files[min(i, len(files) - 1)]).convert('RGB'))


def count(shot):
    return len(list((FRAMES / shot).glob('*.png')))


def pane(shot, i, k):
    """Pane k of frame i. The viewer draws its panes side by side, each square."""
    img = frame(shot, i)
    s = img.shape[0]
    out = img[:, k * s:(k + 1) * s].copy()
    out[:, 0] = out[:, 1]            # the viewer draws a 1 px divider at the left of each pane
    return out


def ease(x):
    x = min(1.0, max(0.0, x))
    return 0.5 - 0.5 * np.cos(np.pi * x)


def text(draw, xy, s, size, fill=INK, anchor='ms', light=False):
    draw.text(xy, s, font=font(size, light), fill=fill, anchor=anchor)


def chip_legend(draw, cx, y, items, size=24):
    """A row of colour chips with labels, centred on cx."""
    f = font(size)
    widths = [26 + 10 + draw.textlength(label, font=f) for _, label in items]
    gap = 44
    x = cx - (sum(widths) + gap * (len(items) - 1)) / 2
    for (colour, label), w in zip(items, widths):
        draw.rounded_rectangle((x, y - 17, x + 26, y + 3), 3, fill=colour)
        draw.text((x + 36, y), label, font=f, fill=INK, anchor='ls')
        x += w + gap


class Clip:
    """Collects frames and pipes them to ffmpeg as H.264 with a silent 48 kHz track."""

    def __init__(self, name):
        OUT.mkdir(exist_ok=True)
        self.path = OUT / f'{name}.mp4'
        self.frames = 0
        self.proc = subprocess.Popen(
            [ffmpeg(), '-y', '-loglevel', 'error',
             '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
             '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo',
             '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p',
             '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart', str(self.path)],
            stdin=subprocess.PIPE)

    def add(self, img):
        self.proc.stdin.write(np.ascontiguousarray(img, dtype=np.uint8).tobytes())
        self.frames += 1

    def hold(self, img, seconds):
        for _ in range(round(seconds * FPS)):
            self.add(img)

    def close(self):
        self.proc.stdin.close()
        if self.proc.wait():
            raise SystemExit('ffmpeg failed')
        print(f'{self.path.name}: {self.frames / FPS:.1f} s')


def canvas(ground=GROUND):
    return Image.new('RGB', (W, H), ground)


def speaker(draw):
    text(draw, (48, H - 40), SPEAKER, 24, QUIET, 'ls')


def fade(img, a, ground=GROUND):
    """Mix towards the ground colour; a=1 is the full picture."""
    g = np.array(ground, np.float32)
    return (g + (img.astype(np.float32) - g) * a).astype(np.uint8)


def segment(clip, seconds, layer, panes, fade_in=0.4, fade_out=0.4, ground=GROUND):
    """layer(t) -> PIL image with labels; panes(i, t) -> list of (array, x, y)."""
    n = round(seconds * FPS)
    cache = {}
    for i in range(n):
        t = i / FPS
        key = layer.key(t) if hasattr(layer, 'key') else None
        if key not in cache:
            cache.clear()
            cache[key] = np.asarray(layer(t))
        img = cache[key].copy()
        for arr, x, y in panes(i, t):
            img[y:y + arr.shape[0], x:x + arr.shape[1]] = arr
        a = min(1.0, (t + 1 / FPS) / fade_in if fade_in else 1, (seconds - t) / fade_out if fade_out else 1)
        clip.add(fade(img, a, ground) if a < 1 else img)


def labelled(labels, xs, y, size, below=(), legend=None, legend_y=None, who=True):
    """A static layer: labels centred above panes, optional lines below and a legend."""
    def build(_t=None):
        img = canvas()
        d = ImageDraw.Draw(img)
        for s, (x, w) in zip(labels, xs):
            if s:
                text(d, (x + w / 2, y - 18), s, 30)
        for s, (x, w) in zip(below, xs):
            if s:
                for k, line in enumerate(s.split('\n')):
                    text(d, (x + w / 2, y + size + 46 + 34 * k), line, 26 if k == 0 else 22, INK if k == 0 else QUIET)
        if legend:
            chip_legend(d, W / 2, legend_y, legend)
        if who:
            speaker(d)
        return img
    return build


def warp_label(t):
    return 'Preoperative MRI' if t <= 0 else 'Warped MRI · estimate' if t >= 1 else 'Interpolated MRI'


def capture_ease(i, start, length):
    """The warp amount capture_video.mjs used for frame i (same formula)."""
    return float(ease((i - start * FPS) / (length * FPS)))


# --------------------------------------------------------------------- title and section cards

def title_card(clip, seconds=9.0):
    """White card with the title and a strip of renders scrolling left, as in the NeRF video."""
    base = Image.new('RGB', (W, H), (255, 255, 255))
    d = ImageDraw.Draw(base)
    text(d, (W / 2, 250), 'Rendering Brain Shift from Sparse Landmarks', 58, (24, 24, 28))
    text(d, (W / 2, 322), 'Interactive MRI Cutaways for RESECT Case 1', 40, (60, 60, 66), light=True)
    # Names as the report spells them, without the student numbers.
    names = re.findall(r'\\author\{([^}-]+?)\s*-', (HERE.parent / 'report.tex').read_text('utf-8'))
    step = W / (len(names) + 1)
    for k, name in enumerate(names):
        text(d, (step * (k + 1), 410), name, 26, (40, 40, 46))
    text(d, (W / 2, 452), 'Universitas Indonesia · CSCE604029 Computer Graphics', 22, (120, 120, 128))
    tiles = []
    for i in range(count('title-strip')):
        img = frame('title-strip', i)
        s = img.shape[0]
        tiles.append(np.asarray(Image.fromarray(img[:, s:2 * s]).resize((330, 330), Image.LANCZOS)))
    strip = np.concatenate([np.pad(t, ((0, 0), (0, 14), (0, 0)), constant_values=255) for t in tiles * 3], axis=1)
    base = np.asarray(base)
    n = round(seconds * FPS)
    for i in range(n):
        t = i / FPS
        img = base.copy()
        off = int(40 + 70 * t)                       # pixels per second, slow
        img[560:890] = strip[:, off:off + W]
        a = min(1.0, (t + 1 / FPS) / 0.6, (seconds - t) / 0.8)
        clip.add(fade(img, a, (255, 255, 255)) if a < 1 else img)
    # Cross to the dark ground for what follows.
    for i in range(12):
        clip.add(np.full((H, W, 3), np.array((255, 255, 255)) + (np.array(GROUND) - 255) * (i + 1) / 12, np.uint8))


def section_card(clip, title, seconds=2.5):
    img = canvas()
    d = ImageDraw.Draw(img)
    text(d, (W / 2, H / 2 + 14), title, 40)
    arr = np.asarray(img)
    n = round(seconds * FPS)
    for i in range(n):
        t = i / FPS
        a = min(1.0, (t + 1 / FPS) / 0.5, (seconds - t) / 0.5)
        clip.add(fade(arr, a))


# --------------------------------------------------------------------- part 2

def part2():
    clip = Clip('02-problem-and-data-ganesha')
    clip.hold(np.full((H, W, 3), GROUND, np.uint8), 0.5)
    big, x0, y0 = 960, (W - 960) // 2, 72

    # 0:00-0:10 the scan made before surgery.
    segment(clip, 10, labelled(['Preoperative MRI'], [(x0, big)], y0, big),
            lambda i, t: [(pane('p2-preop', i, 1), x0, y0)], fade_in=0.6)

    # 0:10-0:22 the brain moves: our estimate, played from 0 to 100%.
    def shift_layer(t):
        i = min(round(t * FPS), count('p2-shift') - 1)
        return labelled([warp_label(capture_ease(i, 1.5, 8))], [(x0, big)], y0, big)()
    shift_layer.key = lambda t: warp_label(capture_ease(min(round(t * FPS), count('p2-shift') - 1), 1.5, 8))
    segment(clip, 12, shift_layer, lambda i, t: [(pane('p2-shift', i, 1), x0, y0)])

    # 0:22-0:46 the matched points: MRI, warped MRI and ultrasound in one oblique plane.
    pairs = json.loads((HERE / 'pairs.json').read_text())
    s, gap = 600, 24
    xs = [((W - 3 * s - 2 * gap) // 2 + k * (s + gap), s) for k in range(3)]
    y = 200
    for shot, stage, pair in [('p2-planes-9', 'after', 9), ('p2-planes-3', 'after', 3), ('p2-planes-b', 'before', 6)]:
        mm = pairs['mm'][stage][pair - 1]
        n = pairs[stage]
        line = f'{"After" if stage == "after" else "Before"} resection · pair {pair} of {n} · {mm:.1f} mm apart'
        layer = labelled(['Preoperative MRI', 'Warped MRI · estimate', 'Intraoperative ultrasound'], xs, y, s,
                         below=['', line, ''],
                         legend=[(AMBER, 'point marked in the MRI'), (TEAL, 'same point in the ultrasound')],
                         legend_y=y + s + 150)
        segment(clip, 8, layer, lambda i, t, shot=shot: [(pane(shot, 0, k), x, y) for k, (x, _) in enumerate(xs)])

    # 0:46-0:58 back in 3D: one pair on the cutaway, which passes through it.
    segment(clip, 12, labelled([f'Landmark pair 9 of {pairs["after"]}, on the cutaway'], [(x0, big)], y0, big,
                               legend=[(AMBER, 'MRI point'), (TEAL, 'ultrasound point')], legend_y=H - 20),
            lambda i, t: [(pane('p2-points', i, 1), x0, y0)], fade_out=0.8)
    clip.hold(np.full((H, W, 3), GROUND, np.uint8), 0.5)
    clip.close()


# --------------------------------------------------------------------- part 8

def part8():
    clip = Clip('08-seeing-the-difference-ganesha')
    clip.hold(np.full((H, W, 3), GROUND, np.uint8), 0.5)
    summary = {(r['stage'], r['cut']): r for r in json.loads((HERE.parent / 'compare.json').read_text())['summary']}
    two, gap2 = 880, 40
    xs2 = [((W - 2 * two - gap2) // 2 + k * (two + gap2), two) for k in range(2)]
    y2 = 84
    three, gap3 = 600, 24
    xs3 = [((W - 3 * three - 2 * gap3) // 2 + k * (three + gap3), three) for k in range(3)]
    y3 = 210
    hidden_legend = [(TEAL, 'moved, picture changes'), (AMBER, 'moved ≥ 1 mm, picture changes < 8 levels'),
                     (VIOLET, 'picture changes, tissue does not')]

    # 0:00-0:14 the usual view: two panes side by side, warp from 0 to 100%.
    def pair_layer(t):
        i = min(round(t * FPS), count('p8-pair') - 1)
        return labelled(['Preoperative MRI', warp_label(capture_ease(i, 2, 9))], xs2, y2, two)()
    pair_layer.key = lambda t: warp_label(capture_ease(min(round(t * FPS), count('p8-pair') - 1), 2, 9))
    segment(clip, 13.5, pair_layer, lambda i, t: [(pane('p8-pair', i, k), x, y2) for k, (x, _) in enumerate(xs2)],
            fade_in=0.6)

    # 0:14-0:34 a third pane: where the tissue moved but the picture hardly changed.
    segment(clip, 20, labelled(['Preoperative MRI', 'Warped MRI · estimate', 'Hidden motion'], xs3, y3, three,
                               legend=hidden_legend, legend_y=y3 + three + 110),
            lambda i, t: [(pane('p8-hidden', i, k), x, y3) for k, (x, _) in enumerate(xs3)])

    # 0:34-0:50 the share below the limits, before and after resection.
    lines = []
    for stage in ('before', 'after'):
        r = summary[(stage, 0)]
        lines.append(f'{r["hidden % of moved"]:.0f}% of moved pixels below the limit\n'
                     f'{r["views"]} views · cut at the landmark plane')
    segment(clip, 16, labelled(['Before resection', 'After resection'], xs2, y2 + 10, two - 140, below=lines),
            lambda i, t: [(np.asarray(Image.fromarray(pane(f'p8-stage-{s}', i, 2)).resize((two - 140, two - 140), Image.LANCZOS)),
                           x + 70, y2 + 10) for s, (x, _) in zip(('before', 'after'), xs2)])

    # 0:50-0:57 the plain image difference.
    segment(clip, 7, labelled(['Preoperative MRI', 'Warped MRI · estimate', 'Image difference'], xs3, y3, three,
                              below=['', '', 'brightness change between the two pictures']),
            lambda i, t: [(pane('p8-diff', i, k), x, y3) for k, (x, _) in enumerate(xs3)])

    # 0:57-1:08 arrows, with and without the depth test.
    b = summary[('after', 0)]
    hidden_share = 1 - b['arrow pixels per view'] / b['… without depth test']
    segment(clip, 11, labelled(['Depth test off', 'Depth test on'], xs2, y2, two - 140,
                               below=['', f'{hidden_share:.0%} of arrow pixels hidden behind the surface'],
                               legend=[(AMBER, 'where the tissue was'), (TEAL, 'where it is now')], legend_y=H - 40),
            lambda i, t: [(np.asarray(Image.fromarray(pane(f'p8-arrows-{s}', i, 1)).resize((two - 140, two - 140), Image.LANCZOS)),
                           x + 70, y2) for s, (x, _) in zip(('off', 'on'), xs2)])

    # 1:08-1:15 everything together.
    segment(clip, 7, labelled(['Preoperative MRI', 'Warped MRI · estimate', 'Hidden motion and arrows'], xs3, y3, three,
                              legend=hidden_legend, legend_y=y3 + three + 110),
            lambda i, t: [(pane('p8-all', i, k), x, y3) for k, (x, _) in enumerate(xs3)], fade_out=0.8)
    clip.hold(np.full((H, W, 3), GROUND, np.uint8), 0.5)
    clip.close()


# --------------------------------------------------------------------- shared pieces

def title():
    clip = Clip('00-title')
    title_card(clip)
    clip.close()


SECTIONS = ['Problem and data', 'Drawing a volume', 'Warping it', 'How much does one landmark change the fit?',
            'Skipping empty space', 'Light and accuracy', 'Seeing the difference', 'Live demo',
            'Results and comparisons', 'Limits and conclusion']


def cards():
    for k, name in enumerate(SECTIONS, start=2):
        clip = Clip(f'card-{k:02d}')
        section_card(clip, name)
        clip.close()


CLIPS = {'title': title, 'part2': part2, 'part8': part8, 'cards': cards}

if __name__ == '__main__':
    for name in sys.argv[1:] or CLIPS:
        CLIPS[name]()
