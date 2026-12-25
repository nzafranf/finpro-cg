"""Figure 2 of the report: one frame of the renderer, drawn on the Case 1 data.

The slices, outlines, displacement arrows, brick distances, ray jumps, samples
and the normal are computed from resect-case1.js. Only the arrow scale in the
last panel is exaggerated, as in the viewer.
"""
import base64
import io
import json
from pathlib import Path

import numpy as np
from PIL import Image
from matplotlib.patches import FancyArrowPatch, Rectangle, Circle
from matplotlib.patheffects import withStroke
from scipy.ndimage import binary_fill_holes, distance_transform_cdt, gaussian_filter, map_coordinates

ROOT = Path(__file__).resolve().parent
INK, MUTED = '#1f2328', '#6a7178'
BLUE, RED, TEAL, AMBER, ORANGE = '#1f6fd6', '#d62839', '#00997f', '#f0981e', '#ee7b30'
EDGE = '#8a5a4e'
HALO = [withStroke(linewidth=1.8, foreground='white')]


class Case:
    def __init__(self, stage='after'):
        text = (ROOT/'resect-case1.js').read_text(encoding='utf-8')
        d = json.loads(text[text.index('const RESECT = ')+15:].rstrip().rstrip(';'))
        def volume(src, n):
            a = np.asarray(Image.open(io.BytesIO(base64.b64decode(src.split(',')[1]))).convert('RGB'))
            return a.reshape(n, n, n, 3)                 # z, y, x, channel
        self.n, self.grid = d['n'], d['grid']
        self.center = np.array(d['center'])
        self.mri = volume(d['mri'], self.n)
        s = d[stage]
        self.fcenter, self.spacing, self.unit = np.array(s['center']), s['spacing'], s['unit']
        self.field = volume(s['field'], self.grid)
        self.points = np.array(s['points'])

    def sample(self, p, channel):
        i = (p-self.center)+self.n/2-.5
        return map_coordinates(self.mri[..., channel].astype('f4'), np.moveaxis(i[..., ::-1], -1, 0), order=1)/255

    def offset(self, p):
        i = (p-self.fcenter)/self.spacing+self.grid/2-.5
        at = np.moveaxis(i[..., ::-1], -1, 0)
        return np.stack([map_coordinates(self.field[..., c].astype('f4'), at, order=1, cval=128)-128 for c in range(3)], -1)*self.unit

    def warped(self, p, channel):
        return self.sample(p+self.offset(p), channel)

    def swept_distance(self, size=4, pad=.05, level=123):
        """The swept brick map of occupancy.js."""
        b, n = self.n//size, self.n
        extent = self.grid*self.spacing
        f = self.field.astype(int)-128
        ranges = []
        for c in range(3):
            texel = lambda mm: (.5+(mm-n/2+self.center[c]-self.fcenter[c])/extent)*self.grid-.5
            clamp = lambda i: int(np.clip(i, 0, self.grid-1))
            ranges.append([(clamp(np.floor(texel(k*size-pad))), clamp(np.floor(texel((k+1)*size+pad))+1)) for k in range(b)])
        def reduce(pick):
            a = f
            for axis, r in ((0, ranges[2]), (1, ranges[1]), (2, ranges[0])):
                a = np.stack([pick(np.take(a, range(lo, hi+1), axis), axis=axis) for lo, hi in r], axis)
            return a
        low, high = np.minimum(0, reduce(np.min))*self.unit, np.maximum(0, reduce(np.max))*self.unit
        sums = np.pad((self.mri[..., 1] >= level).astype(np.int64), ((1, 0),)*3).cumsum(0).cumsum(1).cumsum(2)
        z, y, x = np.indices((b, b, b))
        lo, hi = [], []
        for c, at in enumerate((x, y, z)):
            lo.append(np.clip(np.floor(at*size-pad+low[..., c]-.5), 0, n).astype(int))
            hi.append(np.clip(np.floor((at+1)*size+pad+high[..., c]-.5)+2, 0, n).astype(int))
        q = lambda X, Y, Z: sums[Z, Y, X]
        (a0, a1, a2), (b0, b1, b2) = lo, hi
        count = (q(b0, b1, b2)-q(a0, b1, b2)-q(b0, a1, b2)-q(b0, b1, a2)+q(a0, a1, b2)+q(a0, b1, a2)+q(b0, a1, a2)-q(a0, a1, a2))
        return distance_transform_cdt(count <= 0, metric='chessboard')


