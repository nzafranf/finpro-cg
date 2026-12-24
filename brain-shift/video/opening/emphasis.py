"""Emphasis on real footage: camera moves (zoom and pan) and blinking rings, timed to the narration's words,
so a still diagram never just sits there. The pictures themselves are untouched; we only move over them and
draw rings on the points that are already marked.   python emphasis.py part02 <real.mp4> <out.mp4>
Times are on the part's clock (s). Coordinates are pixels of the 1920x1080 source."""
import subprocess, sys
import numpy as np
from PIL import Image, ImageDraw

W, H, FPS = 1920, 1080, 30
AMBER, TEAL, WHITE = (255, 178, 62), (34, 211, 197), (255, 255, 255)
COVER = [(56, 992, 376, 1050), (56, 38, 406, 100)]           # speaker name and chapter tag
BG = (4, 8, 14)


def ease(x): x = min(1, max(0, x)); return x * x * (3 - 2 * x)


def camera(keys, t):                                          # keys: (t, zoom, cx, cy), smooth between neighbours
    if t <= keys[0][0]: return keys[0][1:]
    for a, b in zip(keys, keys[1:]):
        if t <= b[0]:
            k = ease((t - a[0]) / (b[0] - a[0])); return tuple(p + (q - p) * k for p, q in zip(a[1:], b[1:]))
    return keys[-1][1:]


def blink(t, t0):                                             # two quick pulses starting at t0
    return max(np.exp(-((t - t0 - .12) / .13) ** 2), .8 * np.exp(-((t - t0 - .55) / .13) ** 2))


def ripple(d, x, y, color, t, t0):                            # a solid ring that flares, plus two expanding ripples
    for k, delay in enumerate((0, .35)):
        p = (t - t0 - delay) / .8
        if 0 <= p <= 1:
            r = 24 + 46 * p; a = int(200 * (1 - p) ** 1.5)
            d.ellipse([x - r, y - r, x + r, y + r], outline=color + (a,), width=4)
    b = blink(t, t0)
    if b > .02:
        for r, w, a in ((26, 10, .22), (24, 5, .55), (22, 3, 1)):
            d.ellipse([x - r, y - r, x + r, y + r], outline=color + (int(255 * a * b),), width=w)


def part02():
    p9 = dict(L=(290, 550), G=(897, 550), M=(1020, 550), U=(1630, 550))
    p6 = dict(L=(335, 549), G=(956, 549), M=(970, 549), U=(1583, 549))
    src1 = dict(start=22.0, length=7.4, t0=6.0, keys=[
        (6.0, 1.0, 960, 540), (9.8, 1.07, 960, 560),           # drift while the dataset is introduced
        (11.35, 1.07, 960, 560), (11.9, 1.6, 430, 565),        # "... once in the MRI": in to the MRI point
        (12.75, 1.6, 430, 565), (13.35, 1.6, 1490, 565),       # "... and once in the ultrasound": across to it
        (14.3, 1.6, 1490, 565), (15.1, 1.45, 1120, 700),       # "almost ten millimetres apart": the arrow and the number
        (17.0, 1.5, 1120, 700)],
        marks=[(10.09, 'L', AMBER), (10.2, 'M', TEAL), (10.3, 'U', TEAL),     # "same spot"
               (11.59, 'L', AMBER), (13.05, 'U', TEAL), (14.92, 'G', AMBER), (15.05, 'M', TEAL)],
        arrow=(14.9, 16.6), pts=p9)
    src2 = dict(start=38.0, length=7.5, t0=16.5, keys=[
        (16.5, 1.12, 990, 590), (17.3, 1.12, 990, 590),
        (17.95, 2.1, 963, 560),                                # "less than two": right into the middle pair
        (18.8, 2.1, 963, 560), (19.5, 1.7, 1180, 760),         # down to the number
        (20.4, 1.7, 1180, 760), (22.6, 1.0, 960, 540), (24.0, 1.04, 960, 548)],   # "fifteen ... twelve": back out
        marks=[(17.46, 'G', AMBER), (17.5, 'M', TEAL), (19.5, 'L', AMBER), (19.55, 'U', TEAL), (21.73, 'L', AMBER), (21.78, 'U', TEAL)],
        arrow=None, pts=p6)
    return [src1, src2], 6.0, 24.0, 16.5, .3                  # sources, clock start, end, cross-fade start, length


def reader(path, start, length):
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-ss", str(start), "-t", str(length), "-i", path, "-f", "rawvideo",
                          "-pix_fmt", "rgb24", "-r", str(FPS), "-"], stdout=subprocess.PIPE)
    last = None
    while True:
        buf = p.stdout.read(W * H * 3)
        if len(buf) < W * H * 3: break
        last = buf; yield last
    while True: yield last                                    # hold the last frame


