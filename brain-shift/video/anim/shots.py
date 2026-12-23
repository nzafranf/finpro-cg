"""Shots S1 and S5 for parts 3 and 7 (Sean). Diagram, not patient data.
Every crossing, refinement and normal is computed from the drawn grid values.
Render: manim -r 1920,1080 --fps 30 shots.py S1a S1b S1c S1d S5"""
import numpy as np
from manim import *
from matplotlib.path import Path as _P
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

LIGHT = np.array([-0.25, 1.0]) / np.hypot(0.25, 1.0)
BG = "#060910"; AMBER = "#f2a33a"; TEAL = "#2fc4b2"; WHITE = "#f2f2f2"; GREY = "#8a8f98"
config.background_color = BG
THRESH = 0.49
CELL = 0.42                      # one grid cell = 1 mm
NX, NY = 15, 13
X0, Y0 = -5.1, -NY * CELL / 2    # lower-left corner of the grid
STEP = 0.75 * CELL               # 0.75 mm
CAM_X = 3.4                      # image plane

def radius(t):
    return 2.05 + 0.22 * np.sin(3 * t + 0.4) + 0.12 * np.cos(5 * t)

CENTER = np.array([X0 + NX * CELL / 2, 0.0])
ii, jj = np.meshgrid(np.arange(NX), np.arange(NY))
cx = X0 + (ii + 0.5) * CELL; cy = Y0 + (jj + 0.5) * CELL
r = np.hypot(cx - CENTER[0], cy - CENTER[1]); th = np.arctan2(cy - CENTER[1], cx - CENTER[0])
GRID = np.clip(THRESH + 0.16 * (radius(th) - r) / CELL * CELL / 0.42, 0, 1)  # stored samples
GRID = np.round(GRID * 255) / 255                                              # 8-bit, like the MRI

def value(x, y):
    """Bilinear interpolation of the stored grid, as the GPU's texture filter does."""
    u = (x - X0) / CELL - 0.5; v = (y - Y0) / CELL - 0.5
    u = np.clip(u, 0, NX - 1.001); v = np.clip(v, 0, NY - 1.001)
    i, j = int(u), int(v); fu, fv = u - i, v - j
    a, b = GRID[j, i], GRID[j, i + 1]; c, d = GRID[j + 1, i], GRID[j + 1, i + 1]
    return (a * (1 - fu) + b * fu) * (1 - fv) + (c * (1 - fu) + d * fu) * fv

def outline():
    xs = np.linspace(X0 + CELL / 2, X0 + (NX - .5) * CELL, 240); ys = np.linspace(Y0 + CELL / 2, Y0 + (NY - .5) * CELL, 220)
    V = np.array([[value(x, y) for x in xs] for y in ys])
    cs = plt.contour(xs, ys, V, [THRESH]); paths = cs.allsegs[0]; plt.close()
    seg = max(paths, key=len)
    return VMobject(stroke_color=AMBER, stroke_width=3).set_points_smoothly([[p[0], p[1], 0] for p in seg[::3]] + [[seg[0][0], seg[0][1], 0]])

def march(y):
    """Fixed steps from the image plane, then five halvings. Returns samples, index of first hit, refinements."""
    xs = [CAM_X - k * STEP for k in range(60) if CAM_X - k * STEP > X0 + CELL / 2]
    hit = next((k for k, x in enumerate(xs) if value(x, y) >= THRESH), None)
    if hit is None or hit == 0: return xs, hit, []
    lo, hi = xs[hit], xs[hit - 1]            # lo inside, hi outside
    steps = []
    for _ in range(5):
        m = (lo + hi) / 2
        steps.append((lo, hi, m))
        if value(m, y) >= THRESH: lo = m
        else: hi = m
    steps.append((lo, hi, lo))
    return xs, hit, steps

def grid_squares():
    g = VGroup()
    for j in range(NY):
        for i in range(NX):
            v = GRID[j, i]
            g.add(Square(CELL, stroke_width=0.6, stroke_color="#1c222c", fill_color=interpolate_color(ManimColor("#0d1118"), ManimColor("#c9ccd2"), v), fill_opacity=1)
                  .move_to([X0 + (i + .5) * CELL, Y0 + (j + .5) * CELL, 0]))
    return g

PIX_Y = [Y0 + (j + .5) * CELL for j in range(NY)]
RAY_ROW = 8
def camera():
    plane = VGroup(*[Square(CELL * .92, stroke_color=GREY, stroke_width=1.5).move_to([CAM_X + .3, y, 0]) for y in PIX_Y])
    body = Polygon([CAM_X + .6, -1.1, 0], [CAM_X + 1.6, -.6, 0], [CAM_X + 1.6, .6, 0], [CAM_X + .6, 1.1, 0], stroke_color=GREY, stroke_width=2)
    return plane, body

def note():
    return Text("Diagram, not patient data", font_size=20, color=GREY).to_corner(DR, buff=.35)

