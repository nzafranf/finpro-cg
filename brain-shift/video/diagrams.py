"""Method animations for the video, drawn from one axial slice of RESECT Case 1.

Every number on screen is computed here from the data the viewer uses: the surface test
(G channel >= .49), the 0.75 mm step, five halvings, the 4 mm bricks with their Chebyshev
distances, and the warp refitted from the landmarks. The slice is 2D, so each scene says so.
"""
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_cdt, map_coordinates

import case_data as cd
from make_video import (AMBER, FPS, GROUND, H, INK, QUIET, TEAL, W, ease, fade, font, speaker_tag, text)

SS = 2                                   # supersampling for smooth lines and dots
CLEAN = [False]                          # True: no labels or speaker baked in (the HyperFrames cut adds its own)
WHITE = (236, 238, 242)
GREY_DOT = (120, 126, 138)
SKIN = np.array((236, 176, 160), np.float32)   # surface colour in the viewer, roughly

M9, U9 = cd.pairs('after')[0][8], cd.pairs('after')[1][8]
Z = float(M9[2])                         # the axial slice through landmark pair 9 (MRI point)
ROW_Y = float(M9[1])                     # the ray of scenes 1-3 runs along this row, towards -x
EX, EY = np.array([1., 0, 0]), np.array([0., 1, 0])


class View:
    """Maps the slice plane (x, y in mm at height Z) to screen pixels."""

    def __init__(self, cx, cy, px):
        self.cx, self.cy, self.px = cx, cy, px

    def screen(self, x, y):
        return W / 2 + (x - self.cx) * self.px, H / 2 - (y - self.cy) * self.px

    def world(self, res=1.0):
        return cd.plane([self.cx, self.cy, Z], EX, EY, W / self.px, H / self.px, self.px * res)

    def lerp(self, other, a):
        a = float(a)
        # Interpolate the zoom geometrically so it feels even.
        return View(self.cx + (other.cx - self.cx) * a, self.cy + (other.cy - self.cy) * a,
                    self.px * (other.px / self.px) ** a)


def slice_image(view, nearest=False, tint=True, warp=None, res=1.0):
    """FLAIR of the slice as the background, the inside of the surface faintly teal.
    res < 1 samples fewer points and scales up, for frames that change every time."""
    P = view.world(res)
    if warp is not None:
        P = P + warp
    idx = cd.to_index(P).reshape(-1, 3).T
    order = 0 if nearest else 1
    flair = map_coordinates(cd.mri()[..., 2], idx, order=order, mode='constant').reshape(P.shape[:2])
    img = np.repeat((flair * 0.78)[..., None], 3, axis=2) * 255
    if tint:
        g = map_coordinates(cd.mri()[..., 1], idx, order=order, mode='constant').reshape(P.shape[:2])
        inside = g >= cd.SURFACE
        img[inside] = img[inside] * .9 + np.array(TEAL) * .1
    # Darken towards the ground so the slice sits on it.
    img = (img * .9 + np.array(GROUND) * .1).astype(np.uint8)
    if img.shape[:2] != (H, W):
        img = np.asarray(Image.fromarray(img).resize((W, H), Image.NEAREST if nearest else Image.BILINEAR))
    return img