def frame_for(src, raw, t):
    im = Image.frombuffer("RGB", (W, H), raw).copy()
    d = ImageDraw.Draw(im)
    for box in COVER: d.rectangle(box, fill=BG)
    ov = Image.new("RGBA", (W, H)); od = ImageDraw.Draw(ov)
    for t0, key, color in src["marks"]:
        if t0 - .1 < t < t0 + 1.5: ripple(od, *src["pts"][key], color, t, t0)
    if src["arrow"] and src["arrow"][0] < t < src["arrow"][1] + .5:
        a = ease((t - src["arrow"][0]) / .4) * (1 - ease((t - src["arrow"][1]) / .5))
        (x0, y0), (x1, y1) = src["pts"]["G"], src["pts"]["M"]
        for w, k in ((12, .25), (6, .5), (3, 1)): od.line([x0 + 18, y0, x1 - 20, y1], fill=WHITE + (int(255 * a * k),), width=w)
    im = Image.alpha_composite(im.convert("RGBA"), ov).convert("RGB")
    z, cx, cy = camera(src["keys"], t)
    w, h = W / z, H / z; cx = min(max(cx, w / 2), W - w / 2); cy = min(max(cy, h / 2), H - h / 2)
    return im.resize((W, H), Image.BICUBIC, box=(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2))


def from_json(name):
    """emph/<name>.json: {"t0": part clock start, "t1": end, "xfade": s, "sources": [ {"start": s in the real clip,
    "length": s to read (then the last frame holds), "t0": part clock where it begins, "keys": [[t, zoom, cx, cy], ...],
    "marks": [[t, x, y, "amber"|"teal"|"white"|"rose"], ...], "arrows": [[t_on, t_off, x0, y0, x1, y1], ...]}, ...]}
    Each source runs until the next one's t0, cross-fading over "xfade" seconds."""
    import json, os
    j = json.load(open(os.path.join(os.path.dirname(__file__), 'emph', name + '.json'), encoding='utf8'))
    col = dict(amber=AMBER, teal=TEAL, white=WHITE, rose=(255, 95, 126))
    for s in j["sources"]:
        s["pts"] = {}; s["marks"] = [(m[0], (m[1], m[2]), col[m[3]]) for m in s.get("marks", [])]
        s["arrows"] = s.get("arrows", [])
    return j


def frame_generic(src, raw, t):
    im = Image.frombuffer("RGB", (W, H), raw).copy(); d = ImageDraw.Draw(im)
    for box in COVER: d.rectangle(box, fill=BG)
    ov = Image.new("RGBA", (W, H)); od = ImageDraw.Draw(ov)
    for t0, (x, y), color in src["marks"]:
        if t0 - .1 < t < t0 + 1.5: ripple(od, x, y, color, t, t0)
    for a0, a1, x0, y0, x1, y1 in src["arrows"]:
        if a0 < t < a1 + .5:
            a = ease((t - a0) / .4) * (1 - ease((t - a1) / .5))
            for w, k in ((12, .25), (6, .5), (3, 1)): od.line([x0, y0, x1, y1], fill=WHITE + (int(255 * a * k),), width=w)
    im = Image.alpha_composite(im.convert("RGBA"), ov).convert("RGB")
    z, cx, cy = camera(src["keys"], t)
    w, h = W / z, H / z; cx = min(max(cx, w / 2), W - w / 2); cy = min(max(cy, h / 2), H - h / 2)
    return im.resize((W, H), Image.BICUBIC, box=(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2))


def run_generic(name, real, out):
    j = from_json(name); srcs = j["sources"]; xl = j.get("xfade", .3)
    gens = [reader(real, s["start"], s["length"]) for s in srcs]
    enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                            "-c:v", "libx264", "-crf", "16", "-preset", "medium", "-pix_fmt", "yuv420p", out], stdin=subprocess.PIPE)
    n = round((j["t1"] - j["t0"]) * FPS); raw = [None] * len(srcs)
    for i in range(n):
        t = j["t0"] + i / FPS
        live = [k for k, s in enumerate(srcs) if s["t0"] <= t and (k + 1 == len(srcs) or t < srcs[k + 1]["t0"] + xl)]
        for k in live: raw[k] = next(gens[k])
        if len(live) == 1: im = frame_generic(srcs[live[0]], raw[live[0]], t)
        else:
            a, b = live[-2], live[-1]
            im = Image.blend(frame_generic(srcs[a], raw[a], t), frame_generic(srcs[b], raw[b], t), ease((t - srcs[b]["t0"]) / xl))
        enc.stdin.write(im.tobytes())
    enc.stdin.close(); enc.wait(); print("wrote", out, n, "frames")


if __name__ == "__main__":
    name, real, out = sys.argv[1:4]
    if name not in globals(): run_generic(name, real, out); sys.exit()
    srcs, t0, t1, xs, xl = globals()[name]()
    gens = [reader(real, s["start"], s["length"]) for s in srcs]
    enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                            "-c:v", "libx264", "-crf", "16", "-preset", "medium", "-pix_fmt", "yuv420p", out], stdin=subprocess.PIPE)
    n = round((t1 - t0) * FPS); raw = [None, None]
    for i in range(n):
        t = t0 + i / FPS
        if t < xs + xl: raw[0] = next(gens[0])
        if t >= xs: raw[1] = next(gens[1])
        if t < xs: im = frame_for(srcs[0], raw[0], t)
        elif t >= xs + xl: im = frame_for(srcs[1], raw[1], t)
        else: im = Image.blend(frame_for(srcs[0], raw[0], t), frame_for(srcs[1], raw[1], t), ease((t - xs) / xl))
        enc.stdin.write(im.tobytes())
    enc.stdin.close(); enc.wait(); print("wrote", out, n, "frames")
