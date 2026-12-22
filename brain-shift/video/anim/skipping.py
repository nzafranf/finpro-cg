"""Shot S4 for part 6 (Zafran): skipping empty space. Diagram, not patient data.

    manim -r 1920,1080 --fps 30 video/anim/skipping.py S4a S4b S4c S4d

The geometry below copies the viewer in 2D, so the picture is computed, not drawn by hand:
- occupancy.js: 4 mm bricks; a brick may hold the surface if any texel it can interpolate
  reaches the level; each brick stores its Chebyshev distance to the nearest such brick.
- landmark-shader.js, emptySteps(): from a brick at distance d the ray leaves the box of
  bricks b-d+1 .. b+d-1 and continues at the first original sample past its edge
  (ceil((s - .01) / step) steps).
- occupancy.js, swept bound: under the warp a brick counts as occupied if any texel it could
  read for some amount in [0, 1] is occupied.
`python video/anim/skipping.py` runs the same checks without Manim.
"""
import numpy as np

# ------------------------------------------------------------------ geometry (no Manim)
NX, NY = 44, 28            # texels, 1 mm each
BRICK = 4                  # texels per brick side, as in occupancy.js
BX, BY = NX // BRICK, NY // BRICK
STEP = 0.75                # mm, the standard ray step
THRESH = .49               # surface test in the shader
LEVEL = 123 / 255          # occupancy level in occupancy.js (two levels below the test)
RAY_Y = 13.5               # the ray's row, in mm from the bottom
START = NX - .25           # where the ray enters, in mm from the left


def radius(a):
    return 8.2 + .9 * np.sin(3 * a + .5) + .5 * np.cos(5 * a - .3)


CENTER = np.array([15.0, 14.0])
ii, jj = np.meshgrid(np.arange(NX), np.arange(NY))
_r = np.hypot(ii + .5 - CENTER[0], jj + .5 - CENTER[1])
_a = np.arctan2(jj + .5 - CENTER[1], ii + .5 - CENTER[0])
GRID = np.round(np.clip(THRESH + .11 * (radius(_a) - _r), 0, 1) * 255) / 255   # 8-bit, like the MRI


def value(x, y, grid=GRID):
    """Bilinear lookup with texel centres at k + 0.5, like the GPU's texture filter."""
    u = min(max(x - .5, 0), NX - 1.0001)
    v = min(max(y - .5, 0), NY - 1.0001)
    i, j = int(u), int(v)
    fu, fv = u - i, v - j
    return ((grid[j, i] * (1 - fu) + grid[j, i + 1] * fu) * (1 - fv)
            + (grid[j + 1, i] * (1 - fu) + grid[j + 1, i + 1] * fu) * fv)


def offset(x, y):
    """A smooth warp field D(p), in mm: a bump right of the brain that reads further left.
    Illustrative only, not the fitted field."""
    w = np.exp(-((x - 30) ** 2 + (y - 13.5) ** 2) / 30)
    return np.array([-7.0 * w, .8 * w])


def texel_range(b):
    """Texels a brick's samples can interpolate from: its own and one more on each side."""
    return max(b * BRICK - 1, 0), min(b * BRICK + BRICK, NX - 1)


def occupied_texels(grid=GRID):
    return grid >= LEVEL


def occupancy(warped=False):
    """Boolean [BY, BX]: may this brick contain the surface?"""
    occ = occupied_texels()
    out = np.zeros((BY, BX), bool)
    for by in range(BY):
        for bx in range(BX):
            x0, x1 = max(bx * BRICK - 1, 0), min(bx * BRICK + BRICK, NX - 1)
            y0, y1 = max(by * BRICK - 1, 0), min(by * BRICK + BRICK, NY - 1)
            if warped:
                # Extremes of D over the field texels the brick's samples can read. For any amount
                # in [0, 1] the lookup stays in the brick's box stretched by these extremes.
                ds = np.array([offset(x + .5, y + .5) for y in range(y0, y1 + 1) for x in range(x0, x1 + 1)])
                lo, hi = np.minimum(ds.min(0), 0), np.maximum(ds.max(0), 0)
                x0, x1 = max(int(np.floor(x0 + lo[0])), 0), min(int(np.ceil(x1 + hi[0])), NX - 1)
                y0, y1 = max(int(np.floor(y0 + lo[1])), 0), min(int(np.ceil(y1 + hi[1])), NY - 1)
            out[by, bx] = occ[y0:y1 + 1, x0:x1 + 1].any()
    return out


def distances(occ):
    """Chebyshev distance in bricks to the nearest occupied brick (diagonals count as 1)."""
    oy, ox = np.nonzero(occ)
    d = np.zeros(occ.shape, int)
    for by in range(BY):
        for bx in range(BX):
            d[by, bx] = np.max(np.abs(np.stack([ox - bx, oy - by])), axis=0).min()
    return d


def samples():
    """The full march: every sample position along the ray, from START leftwards."""
    xs, x = [], START
    while x > 0:
        xs.append(x)
        x -= STEP
    return xs