class Frame:
    """A supersampled drawing surface over a background image."""

    _cache = {}

    def __init__(self, background):
        key = id(background)
        base = Frame._cache.get(key)
        if base is None or base[0] is not background:
            Frame._cache.clear()
            base = (background, Image.fromarray(background).resize((W * SS, H * SS), Image.NEAREST))
            Frame._cache[key] = base
        self.img = base[1].copy()
        self.d = ImageDraw.Draw(self.img)

    def line(self, a, b, fill=WHITE, width=2):
        self.d.line([(a[0] * SS, a[1] * SS), (b[0] * SS, b[1] * SS)], fill=fill, width=int(width * SS))

    def dot(self, p, r, fill, outline=None):
        x, y = p[0] * SS, p[1] * SS
        self.d.ellipse((x - r * SS, y - r * SS, x + r * SS, y + r * SS), fill=fill,
                       outline=outline, width=SS if outline else 0)

    def ring(self, p, r, fill, width=2):
        x, y = p[0] * SS, p[1] * SS
        self.d.ellipse((x - r * SS, y - r * SS, x + r * SS, y + r * SS), outline=fill, width=int(width * SS))

    def arrow(self, a, b, fill=WHITE, width=2, head=10):
        a, b = np.asarray(a, float), np.asarray(b, float)
        v = b - a
        n = np.hypot(*v)
        if n < 1e-6:
            return
        v /= n
        head = min(head, n * .6)
        base = b - v * head
        w = np.array([-v[1], v[0]]) * head * .45
        self.line(a, base, fill, width)
        pts = [tuple(b * SS), tuple((base + w) * SS), tuple((base - w) * SS)]
        self.d.polygon(pts, fill=fill)

    def rect(self, box, outline=None, fill=None, width=2):
        self.d.rectangle(tuple(v * SS for v in box), outline=outline, fill=fill, width=int(width * SS))

    def text(self, xy, s, size, fill=INK, anchor='ms'):
        self.d.text((xy[0] * SS, xy[1] * SS), s, font=font(size * SS), fill=fill, anchor=anchor)

    def backed(self, xy, s, size, fill=INK, anchor='ms'):
        """Text on a small box of the ground colour, readable over the slice."""
        fnt = font(size * SS)
        box = self.d.textbbox((xy[0] * SS, xy[1] * SS), s, font=fnt, anchor=anchor)
        pad = 10 * SS
        self.d.rounded_rectangle((box[0] - pad, box[1] - pad * .7, box[2] + pad, box[3] + pad * .7), 6 * SS,
                                 fill=GROUND)
        self.d.text((xy[0] * SS, xy[1] * SS), s, font=fnt, fill=fill, anchor=anchor)

    def done(self):
        return np.asarray(self.img.reduce(SS))


def caption(f, label, note='2D slice of the scan, RESECT Case 1'):
    """A label at the top, as above a pane, and a quiet note at the bottom right."""
    if CLEAN[0]:
        return
    if label:
        f.backed((W / 2, 52), label, 30)
    if note:
        f.backed((W - 48, H - 40), note, 22, QUIET, 'rs')


def finish(f, who):
    img = f.done()
    if who and not CLEAN[0]:
        pil = Image.fromarray(img)
        speaker_tag(ImageDraw.Draw(pil), who)
        img = np.asarray(pil)
    return img


# ----------------------------------------------------------------------------- one ray

def march(y=ROW_Y, x0=None):
    """The viewer's march along one row towards -x: sample positions and the refined hit."""
    if x0 is None:
        x0 = cd.asset()['center'][0] + (cd.asset()['n'] - 1) / 2       # the volume's right face
    xs = x0 - cd.STEP * np.arange(0, 400)
    g = cd.sample(np.stack([xs, np.full_like(xs, y), np.full_like(xs, Z)], -1), 1)
    hit = int(np.argmax(g >= cd.SURFACE))
    if g[hit] < cd.SURFACE:
        return xs, g, None, []
    # landmark-shader.js: keep t inside, halve towards the outside sample five times.
    inside, outside, halves = xs[hit], xs[hit - 1], []
    for _ in range(cd.REFINE):
        mid = (inside + outside) / 2
        val = float(cd.sample(np.array([mid, y, Z]), 1))
        halves.append((outside, inside, mid, val >= cd.SURFACE))
        if val >= cd.SURFACE:
            inside = mid
        else:
            outside = mid
    return xs[:hit + 1], g[:hit + 1], inside, halves


def camera_glyph(f, p, size=34):
    """A small orthographic camera at the right, looking left."""
    x, y = p
    f.rect((x, y - size * .45, x + size * 1.2, y + size * .45), outline=WHITE, width=2)
    f.line((x, y - size * .45), (x - size * .5, y - size * .75), WHITE, 2)
    f.line((x, y + size * .45), (x - size * .5, y + size * .75), WHITE, 2)
    f.line((x - size * .5, y - size * .75), (x - size * .5, y + size * .75), WHITE, 2)


