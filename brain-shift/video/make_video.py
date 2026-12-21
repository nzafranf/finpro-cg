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

# Names as the report spells them, without the student numbers. Each part names its speaker.
NAMES = re.findall(r'\\author\{([^}-]+?)\s*-', (HERE.parent / 'report.tex').read_text('utf-8'))
WHO = {n.split()[0] if not n.startswith('Muhammad') else 'Aldo': n for n in NAMES}
WHO.update({n.split()[1]: n for n in NAMES if n.startswith('Naufal')})
SPEAKER = [WHO.get('Ganesha', '')]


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
def files(shot):
    found = sorted((FRAMES / shot).glob('*.png'))
    if not found:
        raise SystemExit(f'No frames for {shot}. Run: node video/capture_video.mjs {shot}')
    return found


@lru_cache(16)
def frame(shot, i):
    f = files(shot)
    return np.asarray(Image.open(f[min(i, len(f) - 1)]).convert('RGB'))


def count(shot):
    return len(files(shot))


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


def speaker_tag(draw, who):
    box = draw.textbbox((48, H - 40), who, font=font(24), anchor='ls')
    draw.rounded_rectangle((box[0] - 10, box[1] - 7, box[2] + 10, box[3] + 7), 6, fill=GROUND)
    text(draw, (48, H - 40), who, 24, QUIET, 'ls')


def speaker(draw):
    if SPEAKER[0]:
        speaker_tag(draw, SPEAKER[0])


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
    SPEAKER[0] = WHO['Ganesha']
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
    SPEAKER[0] = WHO['Ganesha']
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

# --------------------------------------------------------------------- layout helpers

def row(n, size, gap):
    x0 = (W - n * size - (n - 1) * gap) // 2
    return [(x0 + k * (size + gap), size) for k in range(n)]


def resized(arr, size):
    if arr.shape[0] == size:
        return arr
    return np.asarray(Image.fromarray(arr).resize((size, size), Image.LANCZOS))


def silence(clip, seconds=0.5):
    clip.hold(np.full((H, W, 3), GROUND, np.uint8), seconds)


def table_slide(clip, seconds, title, header, rows, notes=(), best=None, widths=None):
    """A plain table: header in quiet ink, rows in ink, best cells in teal. best: set of (r, c)."""
    img = canvas()
    d = ImageDraw.Draw(img)
    text(d, (W / 2, 150), title, 34)
    widths = widths or [520] + [260] * (len(header) - 1)
    x0 = (W - sum(widths)) / 2
    xs = [x0 + sum(widths[:k]) for k in range(len(widths))]
    y = 260
    for k, h in enumerate(header):
        text(d, (xs[k] + (0 if k == 0 else widths[k] - 20), y), h, 24, QUIET, 'ls' if k == 0 else 'rs')
    d.line((x0, y + 18, x0 + sum(widths), y + 18), fill=(52, 58, 70), width=2)
    for r, cells in enumerate(rows):
        yy = y + 78 + r * 70
        for k, c in enumerate(cells):
            hot = best and (r, k) in best
            text(d, (xs[k] + (0 if k == 0 else widths[k] - 20), yy), c, 30 if k else 28,
                 TEAL if hot else INK, 'ls' if k == 0 else 'rs')
    for k, line in enumerate(notes):
        text(d, (W / 2, y + 78 + len(rows) * 70 + 50 + 36 * k), line, 22, QUIET)
    speaker(d)
    arr = np.asarray(img)
    n = round(seconds * FPS)
    for i in range(n):
        t = i / FPS
        a = min(1.0, (t + 1 / FPS) / .5, (seconds - t) / .5)
        clip.add(fade(arr, a))