def draw(fig, axes):
    case = Case()
    m, u = case.points[8, :3], case.points[8, 3:]        # pair 9
    a = (u-m)/np.linalg.norm(u-m)
    up = np.array([0, 0, 1.]) if abs(a[2]) <= .94 else np.array([0, 1., 0])
    n = np.cross(a, up); n /= np.linalg.norm(n)
    if n[0] < 0:
        n = -n
    b = (m+u)/2
    arrow = lambda ax, p, q, color, lw=.9, size=5, z=6, **k: ax.add_patch(FancyArrowPatch(
        p, q, arrowstyle=f'-|>,head_length={size*.45},head_width={size*.2}', lw=lw, color=color, shrinkA=0, shrinkB=0, zorder=z,
        mutation_scale=1, joinstyle='miter', capstyle='butt', **k))

    def frame(ax, x0, x1, y0):
        ax.set_xlim(x0, x1); ax.set_ylim(y0, y0+(x1-x0)*ASPECT); ax.set_aspect('equal')
        ax.set_xticks([]); ax.set_yticks([])
        for s in ax.spines.values():
            s.set_visible(True); s.set_color('#c9cdd2'); s.set_linewidth(.5)

    ASPECT = .74

    def plane(origin, ex, ey, x0, x1, y0, step):
        xs = np.arange(x0, x1+step/2, step); ys = np.arange(y0, y0+(x1-x0)*ASPECT+step/2, step)
        X, Y = np.meshgrid(xs, ys)
        return X, Y, origin+X[..., None]*ex+Y[..., None]*ey

    def tissue(ax, P, X, Y, fade=None, warped=True):
        """MRI inside the head, white paper outside."""
        get = case.warped if warped else case.sample
        gray, surf = get(P, 0), get(P, 1)
        mask = gaussian_filter(binary_fill_holes(surf > .3).astype('f4'), .8)
        tone = np.clip(1.25*gray, 0, 1)**.9
        dark, light = np.array([.42, .33, .33]), np.array([1., .955, .925])
        rgb = dark+(light-dark)*tone[..., None]
        if fade is not None:
            mask = mask*fade
        ax.imshow(1-mask[..., None]*(1-rgb), extent=(X[0, 0], X[0, -1], Y[0, 0], Y[-1, 0]), origin='lower', interpolation='bilinear', zorder=0)
        return surf

    # 1 Camera: the plane through a (across) and n (up), so the cut is a line.
    ax = axes[0]; frame(ax, -62, 62, -58)
    X, Y, P = plane(b, a, n, -62, 62, -58, .4)
    tissue(ax, P, X, Y, fade=np.where(Y > 0, .22, 1))
    ax.plot([-62, 62], [0, 0], color=INK, lw=.8, ls=(0, (4, 2.2)), zorder=4)
    half = np.linalg.norm(u-m)/2
    for x in (-24, -12, 0, 12, 24):
        arrow(ax, (x+9, 29), (x, .6), BLUE, lw=.65, size=4, z=3)
    arrow(ax, (-40, 0), (-40, 17), INK, lw=.9); ax.text(-47.5, 9, '$n$', path_effects=HALO)
    arrow(ax, (42.6, 8.5), (48, 25.5), INK, lw=.9); ax.text(50, 19, '$e$', path_effects=HALO)
    for x, c, t in ((-half, AMBER, '$m$'), (half, TEAL, '$u$')):
        ax.scatter(x, 0, s=17, color=c, ec='white', lw=.6, zorder=8)
        ax.text(x+(-1 if x < 0 else 1)*3.5, -10.5, t, ha='center', zorder=8, path_effects=HALO)

    # 2 Skipping: an axial slice with the swept distances, and one marched row.
    ax = axes[1]
    dist = case.swept_distance()
    size = 4
    iz = int((b[2]-case.center[2]+case.n/2)//size)
    zc = case.center[2]-case.n/2+(iz+.5)*size
    side = 1 if b[0] > case.center[0] else -1            # enter on the side of the landmarks
    ex = np.array([-side, 0, 0.]); ey = np.array([0, 1., 0])
    origin = np.array([case.center[0]+side*case.n/2, case.center[1]-case.n/2, zc])
    width, step = 72., .75
    column = lambda k: case.n//size-1-k if side > 0 else k

    def march(j):
        yr = (j+.5)*size
        read = lambda x: float(case.warped((origin+x*ex+yr*ey)[None], 1)[0])
        s, visited, jumps = .3, [], []
        while s < width:
            visited.append(s)
            if read(s) >= .49:
                return yr, read, visited, jumps
            d = int(dist[iz, j, column(int(s//size))])
            hop = max(1, int(np.ceil(((int(s//size)+d)*size-s-.01)/step))) if d else 1
            if hop > 1:
                jumps.append((s, s+hop*step))
            s += hop*step
        return None
    # Of the rows that hit the surface inside the window, show the one with most jumps.
    rays = [(len(got[3]), -abs(j-case.n//size/2), j, got) for j in range(8, case.n//size-8) if (got := march(j)) and got[2][-1] < 52]
    _, _, j, (yr, line, visited, jumps) = max(rays, key=lambda v: v[:2])
    y0 = (j-6)*size
    frame(ax, 0, width, y0)
    X, Y, P = plane(origin, ex, ey, 0, width, y0, .3)
    surf = tissue(ax, P, X, Y)
    ax.contour(X, Y, surf, levels=[.49], colors=[EDGE], linewidths=.55, zorder=2)
    tint = {1: '#dceafb', 2: '#c3dbf7', 3: '#a9ccf2', 4: '#8fbcec'}
    for jj in range(int(y0//size), int((y0+width*ASPECT)//size)+1):
        for k in range(int(width//size)):
            d = int(dist[iz, jj, column(k)])
            if d:
                ax.add_patch(Rectangle((k*size, jj*size), size, size, fc=tint.get(d, '#79adE5'.lower()), ec='white', lw=.45, zorder=1))
                ax.text((k+.5)*size, (jj+.5)*size, str(d), ha='center', va='center', fontsize=4.3, color='#4a78ad', zorder=1, clip_on=True)
            else:
                ax.add_patch(Rectangle((k*size, jj*size), size, size, fc='none', ec='#d8c4bd', lw=.3, zorder=1))
    ax.plot([0, visited[-1]], [yr, yr], color=BLUE, lw=.8, zorder=5)
    ax.scatter(visited, [yr]*len(visited), s=4.5, color=BLUE, lw=0, zorder=6)
    ax.scatter(visited[-1], yr, s=17, color=RED, ec='white', lw=.6, zorder=8)
    for x0, x1 in jumps:
        arrow(ax, (x0, yr+.6), (x1, yr+.6), BLUE, lw=.8, size=4, z=6, connectionstyle='arc3,rad=-.5')
    ax.text(1.2, yr-5.2, '$p(s)$', color=BLUE, zorder=8, path_effects=HALO)
    print('ray: %d visited samples, %d jumps, hit after %.1f mm' % (len(visited), len(jumps), visited[-1]))

    # 3 Warped lookup around pair 9: p is u and p + D(p) is m.
    ax = axes[2]; frame(ax, -24, 24, -17.5)
    ey3 = np.cross(n, a)
    X, Y, P = plane(b, a, ey3, -24, 24, -17.5, .2)
    surf = tissue(ax, P, X, Y)
    old = case.sample(P, 0); new = case.warped(P, 0)
    lev = [float(np.median(new[surf > .5]))]
    old, new = gaussian_filter(old, 4), gaussian_filter(new, 4)
    ax.contour(X, Y, old, levels=lev, colors=[MUTED], linewidths=.7, linestyles=[(0, (2.5, 1.6))], zorder=2)
    ax.contour(X, Y, new, levels=lev, colors=[EDGE], linewidths=.9, zorder=2)
    for x in np.arange(-20, 21, 8):
        for y in np.arange(-13, 16, 7):
            o = case.offset((b+x*a+y*ey3)[None])[0]; v = np.array([o@a, o@ey3])
            if np.linalg.norm(v) > 1 and (abs(y) > 3 or abs(x) > 10):
                arrow(ax, (x, y), (x+v[0]*.62, y+v[1]*.62), '#4b5563', lw=.5, size=3, z=4)
    arrow(ax, (half, 0), (-half+.6, 0), RED, lw=1.3, size=6, z=7)
    ax.scatter(half, 0, s=17, color=BLUE, ec='white', lw=.6, zorder=8); ax.scatter(-half, 0, s=17, color=RED, ec='white', lw=.6, zorder=8)
    ax.text(half+1.6, .9, '$p$', color=BLUE, zorder=9, path_effects=HALO)
    ax.text(-half-.5, -4.6, '$p+tD(p)$', color=RED, ha='center', zorder=9, path_effects=HALO)

    # 4 Hit and shading: the end of the same ray, enlarged.
    ax = axes[3]
    hit = visited[-1]
    lo, hi = hit-step, hit
    for _ in range(5):
        mid = (lo+hi)/2
        lo, hi = (lo, mid) if line(mid) >= .49 else (mid, hi)
    wide = 19.
    x0, y4 = hi-10.2, yr-3.4
    frame(ax, x0, x0+wide, y4)
    X, Y, P = plane(origin, ex, ey, x0, x0+wide, y4, .07)
    surf = case.warped(P, 1)
    ax.contourf(X, Y, surf, levels=[.0, .1, .2, .3, .4, .49, .6, .7, .85, 1.01],
                colors=['#ffffff', '#fbf5f3', '#f7ebe7', '#f3e1db', '#eed6ce', '#e3bfb3', '#dcb1a3', '#d5a494', '#cf9988'], zorder=0)
    ax.contour(X, Y, surf, levels=[.49], colors=[EDGE], linewidths=1.0, zorder=2)
    xs = [v for v in visited if v > x0]
    ax.plot([x0, hi], [yr, yr], color=BLUE, lw=.8, zorder=4)
    ax.scatter(xs[:-1], [yr]*(len(xs)-1), s=6, color=BLUE, lw=0, zorder=5)
    ax.scatter(xs[-1], yr, s=8, fc='white', ec=BLUE, lw=.7, zorder=5)
    eps = .85
    at = lambda dx, dy: float(case.warped((origin+(hi+dx)*ex+(yr+dy)*ey)[None], 1)[0])
    g = np.array([at(-eps, 0)-at(eps, 0), at(0, -eps)-at(0, eps)]); N = g/np.linalg.norm(g)
    for dx, dy in ((eps, 0), (-eps, 0), (0, eps), (0, -eps)):
        ax.scatter(hi+dx, yr+dy, s=5, color=INK, lw=0, zorder=6)
    arrow(ax, (hi, yr), (hi+3.6*N[0], yr+3.6*N[1]), INK, lw=1.0, size=5.5, z=7)
    ax.text(hi+4.5*N[0], yr+4.5*N[1], '$N$', ha='center', va='center', zorder=8, path_effects=HALO)
    L = np.array([-.55, 1.]); L /= np.linalg.norm(L)     # toward the light, on the camera side
    if abs(np.degrees(np.arccos(np.clip(L@N, -1, 1)))) < 25:
        L = np.array([-.25, 1.]); L /= np.linalg.norm(L)
    for r in np.linspace(1.6, 10.6, 6):
        q = np.array([hi, yr])+r*L
        if q[1] < y4+wide*ASPECT-.3:
            ax.scatter(*q, s=7, color=ORANGE, lw=0, zorder=6)
    ax.text(hi+5.1*L[0]+.7, yr+5.1*L[1]-.2, 'light', color=ORANGE, zorder=8, path_effects=HALO)
    ax.scatter(hi, yr, s=19, color=RED, ec='white', lw=.6, zorder=9)
    ax.text(x0+wide-.5, y4+.6, '$S_t=0.49$', color=EDGE, ha='right', zorder=8, path_effects=HALO)

    # 5 Comparison pass: the head outline of panel 1 from above. The arrow is illustrative.
    ax = axes[4]; frame(ax, -57, -3, 1)
    X, Y, P = plane(b, a, n, -57, -3, 1, .2)
    surf = tissue(ax, P, X, Y)
    solid = binary_fill_holes(surf >= .49)
    top = np.array([Y[np.nonzero(solid[:, k])[0].max(), 0] if solid[:, k].any() else np.nan for k in range(X.shape[1])])
    x = X[0]
    high = 1+54*ASPECT
    ax.plot(x, top, color=BLUE, lw=1.3, zorder=4)
    depth = lambda v: float(np.interp(v, x[~np.isnan(top)], top[~np.isnan(top)]))
    for v in (-41, -33, -25):
        ax.plot([v, v], [high, depth(v)+.8], color='#9aa3ad', lw=.55, zorder=3)
        arrow(ax, (v, depth(v)+4), (v, depth(v)+.5), '#9aa3ad', lw=.55, size=3.5, z=3)
    head = np.array([-17., depth(-17.)]); tail = np.array([-31., 7.])
    pts = tail+np.linspace(0, 1, 400)[:, None]*(head-tail)
    seen = np.array([q[1] >= depth(q[0])-1.5 for q in pts])       # the 1.5 mm margin of the shader
    last = len(pts)-np.argmin(seen[::-1]) if not seen.all() else 0
    ax.plot(*pts[:last].T, color=INK, lw=1.0, ls=(0, (1.6, 1.3)), zorder=5)
    ax.plot(*pts[last:].T, color=TEAL, lw=1.8, zorder=6)
    d = (head-tail)/np.linalg.norm(head-tail)
    arrow(ax, tuple(head-3.4*d), tuple(head), TEAL, lw=1.6, size=6.5, z=7)
    ax.scatter(*tail, s=15, color=AMBER, ec='white', lw=.6, zorder=8)
    ax.text(tail[0]+2.4, tail[1]-2.6, r'$h-\kappa\,w(h)$', zorder=9, path_effects=HALO)
    ax.text(head[0]+1.2, head[1]+1.6, '$h$', zorder=9, path_effects=HALO)
    ax.text(-20.6, 17.5, 'hidden', color=INK, zorder=9, path_effects=HALO)
    ax.text(head[0]+1.4, head[1]-5.6, 'drawn', color=TEAL, zorder=9, path_effects=HALO)
    ax.text(-55.6, high-5.4, 'depth $s_h$', color=BLUE, zorder=9, path_effects=HALO)

    names = [('Camera', 'cut through a landmark pair'), ('Skipping', 'bricks to the next occupied one'),
             ('Warped lookup', 'read the scan at its source'), ('Hit and shading', 'refine, estimate $N$, test the light'),
             ('Comparison', 'hide arrows behind the surface')]
    for k, (ax, (title, note)) in enumerate(zip(axes, names)):
        box = ax.get_position()
        fig.text(box.x0+.001, box.y0-.075, str(k+1), ha='left', va='center', fontsize=8, fontweight='bold', color=BLUE)
        fig.text(box.x0+.014, box.y0-.075, title, ha='left', va='center', fontsize=8, fontweight='bold', color=INK)
        fig.text(box.x0+.001, box.y0-.175, note, ha='left', va='center', fontsize=6.8, color=MUTED)