def part3_drawing_a_volume(clip, who):
    """S1: a ray steps through the grid at 0.75 mm, stops at the surface and halves the gap five times."""
    xs, g, hit, halves = march()
    x_right = xs[0]
    near = View(xs[-1] + 18, ROW_Y + 2, 30)          # 64 mm wide: the voxels are visible
    cam = near.screen(x_right + 2.2, ROW_Y)
    bg_near = slice_image(near, nearest=True)
    n_dots = len(xs)

    def ray_frame(t, shown, label, view=near, bg=bg_near):
        f = Frame(bg)
        caption(f, label)
        camera_glyph(f, (cam[0], cam[1]))
        if shown:
            end = view.screen(xs[min(shown, n_dots) - 1], ROW_Y)
            f.line((cam[0] - 18, cam[1]), end, WHITE, 2)
            for k in range(min(shown, n_dots)):
                inside = g[k] >= cd.SURFACE
                f.dot(view.screen(xs[k], ROW_Y), 6, TEAL if inside else GREY_DOT)
        return f

    # 0-15 s: the grid.
    for i in range(15 * FPS):
        t = i / FPS
        f = ray_frame(t, 0, 'An MRI is a grid of values, 1 mm apart')
        clip.add(fade(finish(f, who), min(1, (t + 1 / FPS) / .6)))
    # 15-35 s: one ray, a sample every 0.75 mm, until the first one inside.
    for i in range(20 * FPS):
        t = i / FPS
        shown = int(np.clip((t - 1) / 15, 0, 1) * n_dots)
        f = ray_frame(t, shown, 'One sample every 0.75 mm' if shown < n_dots else 'The first sample inside the surface')
        clip.add(finish(f, who))
    # 35-47 s: zoom into the last step and halve it five times.
    a, b = xs[-2], xs[-1]
    far = View((a + b) / 2, ROW_Y, 900)                  # the last 0.75 mm fills most of the width
    for i in range(12 * FPS):
        t = i / FPS
        z = ease(t / 2.5)
        view = near.lerp(far, z)
        f = Frame(slice_image(view, res=.5))
        caption(f, 'Halve the last step five times' if t > 2.5 else 'The surface lies inside the last step')
        f.dot(view.screen(a, ROW_Y), 7, GREY_DOT)
        f.dot(view.screen(b, ROW_Y), 7, TEAL)
        done = int(np.clip((t - 3) / 1.6, 0, cd.REFINE))
        for k in range(done):
            lo, hi, mid, inside = halves[k]
            f.dot(view.screen(mid, ROW_Y), 6, TEAL if inside else GREY_DOT)
        if done:
            lo, hi, mid, inside = halves[done - 1]
            keep = (lo, mid) if inside else (mid, hi)
            p, q = view.screen(min(keep), ROW_Y), view.screen(max(keep), ROW_Y)
            f.line((p[0], p[1] - 26), (q[0], q[1] - 26), AMBER, 3)
            f.text(((p[0] + q[0]) / 2, p[1] - 40), f'{abs(hi - lo) / 2:.3f} mm', 22, AMBER)
        if t > 3 + 1.6 * cd.REFINE:
            f.ring(view.screen(hit, ROW_Y), 16, WHITE, 2)
            f.text((W / 2, H - 120), f'hit at {xs[0] - hit:.2f} mm along the ray', 26)
        clip.add(finish(f, who))
    # 47-60 s: one ray per pixel, parallel, each ending at its own hit; the pixel column fills in.
    wide = View(xs[-1] + 4, ROW_Y + 8, 9)
    bg_wide = slice_image(wide)
    top, bottom = wide.cy + (H / 2 - 120) / wide.px, wide.cy - (H / 2 - 120) / wide.px
    rows = np.linspace(top, bottom, 72)
    marches = [march(y) for y in rows]
    for i in range(13 * FPS):
        t = i / FPS
        f = Frame(bg_wide)
        caption(f, 'One ray per pixel')
        k_shown = int(np.clip(t / 8, 0, 1) * len(rows))
        x_strip = W - 140
        f.text((x_strip + 20, 104), 'pixels', 22, QUIET)
        for y, (rx, rg, rhit, _) in zip(rows[:k_shown], marches[:k_shown]):
            sy = wide.screen(0, y)[1]
            end_x = rhit if rhit is not None else rx[-1]
            f.line((x_strip - 10, sy), wide.screen(end_x, y), (200, 204, 212), 1)
            if rhit is not None:
                # Lambert shading with the light at the camera, normal from the brightness gradient.
                h = .85
                gx = cd.sample(np.array([rhit - h, y, Z]), 1) - cd.sample(np.array([rhit + h, y, Z]), 1)
                gy = cd.sample(np.array([rhit, y - h, Z]), 1) - cd.sample(np.array([rhit, y + h, Z]), 1)
                n = np.array([gx, gy]) / max(1e-6, np.hypot(gx, gy))
                shade = max(.12, float(n[0]))
                colour = tuple(int(v) for v in SKIN * shade)
                f.dot(wide.screen(rhit, y), 3, TEAL)
            else:
                colour = GROUND
            step = (rows[0] - rows[1]) * wide.px
            f.rect((x_strip, sy - step / 2, x_strip + 40, sy + step / 2), fill=colour)
        clip.add(fade(finish(f, who), min(1, (13 - t) / .6)))