def numbers_slide(clip, seconds, title, items, note=''):
    """Two or three large numbers side by side, each with a short line under it."""
    img = canvas()
    d = ImageDraw.Draw(img)
    text(d, (W / 2, 300), title, 34)
    step = W / (len(items) + 1)
    for k, (value, line, colour) in enumerate(items):
        x = step * (k + 1)
        text(d, (x, 560), value, 96, colour, light=True)
        text(d, (x, 630), line, 26)
    if note:
        text(d, (W / 2, 800), note, 22, QUIET)
    speaker(d)
    arr = np.asarray(img)
    n = round(seconds * FPS)
    for i in range(n):
        t = i / FPS
        clip.add(fade(arr, min(1.0, (t + 1 / FPS) / .5, (seconds - t) / .5)))


def sensitivity_means():
    s = json.loads((HERE.parent / 'sensitivity-results.json').read_text())
    out = {}
    for stage in ('before', 'after'):
        rows = s[stage]['rows']
        out[stage] = {k: float(np.mean([r[k] for r in rows])) for k in ('identity', 'translation', 'held')}
        out[stage]['n'] = len(rows)
    return out, s


# --------------------------------------------------------------------- part 1

def part1():
    SPEAKER[0] = WHO['Aldo']
    clip = Clip('01-opening-aldo')
    silence(clip)
    size = 960
    x0, y0 = (W - size) // 2, 72
    segment(clip, 28, labelled(['RESECT Case 1 · estimated brain shift after resection'], [(x0, size)], y0, size),
            lambda i, t: [(resized(pane('p1-open', i, 1), size), x0, y0)], fade_in=0.8, fade_out=0.8)
    silence(clip)
    clip.close()


# --------------------------------------------------------------------- parts 3 and 4, 6 and 7 (diagrams)

def part3():
    import diagrams
    SPEAKER[0] = WHO['Sean']
    clip = Clip('03-drawing-a-volume-sean')
    silence(clip)
    diagrams.part3_drawing_a_volume(clip, WHO['Sean'])
    silence(clip)
    clip.close()


def part4():
    import diagrams
    SPEAKER[0] = WHO['Aldo']
    clip = Clip('04-warping-it-aldo')
    silence(clip)
    diagrams.part4_warping(clip, WHO['Aldo'])
    silence(clip)
    clip.close()


def part5():
    SPEAKER[0] = WHO['Aldo']
    clip = Clip('05-landmark-sensitivity-aldo')
    silence(clip)
    means, s = sensitivity_means()
    n = means['after']['n']
    two, gap = 880, 40
    xs = row(2, two, gap)
    y = 84
    segment(clip, 20, labelled(['Preoperative MRI', f'Spread across {n} refits'], xs, y, two - 120,
                               below=['', 'each refit leaves out one landmark pair']),
            lambda i, t: [(resized(pane('p5-spread', i, k), two - 120), x + 60, y) for k, (x, _) in enumerate(xs)],
            fade_in=0.6)
    segment(clip, 18, labelled(['Preoperative MRI', 'Change when pair 9 is left out'], xs, y, two - 120,
                               below=['', 'the MRI itself always uses all pairs']),
            lambda i, t: [(resized(pane('p5-effect', i, k), two - 120), x + 60, y) for k, (x, _) in enumerate(xs)])

    def scrub_layer(t):
        i = min(round(t * FPS), count('p5-scrub') - 1)
        a = 1 - capture_ease(i, 2, 8)
        return labelled(['Preoperative MRI', f'Change when pair 9 is left out · warp {a:.0%}'], xs, y, two - 120,
                        below=['', 'the colour scales with the warp'])()
    scrub_layer.key = lambda t: round(1 - capture_ease(min(round(t * FPS), count('p5-scrub') - 1), 2, 8), 2)
    segment(clip, 12, scrub_layer,
            lambda i, t: [(resized(pane('p5-scrub', i, k), two - 120), x + 60, y) for k, (x, _) in enumerate(xs)])
    r9 = s['after']['rows'][8]
    numbers_slide(clip, 12, 'Pair 9 after resection',
                  [(f'{r9["nested"]:.2f} mm', 'spread of the refits without pair 9', INK),
                   (f'{r9["held"]:.2f} mm', 'how far those refits miss pair 9', AMBER)],
                  'Small spread does not mean small error. Spread is not a confidence level.')
    numbers_slide(clip, 11, 'Held-out error across all pairs',
                  [(f'{means["before"]["held"]:.2f} mm', f'before resection · {means["before"]["n"]} pairs', INK),
                   (f'{means["after"]["held"]:.2f} mm', f'after resection · {means["after"]["n"]} pairs', INK)],
                  'Each pair predicted by a warp fitted to the others')
    silence(clip)
    clip.close()