def march(lookup, dist=None):
    """Returns (visited sample positions, the first hit or None, jumps as (from, to)).
    With dist, it skips as emptySteps() does in the shader; without, it samples everything."""
    xs = samples()
    seen, jumps, i = [], [], 0
    while i < len(xs):
        x = xs[i]
        if dist is not None:
            bx, by = min(int(x // BRICK), BX - 1), min(int(RAY_Y // BRICK), BY - 1)
            d = dist[by, bx]
            if d > 0:
                low = (bx - d + 1) * BRICK          # left edge of the empty box
                s = x - low                          # distance to leave it, moving left
                k = max(1, int(np.ceil((s - .01) / STEP)))
                jumps.append((x, xs[min(i + k, len(xs) - 1)]))
                i += k
                continue
        seen.append(x)
        if lookup(x, RAY_Y) >= THRESH:
            return seen, x, jumps
        i += 1
    return seen, None, jumps


def plain(x, y):
    return value(x, y)


def warped(x, y):
    dx, dy = offset(x, y)
    return value(x + dx, y + dy)


def check():
    """The claims the animation makes, tested on its own geometry."""
    d0, d1 = distances(occupancy()), distances(occupancy(True))
    full0, hit0, _ = march(plain)
    skip0, hit0s, jumps0 = march(plain, d0)
    full1, hit1, _ = march(warped)
    skip1, hit1s, _ = march(warped, d1)
    _, wrong, _ = march(warped, d0)
    xs = set(samples())
    assert hit0 == hit0s and hit1 == hit1s, 'skipping changed a hit'
    assert set(skip0) <= xs and set(skip1) <= xs, 'a landing point is not an original sample'
    assert all(t in xs for _, t in jumps0)
    assert d0.max() >= 3, 'no brick at distance 3 to show'
    assert (d1 <= d0).all() and (d1 < d0).any(), 'the warp should only add occupied bricks'
    return dict(full=len(full0), skipped=len(skip0), hit=hit0, warped_hit=hit1, warped_full=len(full1),
                warped_skipped=len(skip1), unswept_map_hit=wrong, max_distance=int(d0.max()),
                bricks_added=int((occupancy(True) & ~occupancy()).sum()))


# ------------------------------------------------------------------ pictures (Manim)
if __name__ == '__main__':
    print(check())
else:
    from manim import *

    BG, AMBER, TEAL, WHITE, GREY = '#060910', '#f2a33a', '#2fc4b2', '#f2f2f2', '#8a8f98'
    config.background_color = BG
    Text.set_default(font='Segoe UI, DejaVu Sans')   # same face as the kit's cards (make_video.py)
    CELL = .22                                       # scene units per mm
    X0, Y0 = -NX * CELL / 2 - .4, -NY * CELL / 2 - .25

    def at(x, y):
        return np.array([X0 + x * CELL, Y0 + y * CELL, 0])

    def texels():
        g = VGroup()
        for j in range(NY):
            for i in range(NX):
                g.add(Square(CELL, stroke_width=0, fill_opacity=1,
                             fill_color=interpolate_color(ManimColor('#0d1118'), ManimColor('#c9ccd2'), GRID[j, i]))
                      .move_to(at(i + .5, j + .5)))
        return g

    def bricks(dist, occ):
        g, labels = VGroup(), VGroup()
        for by in range(BY):
            for bx in range(BX):
                c = at((bx + .5) * BRICK, (by + .5) * BRICK)
                sq = Square(BRICK * CELL, stroke_width=1.4, stroke_color=TEAL if occ[by, bx] else GREY,
                            fill_color=TEAL, fill_opacity=.16 if occ[by, bx] else 0).move_to(c)
                g.add(sq)
                labels.add(Text(str(dist[by, bx]), font_size=26, color=WHITE if dist[by, bx] else TEAL).move_to(c))
        return g, labels

    def caption(s):
        return Text(s, font_size=34, color=WHITE).to_edge(UP, buff=.35)

    def note():
        return Text('Diagram, not patient data', font_size=20, color=GREY).to_corner(DR, buff=.3)

    def ray_line(end_x):
        return Line(at(START, RAY_Y), at(end_x, RAY_Y), color=WHITE, stroke_width=2.5)

    def dot(x, colour=GREY, r=.055):
        return Dot(at(x, RAY_Y), radius=r, color=colour)

    D0, OCC0 = distances(occupancy()), occupancy()
    D1, OCC1 = distances(occupancy(True)), occupancy(True)
    FULL, HIT, _ = march(plain)
    SKIP, HIT_S, JUMPS = march(plain, D0)

    class S4a(Scene):
        """0-17 s: the full march. Nearly every sample lands in empty space."""
        def construct(self):
            self.add(texels(), note())
            t = caption('One sample every 0.75 mm')
            self.play(FadeIn(t), Create(ray_line(HIT)), run_time=2)
            dots = VGroup(*[dot(x) for x in FULL])
            self.play(LaggedStart(*[FadeIn(d, scale=1.5) for d in dots], lag_ratio=.25), run_time=8)
            self.play(dots[-1].animate.set_color(TEAL).scale(1.6), run_time=1)
            n = Text(f'{len(FULL)} samples, {len(FULL) - 1} of them empty', font_size=30, color=WHITE)
            n.next_to(at(START, RAY_Y), DOWN, buff=1.2).shift(LEFT * 2.5)
            self.play(Transform(t, caption('Most samples find nothing')), FadeIn(n), run_time=1.5)
            self.wait(17 - 12.5)

    class S4b(Scene):
        """17-38 s: the distance map, computed from the drawn scan."""
        def construct(self):
            self.add(texels(), note())
            g, labels = bricks(D0, OCC0)
            t = caption('Bricks of 4 mm')
            self.play(FadeIn(t), Create(g, lag_ratio=.01), run_time=3)
            self.wait(1.5)
            self.play(Transform(t, caption('Distance to the nearest surface brick')),
                      FadeIn(labels, lag_ratio=.01), run_time=3)
            self.wait(3)
            # The brick where the ray enters, and the empty box its distance guarantees.
            bx, by = min(int(START // BRICK), BX - 1), int(RAY_Y // BRICK)
            d = D0[by, bx]
            lo, hi = (bx - d + 1) * BRICK, (bx + d) * BRICK
            ylo, yhi = (by - d + 1) * BRICK, (by + d) * BRICK
            box = Rectangle(width=(min(hi, NX) - max(lo, 0)) * CELL, height=(min(yhi, NY) - max(ylo, 0)) * CELL,
                            stroke_color=AMBER, stroke_width=5).move_to(
                at((max(lo, 0) + min(hi, NX)) / 2, (max(ylo, 0) + min(yhi, NY)) / 2))
            self.play(g[by * BX + bx].animate.set_stroke(AMBER, 5), run_time=1)
            self.play(Transform(t, caption(f'{d} means: all of this is empty')), Create(box), run_time=2.5)
            self.wait(21 - 14)

    class S4c(Scene):
        """38-50 s: the ray jumps, lands on original samples, and finds the same hit."""
        def construct(self):
            g, labels = bricks(D0, OCC0)
            self.add(texels(), g, labels, note())
            ghosts = VGroup(*[dot(x, '#3a404a', .045) for x in FULL])
            self.add(ghosts)
            t = caption('Jump, then sample as before')
            self.play(FadeIn(t), run_time=1)
            for a, b in JUMPS:
                arc = ArcBetweenPoints(at(a, RAY_Y), at(b, RAY_Y), angle=-PI / 2.5, color=AMBER, stroke_width=4)
                self.play(Create(arc), run_time=1.2)
                self.play(FadeIn(dot(b, AMBER, .07), scale=1.6), run_time=.4)
            near = [x for x in SKIP if all(x != b for _, b in JUMPS)]
            self.play(LaggedStart(*[FadeIn(dot(x, WHITE)) for x in near], lag_ratio=.3), run_time=2)
            self.play(FadeIn(dot(HIT_S, TEAL, .09), scale=2), run_time=.8)
            n = Text(f'{len(SKIP)} samples instead of {len(FULL)}, same hit', font_size=30, color=WHITE)
            n.next_to(at(START, RAY_Y), DOWN, buff=1.2).shift(LEFT * 2.5)
            self.play(FadeIn(n), run_time=1)
            self.wait(max(.5, 12 - 5.8 - 1.6 * len(JUMPS)))

    class S4d(Scene):
        """50-68 s: the warp. A brick that looks empty can read from the brain."""
        def construct(self):
            g, labels = bricks(D0, OCC0)
            self.add(texels(), g, labels, note())
            t = caption('The warp bends each lookup')
            self.play(FadeIn(t), run_time=1)
            # Arrows: where a sample reads, not where tissue moves.
            arrows = VGroup()
            for x in np.arange(23.5, 38, 2.5):
                for y in np.arange(7.5, 21, 3):
                    dx, dy = offset(x, y)
                    if np.hypot(dx, dy) > 1:
                        arrows.add(Arrow(at(x, y), at(x + dx, y + dy), buff=0, color=AMBER, stroke_width=3,
                                         max_tip_length_to_length_ratio=.2))
            self.play(LaggedStart(*[GrowArrow(a) for a in arrows], lag_ratio=.05), run_time=3)
            self.wait(2)
            self.play(Transform(t, caption('Empty here, brain where it reads')), run_time=1.5)
            added = [(by, bx) for by in range(BY) for bx in range(BX) if OCC1[by, bx] and not OCC0[by, bx]]
            self.play(*[g[by * BX + bx].animate.set_stroke(TEAL, 3).set_fill(TEAL, .16) for by, bx in added],
                      run_time=2)
            new_g, new_labels = bricks(D1, OCC1)
            self.play(Transform(t, caption('Count those bricks as occupied')), Transform(labels, new_labels),
                      run_time=2.5)
            self.wait(18 - 12)