# ----------------------------------------------------------------------------- the warp

def part4_warping(clip, who):
    """S2: a sample at p reads the scan at p + amount * D(p). The lookup moves, the picture follows."""
    m, u = cd.pairs('after')
    centre = (M9[:2] + U9[:2]) / 2
    view = View(centre[0] + 4, centre[1], 11)
    P = view.world()
    D = cd.offset(P.reshape(-1, 3)).reshape(P.shape)
    grid = []
    for gx in np.arange(view.cx - 80, view.cx + 81, 7):
        for gy in np.arange(view.cy - 44, view.cy + 45, 7):
            p = np.array([gx, gy, Z])
            d = cd.offset(p[None])[0]
            if np.hypot(d[0], d[1]) > .35:
                grid.append((p, d))
    # The sample used to explain the lookup: the grid point that moves most in this plane.
    p0, d0 = max(grid, key=lambda pd: np.hypot(pd[1][0], pd[1][1]))
    bg = slice_image(view, tint=False)

    def arrows(f, alpha):
        col = tuple(int(c * alpha + g * (1 - alpha)) for c, g in zip(WHITE, GROUND))
        for p, d in grid:
            a = view.screen(p[0], p[1])
            b = view.screen(p[0] + d[0], p[1] + d[1])
            f.arrow(a, b, col, 1.6, 9)

    # 0-15 s: the offset at each point.
    for i in range(15 * FPS):
        t = i / FPS
        f = Frame(bg)
        caption(f, 'Estimated offset D(p) from the landmarks, after resection')
        arrows(f, min(1, max(0, (t - 1.5) / 2)))
        clip.add(fade(finish(f, who), min(1, (t + 1 / FPS) / .6)))
    # 15-30 s: one sample p reads the scan at p + D(p).
    q = p0 + d0
    for i in range(15 * FPS):
        t = i / FPS
        f = Frame(bg)
        caption(f, 'A sample at p reads the scan at p + D(p)')
        arrows(f, .35)
        a, b = view.screen(p0[0], p0[1]), view.screen(q[0], q[1])
        f.arrow(a, b, AMBER, 3, 14)
        f.dot(a, 7, TEAL)
        f.ring(b, 10, AMBER, 3)
        f.text((a[0], a[1] + 36), 'p', 26, TEAL)
        f.text((b[0], b[1] - 22), 'reads here', 24, AMBER)
        clip.add(finish(f, who))
    # 30-50 s: every pixel does that at once; the amount goes from 0 to 100%.
    for i in range(20 * FPS):
        t = i / FPS
        amount = ease((t - 2) / 14)
        f = Frame(slice_image(view, tint=False, warp=amount * D[::2, ::2], res=.5))
        caption(f, f'Every sample reads at p + {amount:.0%} · D(p)')
        arrows(f, .35 * (1 - amount) + .1)
        clip.add(finish(f, who))
    # 50-60 s: the landmarks the warp came from, on this slice's height.
    warped = slice_image(view, tint=False, warp=D)
    for i in range(10 * FPS):
        t = i / FPS
        f = Frame(warped)
        caption(f, 'The ultrasound point reads the MRI where the expert marked it')
        a, b = view.screen(U9[0], U9[1]), view.screen(M9[0], M9[1])
        f.arrow(a, b, WHITE, 2, 12)
        f.ring(a, 11, TEAL, 3)
        f.ring(b, 11, AMBER, 3)
        f.text((a[0], a[1] + 40), 'ultrasound point', 22, TEAL)
        f.text((b[0], b[1] - 24), 'MRI point', 22, AMBER)
        f.text((W / 2, H - 100), f'pair 9, projected onto this slice · {np.linalg.norm(M9 - U9):.1f} mm apart in 3D', 22, QUIET)
        clip.add(fade(finish(f, who), min(1, (10 - t) / .6)))