def part6():
    import diagrams
    SPEAKER[0] = WHO['Zafran']
    clip = Clip('06-skipping-empty-space-zafran')
    silence(clip)
    diagrams.part6_skipping(clip, WHO['Zafran'])
    # 1:08-1:30 in the app: samples per pixel without and with skipping, the same view.
    smp = json.loads((HERE.parent / 'figures' / 'raw' / 'samples.json').read_text())
    size = smp['size']
    acc = json.loads((HERE.parent / 'accuracy.json').read_text())
    std = next(r for r in acc['steps'] if r['step'] == 0.75)
    times = {(t['name'], t['skip']): t['median'] for t in json.loads((HERE.parent / 'accuracy-times.json').read_text())['times']
             if t['group'] == 'step'}
    sk = json.loads((HERE.parent / 'skipping.json').read_text())

    def heat(values):
        v = np.sqrt(np.clip(np.asarray(values, np.float32).reshape(size, size) / 200, 0, 1))
        lo, hi = np.array(GROUND, np.float32), np.array((214, 236, 232), np.float32)
        mid = np.array(TEAL, np.float32) * .75
        rgb = np.where(v[..., None] < .5, lo + (mid - lo) * (v[..., None] * 2), mid + (hi - mid) * (v[..., None] * 2 - 1))
        return resized(rgb.astype(np.uint8), 720)
    plain, skip = heat(smp['plain']), heat(smp['skip'])
    xs = row(2, 720, 80)
    y = 120
    layer = labelled(['All samples', 'With skipping'], xs, y, 720,
                     below=[f'{np.mean(smp["plain"]):.1f} samples per pixel in this view',
                            f'{np.mean(smp["skip"]):.1f} samples per pixel in this view'])
    segment(clip, 12, layer, lambda i, t: [(plain, xs[0][0], y), (skip, xs[1][0], y)])
    numbers_slide(clip, 10, 'Same picture, fewer samples',
                  [(f'{std["samples"]:.0f} → {std["skipSamples"]:.0f}', 'samples per pixel, mean of 12 views', TEAL),
                   (f'{times[("0.75", False)]:.0f} → {times[("0.75", True)]:.0f} ms', 'frame time, one laptop', INK),
                   (f'{sk["differing"]} of {sk["views"]}', 'test views with any pixel changed', INK)],
                  'Frame times are from one AMD Radeon laptop in Chrome and vary between runs')
    silence(clip)
    clip.close()