def caption(s):
    return Text(s, font_size=34, color=WHITE).to_edge(UP, buff=.4)

def base(scene):
    g = grid_squares(); o = outline(); plane, body = camera()
    scene.add(g, o, plane, body, note()); return g, o, plane

class S1a(Scene):
    def construct(self):
        g = grid_squares(); o = outline(); plane, body = camera()
        self.add(note())
        self.play(FadeIn(g, lag_ratio=.004), run_time=3)
        t = caption("A scan is a grid of numbers"); self.play(FadeIn(t), run_time=1)
        self.wait(2.5)
        self.play(Create(o), run_time=2.5)
        self.play(FadeIn(plane), FadeIn(body), run_time=1.5)
        self.play(plane[RAY_ROW].animate.set_stroke(WHITE, 4), run_time=1)
        self.wait(15 - 11.5)

class S1b(Scene):
    def construct(self):
        g, o, plane = base(self); plane[RAY_ROW].set_stroke(WHITE, 4)
        y = PIX_Y[RAY_ROW]; xs, hit, _ = march(y)
        t = caption("One sample every 0.75 mm"); self.play(FadeIn(t), run_time=1)
        ray = Line([CAM_X, y, 0], [xs[hit], y, 0], color=WHITE, stroke_width=2.5)
        self.play(Create(ray), run_time=2)
        dots = VGroup()
        for k in range(hit + 1):
            d = Dot([xs[k], y, 0], radius=.07, color=GREY); dots.add(d)
            self.play(FadeIn(d, scale=1.6), run_time=.55)
        self.play(dots[hit].animate.set_color(TEAL).scale(1.5), run_time=1)
        t2 = caption("First sample past the surface")
        self.play(Transform(t, t2), run_time=1)
        self.wait(20 - 5 - .55 * (hit + 1))

class S1c(MovingCameraScene):
    def construct(self):
        g, o, plane = base(self); plane[RAY_ROW].set_stroke(WHITE, 4)
        y = PIX_Y[RAY_ROW]; xs, hit, steps = march(y)
        ray = Line([CAM_X, y, 0], [xs[hit], y, 0], color=WHITE, stroke_width=2.5)
        big = VGroup(*[Dot([x, y, 0], radius=.07, color=GREY) for x in xs[:hit]], Dot([xs[hit], y, 0], radius=.07, color=TEAL).scale(1.5))
        self.add(ray, big)
        mid = (xs[hit] + xs[hit - 1]) / 2
        W = STEP * 5.5; sc = W / 14.22
        small = VGroup(*[Dot([x, y, 0], radius=.07 * sc * 1.4, color=GREY) for x in xs[:hit]], Dot([xs[hit], y, 0], radius=.1 * sc * 1.4, color=TEAL))
        self.play(self.camera.frame.animate.set(width=W).move_to([mid, y + STEP * .4, 0]), ReplacementTransform(big, small), ray.animate.set_stroke(width=2.5 * sc * 3), run_time=2.5)
        # Title in its own solid band at the top of the zoomed frame, as in S5; nothing is drawn under it.
        fh = W * 9 / 16; top = y + STEP * .4 + fh / 2; band = fh * .17
        t = VGroup(Rectangle(width=W * 1.02, height=band, stroke_width=0, fill_color=BG, fill_opacity=1)
                   .move_to([mid, top - band / 2, 0]),
                   Text("Halve the last step 5 times", font_size=34 * sc, color=WHITE).move_to([mid, top - band / 2, 0]))
        self.play(FadeIn(t), run_time=.8)
        band = None
        for n, (lo, hi, m) in enumerate(steps[:5]):
            seg = Line([hi, y + STEP * .22, 0], [lo, y + STEP * .22, 0], color=WHITE, stroke_width=6)
            md = Dot([m, y, 0], radius=.05 * sc * 1.4, color=WHITE)
            lab = Text(str(n + 1), font_size=26 * sc, color=WHITE).next_to(md, DOWN, buff=.15 * sc)
            self.play(FadeIn(seg) if band is None else Transform(band, seg), FadeIn(md), FadeIn(lab), run_time=1.3)
            band = band or seg
            self.play(FadeOut(lab), run_time=.2)
        fin = Dot([steps[-1][2], y, 0], radius=.09 * sc * 1.4, color=TEAL)
        self.play(FadeIn(fin, scale=2), run_time=.8)
        self.wait(12 - 2.5 - .8 - 5 * 1.5 - .8)