# ----------------------------------------------------------------------------- skipping

BRICK = 4.0     # mm, as in occupancy.js


def bricks(view_box, warp_aware=False):
    """Occupancy and Chebyshev distance of 4 mm bricks in the slice. 2D version of occupancy.js."""
    x0, x1, y0, y1 = view_box
    nx, ny = int(np.ceil((x1 - x0) / BRICK)), int(np.ceil((y1 - y0) / BRICK))
    fine = 4                                   # samples per mm inside each brick
    xs = x0 + (np.arange(nx * BRICK * fine) + .5) / fine
    ys = y0 + (np.arange(ny * BRICK * fine) + .5) / fine
    P = np.stack(np.meshgrid(xs, ys, indexing='xy'), -1)
    P3 = np.concatenate([P, np.full(P.shape[:2] + (1,), Z)], -1)
    g = cd.sample(P3, 1) >= cd.SURFACE
    occ = g.reshape(ny, int(BRICK * fine), nx, int(BRICK * fine)).any(axis=(1, 3))
    reach = np.zeros((ny, nx))
    if warp_aware:
        # A brick is only empty if every place the warp can make it look is empty.
        for j in range(ny):
            for i in range(nx):
                c = np.array([x0 + (i + .5) * BRICK, y0 + (j + .5) * BRICK, Z])
                corners = c + np.array([[dx, dy, 0] for dx in (-2, 0, 2) for dy in (-2, 0, 2)])
                reach[j, i] = np.linalg.norm(cd.offset(corners), axis=1).max()
        grown = occ.copy()
        for j in range(ny):
            for i in range(nx):
                if reach[j, i] > .05 and not occ[j, i]:
                    r = int(np.ceil(reach[j, i] / BRICK))
                    if occ[max(0, j - r):j + r + 1, max(0, i - r):i + r + 1].any():
                        grown[j, i] = True
        occ = grown
    dist = distance_transform_cdt(~occ, metric='chessboard')
    return occ, dist, reach