def part7():
    import diagrams
    SPEAKER[0] = WHO['Sean']
    clip = Clip('07-light-and-accuracy-sean')
    silence(clip)
    diagrams.part7_normal(clip, WHO['Sean'])
    # 0:20-0:35 the shading ladder.
    size, gap = 440, 20
    xs = row(4, size, gap)
    y = 260
    names = ['Unlit', 'Diffuse', 'Diffuse and highlight', 'With shadows']
    segment(clip, 15, labelled(names, xs, y, size),
            lambda i, t: [(resized(pane(f'p7-shade-{k}', i, 1), size), x, y) for (x, _), k in zip(xs, (3, 2, 1, 0))])
    # 0:35-0:55 ray step against the reference, with the pixels that differ by 8 levels or more.
    acc = json.loads((HERE.parent / 'accuracy.json').read_text())
    pct = {r['step']: r['visiblePercent'] for r in acc['steps']}
    raw = HERE.parent / 'figures' / 'raw'
    ref = np.asarray(Image.open(raw / 'reference.png').convert('RGB')).astype(int)
    size = 400
    xs = row(4, size, 24)
    y1, y2 = 110, 110 + size + 64
    tops, bottoms, below = [], [], []
    for name, step in [('step6', 6), ('step3', 3), ('step0.75', .75), ('reference', None)]:
        img = np.asarray(Image.open(raw / f'{name}.png').convert('RGB'))
        tops.append(resized(img, size))
        if step is None:
            bottoms.append(np.full((size, size, 3), GROUND, np.uint8))
            below.append('')
            continue
        diff = (np.abs(img.astype(int) - ref).max(axis=2) >= 8)
        m = np.where(diff[..., None], np.array((240, 240, 240)), (img * .18 + np.array(GROUND) * .82)).astype(np.uint8)
        bottoms.append(resized(m, size))
    labels = ['6 mm', '3 mm', '0.75 mm (standard)', 'reference, 0.05 mm']
    lines = [f'{pct[6]:.0f}% of surface pixels differ', f'{pct[3]:.0f}%', f'{pct[0.75]:.2f}%', 'white: differs by 8 levels or more']

    def steps_layer(_t=None):
        img = canvas()
        d = ImageDraw.Draw(img)
        for (x, w), l, b in zip(xs, labels, lines):
            text(d, (x + w / 2, y1 - 18), l, 28)
            text(d, (x + w / 2, y2 + size + 44), b, 22, QUIET)
        speaker(d)
        return img
    segment(clip, 20, steps_layer,
            lambda i, t: [(a, x, y1) for a, (x, _) in zip(tops, xs)] + [(b, x, y2) for b, (x, _) in zip(bottoms, xs)])
    # 0:55-1:15 what smaller steps cost.
    times = {(t['name'], t['skip']): t['median'] for t in json.loads((HERE.parent / 'accuracy-times.json').read_text())['times']
             if t['group'] == 'step'}
    rows = []
    for r in acc['steps']:
        key = f'{r["step"]:g}'
        rows.append([f'{r["step"]:g} mm', f'{r["visiblePercent"]:.2f}%', f'{times[(key, False)]:.1f} ms', f'{times[(key, True)]:.1f} ms'])
    best = {(3, 2), (5, 3)}
    table_slide(clip, 20, 'Smaller steps cost time; skipping pays for them',
                ['Ray step', 'Pixels that differ', 'All samples', 'With skipping'], rows, best=best,
                notes=['Error: 12 views against the 0.05 mm reference. Times: median frame, one AMD Radeon laptop, Chrome.'])
    silence(clip)
    clip.close()


# --------------------------------------------------------------------- part 10 and 11

