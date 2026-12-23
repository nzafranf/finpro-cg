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


def speaker(draw, who=SPEAKER):
    text(draw, (48, H - 40), who, 24, QUIET, 'ls')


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
            speaker(d, who if isinstance(who, str) else SPEAKER)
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


# --------------------------------------------------------------------- part 3

def part3():
    """Sean's part 3 is all animation: the four Manim clips S1a-S1d joined, with the kit's silent track.
    Render them first: manim -r 1920,1080 --fps 30 video/anim/shots.py S1a S1b S1c S1d,
    copied to out/03-drawing-a-volume-S1a.mp4 and so on."""
    clip = Clip('03-drawing-a-volume-sean')
    for k in 'abcd':
        path = OUT / f'03-drawing-a-volume-S1{k}.mp4'
        if not path.exists():
            raise SystemExit(f'{path.name} not found. Render it with Manim first (see part3).')
        for img in movie(path):
            clip.add(img)
    clip.close()


SEAN = 'Sean Marcello Maheron'


def movie(path):
    """Frames of an MP4 that is already 1920x1080 at 30 fps (the Manim clips in video/anim)."""
    proc = subprocess.Popen([ffmpeg(), '-loglevel', 'error', '-i', str(path), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
                            stdout=subprocess.PIPE)
    while chunk := proc.stdout.read(W * H * 3):
        if len(chunk) == W * H * 3:
            yield np.frombuffer(chunk, np.uint8).reshape(H, W, 3)
    proc.wait()


def differs(img, ref, levels=8):
    """The study's test (check-accuracy.mjs): a pixel differs when any channel is off by `levels` or more.
    White where it differs, the reference dimmed elsewhere."""
    off = (np.abs(img.astype(np.int16) - ref.astype(np.int16)).max(axis=2) >= levels)
    out = fade(ref, 0.22)
    out[off] = 255
    return out


def half_up(x, places=1):
    """Round as make_figures.py and Table 3 do (58.25 -> 58.3, 47.4499999 -> 47.5), ignoring float noise."""
    return f'{np.floor(x * 10 ** places + .5 + 1e-6) / 10 ** places:.{places}f}'


def part7():
    """Sean's part (part-c-script.md): S5 (Manim, 0:00-0:20) if rendered, then 0:20-1:15 from the viewer."""
    clip = Clip('07-light-and-accuracy-sean')
    s5 = OUT / '07-light-and-accuracy-S5.mp4'          # manim -r 1920,1080 --fps 30 video/anim/shots.py S5
    if s5.exists():
        for img in movie(s5):
            clip.add(img)
    else:
        print(f'{s5.name} not found: the clip starts at 0:20 of the part')
        clip.hold(np.full((H, W, 3), GROUND, np.uint8), 0.5)
    acc = json.loads((HERE.parent / 'accuracy.json').read_text())
    times = json.loads((HERE.parent / 'accuracy-times.json').read_text())

    # 0:20-0:35 light added one term at a time; each pane joins about 3 s after the last.
    s, gap = 440, 24
    xs = [((W - 4 * s - 3 * gap) // 2 + k * (s + gap), s) for k in range(4)]
    y, starts = 290, [0.3, 3.3, 6.3, 9.3]
    layers = ['Unlit', '+ diffuse light', '+ highlight', '+ shadows']
    below = ['', '', '', '6 samples toward the light\nstrongest shadow kept']

    def shade_layer(t):
        n = sum(t >= a for a in starts)
        return labelled(layers[:n], xs[:n], y, s, below=below[:n], who=SEAN)()
    shade_layer.key = lambda t: sum(t >= a for a in starts)

    def shade_panes(i, t):
        out = []
        for k, ((x, _), sh) in enumerate(zip(xs, [3, 2, 1, 0])):
            a = min(1.0, (t - starts[k]) / 0.5)
            if a > 0:
                out.append((fade(pane(f'p7-shade-{sh}', i, 1), a), x, y))
        return out
    segment(clip, 15, shade_layer, shade_panes)

    # 0:35-0:55 step size: renders, then where each differs from the 0.05 mm reference.
    s, gap = 400, 40
    xs = [((W - 4 * s - 3 * gap) // 2 + k * (s + gap), s) for k in range(4)]
    y1, y2 = 70, 520
    ref = pane('p7-step-ref', 0, 1)
    shots = ['6', '3', '0.75']
    renders = [pane(f'p7-step-{k}', 0, 1) for k in shots] + [ref]
    maps = [differs(r, ref) for r in renders[:3]]
    share = {f'{r["step"]:g}': r['visiblePercent'] for r in acc['steps']}
    lines = [f'{half_up(share[k], 1 if share[k] >= 1 else 2)}% of surface pixels differ' for k in shots]
    ref_label = f'{acc["reference"]["step"]:g} mm · reference'
    labels = ['6 mm', '3 mm', '0.75 mm · standard', ref_label]

    def step_layer(t):
        img = labelled(labels, xs, y1, s, who=SEAN)()
        if t >= 5:
            d = ImageDraw.Draw(img)
            for line, (x, w) in zip(lines, xs):
                text(d, (x + w / 2, y2 + s + 46), line, 26)
            x, w = xs[3]
            text(d, (x + w / 2, y2 + s / 2 - 20), 'white: differs from', 26)
            text(d, (x + w / 2, y2 + s / 2 + 16), 'the reference by 8+ levels', 26)
            text(d, (x + w / 2, y2 + s / 2 + 60), f'{acc["views"]} views · software rendering', 22, QUIET)
        return img
    step_layer.key = lambda t: t >= 5

    def step_panes(i, t):
        out = [(r, x, y1) for r, (x, _) in zip(renders, xs)]
        a = min(1.0, (t - 5) / 0.6)
        if a > 0:
            out += [(fade(m, a), x, y2) for m, (x, _) in zip(maps, xs)]
        return out
    segment(clip, 20, step_layer, step_panes)

    # 0:55-1:07 the Ray step menu from 6 mm down to 0.1875 mm, 2 s each (same order as capture_video.mjs).
    big = 880
    x0, y0 = (W - big) // 2, 84
    steps = ['6', '3', '1.5', '0.75', '0.375', '0.1875']

    def sweep_layer(t):
        k = min(5, int(t // 2))
        return labelled([f'Ray step {steps[k]} mm'], [(x0, big)], y0, big, who=SEAN)()
    sweep_layer.key = lambda t: min(5, int(t // 2))
    segment(clip, 12, sweep_layer, lambda i, t: [(pane('p7-sweep', i, 1), x0, y0)], fade_out=0.3)

    # 1:07-1:15 what it costs, from check-accuracy.mjs --time and the error study.
    med = {(r['name'], r['skip']): r['median'] for r in times['times'] if r['group'] == 'step'}
    gpu = re.search(r'(AMD Radeon[^(,]*|NVIDIA [^(,]*|Intel[^(,]*)', times['renderer'].replace('(TM)', ''))
    gpu = gpu.group(1).strip() if gpu else 'GPU'
    rows = [('0.75 mm', 'original renderer', med[('0.75', False)], share['0.75'], QUIET),
            ('0.75 mm', 'with empty-space skipping', med[('0.75', True)], share['0.75'], INK),
            ('0.1875 mm', 'with empty-space skipping', med[('0.1875', True)], share['0.1875'], TEAL)]
    table = canvas()
    d = ImageDraw.Draw(table)
    cols = [380, 700, 1250, 1580]
    top = 330
    for x, h in zip(cols, ['Ray step', 'Renderer', 'Time per frame', 'Pixels that differ']):
        text(d, (x, top), h, 26, QUIET, 'ms')
    d.line((260, top + 24, W - 260, top + 24), fill=(60, 66, 78), width=2)
    for k, (step, how, ms, pct, colour) in enumerate(rows):
        yy = top + 110 + 100 * k
        for x, v in zip(cols, [step, how, f'{half_up(ms)} ms', f'{half_up(pct, 2)}%']):
            text(d, (x, yy), v, 36, colour, 'ms')
    text(d, (W / 2, top + 470), f'Times: median, both 640 px panes, one view, {gpu} (Sean\'s laptop)', 24, QUIET)
    text(d, (W / 2, top + 510), f'Errors: mean of {acc["views"]} views, software rendering', 24, QUIET)
    speaker(d, SEAN)
    table = np.asarray(table)
    n = round(8 * FPS)
    for i in range(n):
        t = i / FPS
        a = min(1.0, (t + 1 / FPS) / 0.4, (8 - t) / 0.8)
        clip.add(fade(table, a))
    clip.hold(np.full((H, W, 3), GROUND, np.uint8), 0.5)
    clip.close()


# --------------------------------------------------------------------- part 6

ZAFRAN = 'Naufal Zafran Fadil'
S4 = ['S4a', 'S4b', 'S4c', 'S4d']          # manim -r 1920,1080 --fps 30 video/anim/skipping.py S4a S4b S4c S4d
S4_SECONDS = [17, 21, 12, 18]


def counts(shot):
    """Samples per pixel in the warped pane: the shader writes them as red*256 + green (checkPoint 2)."""
    a = pane(shot, 0, 1).astype(np.int32)
    return a[..., 0] * 256 + a[..., 1]


def heat(v, top):
    """Square-root colour scale from the ground colour to white through the kit's blue, as in Figure 6."""
    stops = np.array([GROUND, (40, 84, 150), (110, 170, 240), (240, 246, 255)], np.float32)
    x = np.sqrt(np.clip(v / top, 0, 1)) * (len(stops) - 1)
    k = np.minimum(x.astype(int), len(stops) - 2)
    f = (x - k)[..., None]
    return (stops[k] * (1 - f) + stops[k + 1] * f).astype(np.uint8)


def part6():
    """Zafran's part (part-b-script.md): S4 (Manim, 0:00-1:08) if rendered, then 1:08-1:30 from the viewer."""
    clip = Clip('06-skipping-empty-space-zafran')
    for name, seconds in zip(S4, S4_SECONDS):
        path = OUT / f'06-skipping-{name}.mp4'
        if path.exists():
            for img in movie(path):
                clip.add(img)
        else:
            print(f'{path.name} not found: holding a card for {seconds} s')
            card = canvas()
            text(ImageDraw.Draw(card), (W / 2, H / 2), f'Animation {name}', 40, QUIET)
            clip.hold(np.asarray(card), seconds)

    # 1:08-1:16 the viewer with skipping off and on: the same picture.
    size, gap = 800, 60
    xs = [((W - 2 * size - gap) // 2 + k * (size + gap), size) for k in range(2)]
    y = 110
    n = min(count('p6-off'), count('p6-on'))
    worst = max(int(np.abs(pane('p6-off', i, 1).astype(np.int16) - pane('p6-on', i, 1)).max()) for i in range(n))
    same = 'identical, pixel for pixel' if worst == 0 else f'largest difference {worst} of 255'
    segment(clip, 8, labelled(['Skipping off', 'Skipping on'], xs, y, size, below=['', same], who=ZAFRAN),
            lambda i, t: [(pane(s, min(i, n - 1), 1), x, y) for s, (x, _) in zip(('p6-off', 'p6-on'), xs)])

    # 1:16-1:23 where the samples go, this view.
    size = 640
    xs = [((W - 2 * size - gap) // 2 + k * (size + gap), size) for k in range(2)]
    y = 150
    plain, skip = counts('p6-count-off'), counts('p6-count-on')
    top = max(int(plain.max()), 1)
    maps = [heat(plain, top), heat(skip, top)]
    below = [f'mean {plain.mean():.1f} per pixel', f'mean {skip.mean():.1f} per pixel']

    def count_layer(_t=None):
        img = labelled(['Samples per pixel · all', 'Samples per pixel · skipping'], xs, y, size,
                       below=below, who=ZAFRAN)()
        d = ImageDraw.Draw(img)
        text(d, (W / 2, y + size + 130), 'This view only. The cut face needs no samples.', 22, QUIET)
        return img
    segment(clip, 7, count_layer, lambda i, t: [(m, x, y) for m, (x, _) in zip(maps, xs)])

    # 1:23-1:30 the numbers, read from the saved results.
    acc = json.loads((HERE.parent / 'accuracy.json').read_text())
    times = json.loads((HERE.parent / 'accuracy-times.json').read_text())
    skipping = json.loads((HERE.parent / 'skipping.json').read_text())
    std = next(r for r in acc['steps'] if r['step'] == .75)
    med = {(r['name'], r['skip']): r['median'] for r in times['times'] if r['group'] == 'step'}
    exaggerated = next(c['warped'] for c in skipping['control'] if c['gain'] == 4)
    views = skipping['views'] + exaggerated
    rows = [('Samples per pixel', f'{std["samples"]:.1f}', f'{std["skipSamples"]:.1f}', f'mean of {acc["views"]} views'),
            ('Time per frame', f'{half_up(med[("0.75", False)])} ms',
             f'{half_up(med[("0.75", True)])} ms', "one view, Sean's laptop"),
            ('Images changed', '', f'0 of {views:,}', 'software rendering')]
    assert skipping['differing'] == 0
    table = canvas()
    d = ImageDraw.Draw(table)
    cols, top = [520, 980, 1300, 1620], 330
    for x, h in zip(cols, ['', 'Without skipping', 'With skipping', '']):
        text(d, (x, top), h, 26, QUIET)
    d.line((260, top + 24, W - 260, top + 24), fill=(60, 66, 78), width=2)
    for k, (name, a, b, note) in enumerate(rows):
        yy = top + 110 + 100 * k
        text(d, (cols[0], yy), name, 36, INK)
        text(d, (cols[1], yy), a, 36, QUIET)
        text(d, (cols[2], yy), b, 36, TEAL)
        text(d, (cols[3], yy), note, 22, QUIET)
    speaker(d, ZAFRAN)
    table = np.asarray(table)
    n = round(7 * FPS)
    for i in range(n):
        t = i / FPS
        a = min(1.0, (t + 1 / FPS) / .4, (7 - t) / .8)
        clip.add(fade(table, a) if a < 1 else table)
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


CLIPS = {'title': title, 'part2': part2, 'part3': part3, 'part6': part6, 'part7': part7, 'part8': part8, 'cards': cards}

if __name__ == '__main__':
    for name in sys.argv[1:] or CLIPS:
        CLIPS[name]()