def part6_skipping(clip, who):
    """S4: bricks store the distance to the nearest brick that may hold the surface; the ray jumps."""
    view = View(52, ROW_Y + 1, 10.5)
    half_w, half_h = W / 2 / view.px, H / 2 / view.px
    x0, y0 = view.cx - half_w, view.cy - half_h
    box = (x0, x0 + 2 * half_w, y0, y0 + 2 * half_h)
    occ, dist, _ = bricks(box)
    occ_w, dist_w, reach = bricks(box, warp_aware=True)
    bg = slice_image(view)
    xs, g, hit, _ = march()
    n = len(xs)

    def brick_of(x, y):
        return int((y - y0) // BRICK), int((x - x0) // BRICK)

    # The march with skipping: at a sample in an empty brick with distance d, every brick within
    # d - 1 is empty, so jump to the first original sample outside that box.
    jumps, k = [0], 0
    while k < n - 1:
        j, i = brick_of(xs[k], ROW_Y)
        d = dist[j, i] if 0 <= j < dist.shape[0] and 0 <= i < dist.shape[1] else 0
        nxt = k + 1
        if d > 1:
            lo_x = x0 + (i - (d - 1)) * BRICK
            while nxt < n - 1 and xs[nxt] >= lo_x:
                nxt += 1
        k = nxt
        jumps.append(k)

    def draw_bricks(f, distances, occupied, alpha=1., changed=None):
        for j in range(occupied.shape[0]):
            for i in range(occupied.shape[1]):
                bx, by = x0 + i * BRICK, y0 + j * BRICK
                a, b = view.screen(bx, by + BRICK), view.screen(bx + BRICK, by)
                col = (52, 58, 70)
                f.rect((a[0], a[1], b[0], b[1]), outline=tuple(int(c * alpha + q * (1 - alpha)) for c, q in zip(col, GROUND)), width=1)
                if not occupied[j, i] and alpha > .5:
                    hot = changed is not None and changed[j, i]
                    f.text(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 7), str(min(distances[j, i], 9)), 17,
                           AMBER if hot else (150, 156, 168))
                elif occupied[j, i] and changed is not None and changed[j, i]:
                    f.rect((a[0] + 2, a[1] + 2, b[0] - 2, b[1] - 2), outline=AMBER, width=2)

    cam = view.screen(xs[0] + 1.5, ROW_Y)

    def ray(f, upto, positions, label):
        end = view.screen(xs[positions[min(upto, len(positions)) - 1]], ROW_Y)
        f.line((cam[0], cam[1]), end, WHITE, 2)
        for k in positions[:upto]:
            f.dot(view.screen(xs[k], ROW_Y), 4.5, TEAL if g[k] >= cd.SURFACE else GREY_DOT)
        f.text((W - 60, 104), label, 24, INK, 'rs')

    # 0-17 s: the plain march; almost every sample is in empty space.
    for i in range(17 * FPS):
        t = i / FPS
        f = Frame(bg)
        caption(f, 'Most samples find nothing')
        upto = max(1, int(np.clip((t - 1) / 12, 0, 1) * n))
        ray(f, upto, list(range(n)), f'{upto} samples')
        clip.add(fade(finish(f, who), min(1, (t + 1 / FPS) / .6)))
    # 17-38 s: bricks and their distances; one brick with 3 and the empty box around it.
    pick = None
    for j in range(dist.shape[0]):
        for i in range(dist.shape[1]):
            if dist[j, i] == 3 and pick is None and x0 + i * BRICK > view.cx + 4:
                pick = (j, i)
    for i in range(21 * FPS):
        t = i / FPS
        f = Frame(bg)
        caption(f, 'Each 4 mm brick stores the distance to the nearest brick that may hold the surface')
        draw_bricks(f, dist, occ, min(1, t / 1.5))
        if pick and t > 8:
            j, i_ = pick
            a = view.screen(x0 + (i_ - 2) * BRICK, y0 + (j + 3) * BRICK)
            b = view.screen(x0 + (i_ + 3) * BRICK, y0 + (j - 2) * BRICK)
            f.rect((a[0], a[1], b[0], b[1]), outline=AMBER, width=3)
            c = view.screen(x0 + (i_ + .5) * BRICK, y0 + (j + .5) * BRICK)
            f.text((c[0], b[1] + 30), 'all empty', 22, AMBER)
        clip.add(finish(f, who))
    # 38-50 s: the ray jumps, and lands on the original samples.
    for i in range(12 * FPS):
        t = i / FPS
        f = Frame(bg)
        caption(f, 'Jump, and land on one of the original samples')
        draw_bricks(f, dist, occ, .9)
        upto = max(1, int(np.clip((t - .5) / 8, 0, 1) * len(jumps)))
        for k in range(n):                      # the plain samples, faint, for comparison
            f.dot(view.screen(xs[k], ROW_Y), 2, (70, 76, 88))
        ray(f, upto, jumps, f'{upto} samples instead of {n}')
        clip.add(finish(f, who))
    # 50-68 s: the warp can make an empty brick look into the brain, so the map is built for it.
    changed = occ_w & ~occ
    dchanged = (dist_w != dist) & ~occ_w
    js, is_ = np.nonzero(changed)
    for i in range(18 * FPS):
        t = i / FPS
        f = Frame(bg)
        caption(f, 'With the warp, a brick is empty only if everywhere it can look is empty')
        show_new = t > 7
        draw_bricks(f, dist_w if show_new else dist, occ_w if show_new else occ, .9,
                    (changed | dchanged) if show_new else None)
        if len(js) and t > 2:
            j, i_ = js[0], is_[0]
            c = np.array([x0 + (i_ + .5) * BRICK, y0 + (j + .5) * BRICK])
            r = reach[j, i_]
            a = view.screen(c[0] - BRICK / 2 - r, c[1] + BRICK / 2 + r)
            b = view.screen(c[0] + BRICK / 2 + r, c[1] - BRICK / 2 - r)
            f.rect((a[0], a[1], b[0], b[1]), outline=AMBER, width=2)
            d = cd.offset(np.array([[c[0], c[1], Z]]))[0]
            f.arrow(view.screen(*c), view.screen(c[0] + d[0], c[1] + d[1]), AMBER, 2.5, 10)
        clip.add(fade(finish(f, who), min(1, (18 - t) / .6)))
    return {'plain': n, 'skip': len(jumps)}