def part10():
    SPEAKER[0] = f'{WHO["Zafran"]} and {WHO["Sean"]}'
    clip = Clip('10-results-zafran-sean')
    silence(clip)
    pairs = json.loads((HERE / 'pairs.json').read_text())
    xs = row(2, 880, 40)
    y = 84
    segment(clip, 12, labelled(['Before resection', 'After resection'], xs, y, 760,
                               below=[f'{pairs["before"]} landmark pairs', f'{pairs["after"]} landmark pairs']),
            lambda i, t: [(resized(pane(f'p10-{s}', i, 1), 760), x + 60, y) for s, (x, _) in zip(('before', 'after'), xs)],
            fade_in=0.6)
    size = 440
    xs4 = row(4, size, 20)
    y4 = 300
    segment(clip, 16, labelled(['Tissue estimates', 'Motion regions', 'Landmark sensitivity', 'Hidden motion'], xs4, y4, size),
            lambda i, t: [(resized(pane(f'p10-{s}', i, 2 if s == 'hidden' else 1), size), x, y4)
                          for s, (x, _) in zip(('tissue', 'motion', 'sens', 'hidden'), xs4)])
    means, _ = sensitivity_means()
    rows, best = [], set()
    for r, stage in enumerate(('before', 'after')):
        m = means[stage]
        vals = [m['identity'], m['translation'], m['held']]
        best.add((r, 1 + int(np.argmin(vals))))
        rows.append([f'{"Before" if stage == "before" else "After"} resection · {m["n"]} pairs'] + [f'{v:.2f}' for v in vals])
    table_slide(clip, 20, 'Mean error predicting each left-out landmark (mm)',
                ['', 'No warp', 'One fixed shift', 'Our 3D warp'], rows, best=best,
                notes=['After resection, one fixed shift predicts better than our warp.',
                       'All three are our own baselines on the same points.'])
    cmp_ = {(r['stage'], r['cut']): r for r in json.loads((HERE.parent / 'compare.json').read_text())['summary']}
    acc = json.loads((HERE.parent / 'accuracy.json').read_text())
    std = next(r for r in acc['steps'] if r['step'] == 0.75)
    sk = json.loads((HERE.parent / 'skipping.json').read_text())
    rows = [['Skipping empty space', 'the plain fixed-step march', f'{std["samples"]:.0f} → {std["skipSamples"]:.0f} samples per pixel, {sk["differing"]} of {sk["views"]} views changed'],
            ['Ray step 0.75 mm', 'a 0.05 mm reference', f'{std["visiblePercent"]:.2f}% of surface pixels differ'],
            ['Comparison pane', 'side-by-side panes', f'{cmp_[("after", 0)]["hidden % of moved"]:.0f}–{cmp_[("before", 0)]["hidden % of moved"]:.0f}% of moved pixels below the limit'],
            ['Arrows with depth test', 'the colour map', f'{cmp_[("after", 0)]["arrow pixels per view"] / cmp_[("after", 0)]["colour map pixels per view"]:.0%} as many pixels changed, with direction']]
    table_slide(clip, 24, 'What each part was compared against', ['Part', 'Baseline', 'Result'], rows,
                widths=[400, 400, 860], notes=['One patient, measured on our own laptops. No numbers are copied from other papers.'])
    silence(clip)
    clip.close()