class S1d(Scene):
    def construct(self):
        g, o, plane = base(self)
        t = caption("One ray per pixel"); self.play(FadeIn(t), run_time=1)
        rays, fills = VGroup(), []
        for j, y in enumerate(PIX_Y):
            xs, hit, steps = march(y)
            end = steps[-1][2] if steps else X0 + CELL / 2
            rays.add(Line([CAM_X, y, 0], [end, y, 0], color=WHITE, stroke_width=1.6).set_opacity(.8))
            if steps:
                h = 0.6 * CELL; p = steps[-1][2]
                n = np.array([value(p - h, y) - value(p + h, y), value(p, y - h) - value(p, y + h)])
                n /= np.linalg.norm(n); L = LIGHT
                shade = max(0.0, float(n @ L)) * .85 + .1
                fills.append(interpolate_color(ManimColor(BG), ManimColor(TEAL), shade))
            else:
                fills.append(ManimColor(BG))
        self.play(LaggedStart(*[Create(r) for r in rays], lag_ratio=.12), run_time=6)
        self.play(*[plane[j].animate.set_fill(fills[j], 1) for j in range(NY)], run_time=2)
        self.wait(13 - 9)

class S5(MovingCameraScene):
    def construct(self):
        g, o, plane = base(self)
        y = PIX_Y[RAY_ROW]; xs, hit, steps = march(y); p = np.array([steps[-1][2], y])
        self.add(Dot([*p, 0], radius=.035, color=TEAL))
        # Header band on top, picture below it: the frame is moved up by half the band so the hit
        # stays in the middle of the picture, and nothing is drawn under the band.
        fw = CELL * 10; fh = fw * 9 / 16; band = fh * .17
        cx = min(p[0], X0 + NX * CELL - fw / 2)          # keep the grid filling the frame on the right
        self.camera.frame.set(width=fw).move_to([cx, p[1] + band / 2, 0])
        f = fw / 14.22
        top = p[1] + band / 2 + fh / 2; bottom = top - fh
        vals = VGroup()
        for j in range(NY):
            for i in range(NX):
                c = np.array([X0 + (i + .5) * CELL, Y0 + (j + .5) * CELL])
                if abs(c[0] - cx) < fw / 2 - CELL * .5 and bottom + CELL * .4 < c[1] < top - band - CELL * .5:
                    v = GRID[j, i]
                    vals.add(Text(f"{v:.2f}", font_size=40 * f, color=BG if v > .55 else WHITE).move_to([*c, 0]))
        self.add(Rectangle(width=fw * 1.02, height=band, stroke_width=0, fill_color=BG, fill_opacity=1)
                 .move_to([cx, top - band / 2, 0]))
        t = Text("Brightness around the hit", font_size=34 * f, color=WHITE).move_to([cx, top - band / 2, 0])
        nt = Text("Diagram, not patient data", font_size=20 * f, color=GREY)
        nt.move_to([cx + fw / 2 - nt.width / 2 - .35 * f, bottom + nt.height / 2 + .35 * f, 0])
        self.add(BackgroundRectangle(nt, color=BG, fill_opacity=.85, buff=.08 * f), nt)
        self.play(FadeIn(vals), FadeIn(t), run_time=2); self.wait(4)
        h = 0.85 * CELL
        nb = [p + d for d in (np.array([-h, 0]), np.array([h, 0]), np.array([0, -h]), np.array([0, h]))]
        nd = VGroup(*[Dot([*q, 0], radius=.03, color=WHITE) for q in nb])
        self.play(FadeOut(vals), FadeIn(nd), Transform(t, Text("Compare neighbours", font_size=34 * f, color=WHITE).move_to(t)), run_time=1.5)
        gx = value(*nb[0]) - value(*nb[1]); gy = value(*nb[2]) - value(*nb[3])
        k = CELL * 4
        ax = Arrow([*p, 0], [p[0] + gx * k, p[1], 0], buff=0, color=AMBER, stroke_width=4, max_tip_length_to_length_ratio=.25)
        ay = Arrow([*p, 0], [p[0], p[1] + gy * k, 0], buff=0, color=AMBER, stroke_width=4, max_tip_length_to_length_ratio=.25)
        self.play(GrowArrow(ax), GrowArrow(ay), run_time=2.5)
        n = np.array([gx, gy]); n /= np.linalg.norm(n)
        an = Arrow([*p, 0], [*(p + n * CELL * 1.6), 0], buff=0, color=TEAL, stroke_width=6, max_tip_length_to_length_ratio=.2)
        self.play(ReplacementTransform(VGroup(ax, ay), an), Transform(t, Text("Normal points out", font_size=34 * f, color=WHITE).move_to(t)), run_time=2)
        L = LIGHT; al = Arrow([*(p + L * CELL * 1.7), 0], [*(p + L * CELL * .3), 0], buff=0, color=WHITE, stroke_width=4, max_tip_length_to_length_ratio=.22)
        cosv = max(0.0, float(n @ L))
        glow = Dot([*p, 0], radius=.07, color=interpolate_color(ManimColor(BG), ManimColor(TEAL), .1 + .85 * cosv))
        self.play(GrowArrow(al), Transform(t, Text(f"Light × cos = {cosv:.2f}", font_size=34 * f, color=WHITE).move_to(t)), run_time=2)
        self.play(FadeIn(glow, scale=1.5), run_time=1.5)
        self.wait(20 - 2 - 4 - 1.5 - 2.5 - 2 - 2 - 1.5)