# ----------------------------------------------------------------------------- the normal

def part7_normal(clip, who, seconds=20):
    """S5: brightness around the hit; the direction it falls fastest is the normal."""
    xs, g, hit, _ = march()
    view = View(hit + .4, ROW_Y, 260)
    bg = slice_image(view)
    h = .85                                    # gradientMM in landmark-view.js
    p = np.array([hit, ROW_Y, Z])
    vals = {k: float(cd.sample(p + np.array(o), 1)) for k, o in
            {'-x': (-h, 0, 0), '+x': (h, 0, 0), '-y': (0, -h, 0), '+y': (0, h, 0)}.items()}
    gx, gy = vals['-x'] - vals['+x'], vals['-y'] - vals['+y']      # brightness falls along +n
    n = np.array([gx, gy]) / np.hypot(gx, gy)
    light = np.array([1., 0.])                                     # from the camera, on the right
    for i in range(seconds * FPS):
        t = i / FPS
        f = Frame(bg)
        caption(f, 'Brightness falls fastest straight out of the surface' if t < 13 else 'Light: the cosine between normal and light')
        c = view.screen(p[0], p[1])
        f.dot(c, 9, TEAL)
        if t > 2:
            for k, o in {'-x': (-h, 0), '+x': (h, 0), '-y': (0, -h), '+y': (0, h)}.items():
                q = view.screen(p[0] + o[0], p[1] + o[1])
                f.dot(q, 7, WHITE)
                f.text((q[0], q[1] - 18 if o[1] >= 0 else q[1] + 34), f'{vals[k]:.2f}', 22, INK)
        L = 150
        if t > 6:
            f.arrow(c, (c[0] + gx / abs(gx or 1) * L * min(1, abs(gx) / max(abs(gx), abs(gy))), c[1]), (150, 156, 168), 2, 12)
            f.arrow(c, (c[0], c[1] - gy / abs(gy or 1) * L * min(1, abs(gy) / max(abs(gx), abs(gy)))), (150, 156, 168), 2, 12)
        if t > 9:
            f.arrow(c, (c[0] + n[0] * L * 1.4, c[1] - n[1] * L * 1.4), TEAL, 3.5, 16)
            f.text((c[0] + n[0] * L * 1.6, c[1] - n[1] * L * 1.6 - 10), 'normal', 24, TEAL)
        if t > 13:
            f.arrow((c[0] + L * 1.9, c[1] - 120), (c[0] + L * .45, c[1] - 30), AMBER, 3, 14)
            f.text((c[0] + L * 1.95, c[1] - 130), 'light', 24, AMBER, 'ls')
            f.text((W / 2, H - 110), f'brightness = cos θ = {max(0, float(n @ light)):.2f}', 28)
        clip.add(fade(finish(f, who), min(1, (t + 1 / FPS) / .5, (seconds - t) / .5)))