def part11():
    SPEAKER[0] = WHO['Ganesha']
    clip = Clip('11-limits-and-conclusion')
    silence(clip)
    means, _ = sensitivity_means()
    size = 900
    x0, y0 = (W - size) // 2, 40
    lines = ['One patient: RESECT Case 1',
             f'The warp is an estimate from {json.loads((HERE / "pairs.json").read_text())["after"]} matched points',
             f'After resection, one fixed shift predicts better ({means["after"]["translation"]:.2f} against {means["after"]["held"]:.2f} mm)',
             'No observer study, and not for clinical use']

    def layer(t):
        img = canvas()
        d = ImageDraw.Draw(img)
        k = min(len(lines), int(t // 5) + 1)
        text(d, (W / 2, y0 + size + 62), lines[k - 1], 30)
        speaker(d)
        return img
    layer.key = lambda t: min(len(lines), int(t // 5) + 1)
    segment(clip, 22, layer, lambda i, t: [(resized(pane('p11-wide', i, 1), size), x0, y0)], fade_in=.6, fade_out=1)
    # Closing card, white like the opening.
    SPEAKER[0] = ''
    end = Image.new('RGB', (W, H), (255, 255, 255))
    d = ImageDraw.Draw(end)
    text(d, (W / 2, 470), 'Rendering Brain Shift from Sparse Landmarks', 52, (24, 24, 28))
    step = W / (len(NAMES) + 1)
    for k, name in enumerate(NAMES):
        text(d, (step * (k + 1), 580), name, 26, (40, 40, 46))
    text(d, (W / 2, 640), 'Universitas Indonesia · CSCE604029 Computer Graphics', 22, (120, 120, 128))
    arr = np.asarray(end)
    for i in range(12):
        clip.add(np.full((H, W, 3), np.array(GROUND) + (255 - np.array(GROUND)) * (i + 1) / 12, np.uint8))
    for i in range(round(7 * FPS)):
        t = i / FPS
        clip.add(fade(arr, min(1.0, (t + 1 / FPS) / .6, (7 - t) / 1.2), (255, 255, 255)))
    clip.close()


# --------------------------------------------------------------------- shared pieces and the final cut

def title():
    clip = Clip('00-title')
    title_card(clip)
    clip.close()


SECTIONS = ['Opening', 'Problem and data', 'Drawing a volume', 'Warping it', 'How much does one landmark change the fit?',
            'Skipping empty space', 'Light and accuracy', 'Seeing the difference', 'Live demo',
            'Results and comparisons', 'Limits and conclusion']


def cards():
    SPEAKER[0] = ''
    for k, name in enumerate(SECTIONS, start=1):
        if k == 1:
            continue
        clip = Clip(f'card-{k:02d}')
        section_card(clip, name)
        clip.close()


PARTS = ['01-opening-aldo', '02-problem-and-data-ganesha', '03-drawing-a-volume-sean', '04-warping-it-aldo',
         '05-landmark-sensitivity-aldo', '06-skipping-empty-space-zafran', '07-light-and-accuracy-sean',
         '08-seeing-the-difference-ganesha', '09-live-demo', '10-results-zafran-sean', '11-limits-and-conclusion']


def duration(path):
    out = subprocess.run([ffmpeg(), '-i', str(path)], capture_output=True, text=True).stderr
    h, m, s = re.search(r'Duration: (\d+):(\d+):([\d.]+)', out).groups()
    return int(h) * 3600 + int(m) * 60 + float(s)


def final():
    """Joins title, cards and parts into one video. The live demo goes in from video/in/ if present."""
    demo = HERE / 'in' / '09-live-demo.mp4'
    order = [OUT / '00-title.mp4']
    for k, part in enumerate(PARTS, start=1):
        path = demo if part == '09-live-demo' else OUT / f'{part}.mp4'
        if not path.exists():
            if part == '09-live-demo':
                print('No live demo recording at', demo, '- leaving part 9 out')
                continue
            raise SystemExit(f'Missing {path}')
        if k > 1:
            order.append(OUT / f'card-{k:02d}.mp4')
        order.append(path)
    listing = OUT / 'final-list.txt'
    listing.write_text(''.join(f"file '{p.as_posix()}'\n" for p in order))
    target = OUT / 'brain-shift-final.mp4'
    # Re-encode so a screen recording with other settings joins cleanly.
    subprocess.run([ffmpeg(), '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', str(listing),
                    '-vf', f'scale={W}:{H}:force_original_aspect_ratio=decrease,pad={W}:{H}:(ow-iw)/2:(oh-ih)/2,fps={FPS}',
                    '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p',
                    '-c:a', 'aac', '-ar', '48000', '-b:a', '160k', '-movflags', '+faststart', str(target)], check=True)
    # A timeline for the voice-over: where each part starts in the final video.
    t, lines = 0.0, ['| Starts at | Part | Length |', '|---|---|---|']
    for p in order:
        d = duration(p)
        if not p.name.startswith('card-'):
            name = p.stem if p.stem != '00-title' else 'title'
            lines.append(f'| {int(t // 60)}:{t % 60:04.1f} | {name} | {d:.1f} s |')
        t += d
    lines.append(f'| {int(t // 60)}:{t % 60:04.1f} | end | |')
    (OUT / 'timeline.md').write_text('\n'.join(lines) + '\n', 'utf-8')
    print(target.name, f'{t / 60:.2f} min')
    print('\n'.join(lines))


CLIPS = {'title': title, 'cards': cards, 'part1': part1, 'part2': part2, 'part3': part3, 'part4': part4,
         'part5': part5, 'part6': part6, 'part7': part7, 'part8': part8, 'part10': part10, 'part11': part11,
         'final': final}

if __name__ == '__main__':
    for name in sys.argv[1:] or CLIPS:
        CLIPS[name]()
