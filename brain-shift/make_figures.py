"""Build the report figures from the captured panes and the saved results.

    node capture_figures.mjs      # once, renders figures/raw/ in Chrome
    python -B make_figures.py     # writes figures/fig-*.pdf

Every number shown is read from a results file in this folder: accuracy.json,
accuracy-times.json, sensitivity-results.json, compare.json and
figures/raw/samples.json. The geometry in the overview figure is computed
(contours, brick distances, jumps), not drawn by hand.
"""
import json
from pathlib import Path

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.colors import LinearSegmentedColormap, PowerNorm
from matplotlib.patches import Rectangle, FancyArrowPatch
from matplotlib.patheffects import withStroke
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent
RAW = ROOT / 'figures' / 'raw'
OUT = ROOT / 'figures'
WIDTH = 7.0                                     # inches, full text width

RED = '#d62728'                                 # zoom boxes, as in the reference figures
BLUE, ORANGE, TEAL = '#257de0', '#f47230', '#00b894'
AMBER = '#f2a33a'                               # the viewer's MRI point color
INK, MUTED, LIGHT = '#1a1a1a', '#6b6b6b', '#d9d9d9'
TISSUE, OUTLINE = '#f3e3df', '#8c6d66'

plt.rcParams.update({
    'font.family': 'serif', 'font.serif': ['Times New Roman', 'Liberation Serif', 'STIXGeneral'], 'mathtext.fontset': 'stix',
    'font.size': 7, 'axes.titlesize': 7, 'axes.labelsize': 7, 'xtick.labelsize': 6.5, 'ytick.labelsize': 6.5,
    'legend.fontsize': 6.5, 'axes.linewidth': .5, 'axes.edgecolor': '#444444', 'xtick.major.width': .5,
    'ytick.major.width': .5, 'xtick.major.size': 2, 'ytick.major.size': 2, 'xtick.color': '#444444',
    'ytick.color': '#444444', 'axes.spines.top': False, 'axes.spines.right': False, 'legend.frameon': False,
    'pdf.fonttype': 42, 'savefig.dpi': 300, 'text.color': INK, 'axes.labelcolor': INK})


# Carlito has the same metrics as Calibri and is available on Linux.
SANS = 'Calibri' if any(f.name == 'Calibri' for f in matplotlib.font_manager.fontManager.ttflist) else 'Carlito'


def load(name):
    return json.loads((ROOT / name).read_text(encoding='utf-8'))


def img(name):
    return np.asarray(Image.open(RAW / f'{name}.png').convert('RGB'))


def bare(ax):
    ax.set_xticks([]); ax.set_yticks([])
    for s in ax.spines.values():
        s.set_visible(False)


def show(ax, a, box=None):
    ax.imshow(a, interpolation='lanczos')
    bare(ax)
    if box:
        x0, y0, x1, y1 = box
        ax.add_patch(Rectangle((x0, y0), x1 - x0, y1 - y0, fill=False, ec=RED, lw=1.0))


def half_up(x, digits=1):
    """Round as Table 3 does (58.25 ms is 58.3), ignoring float noise."""
    return f'{np.floor(x * 10 ** digits + .5 + 1e-6) / 10 ** digits:.{digits}f}'


def cut(a, box):
    x0, y0, x1, y1 = box
    return a[y0:y1, x0:x1]


# Crops in the 960 px panes of Figures 1 and 4, all 4:3.
FULL = (0, 90, 960, 810)
ZOOM = (240, 182, 728, 548)


def in_full(box):
    """A box given in pane pixels, expressed in the coordinates of the FULL crop."""
    return (box[0] - FULL[0], box[1] - FULL[1], box[2] - FULL[0], box[3] - FULL[1])


# ------------------------------------------------------------------ Figure 1
def teaser():
    rows = [('mri', 'MRI'), ('tissue', 'Tissue estimates'), ('sens', 'Sensitivity'), ('hidden', 'Hidden motion')]
    cols = ['Warp 0%', '100%', '0%', '33%', '67%', '100%']
    cell = (WIDTH - .16) / 6 - .012
    height = 4 * cell * .75 + .16
    fig = plt.figure(figsize=(WIDTH, height))
    gs = fig.add_gridspec(4, 6, left=.16 / WIDTH, right=1, bottom=0, top=1 - .14 / height, wspace=.025, hspace=.03)
    axes = [[fig.add_subplot(gs[r, c]) for c in range(6)] for r in range(4)]
    for r, (key, label) in enumerate(rows):
        for c in range(6):
            ax = axes[r][c]
            if c < 2:
                show(ax, cut(img(f'{key}{0 if c == 0 else 3}'), FULL), in_full(ZOOM) if c == 1 else None)
            else:
                show(ax, cut(img(f'{key}{c - 2}'), ZOOM))
            if r == 0:
                ax.set_title(cols[c], pad=3.5)
        axes[r][0].set_ylabel(label, labelpad=3)
    # Sensitivity scale, with the ink ramp and square-root coordinate of paint() in landmark-shader.js.
    u = np.linspace(0, 1, 256)[:, None]
    violet, magenta, yellow = (np.array(c) for c in ((.29, .22, .66), (.83, .25, .57), (1., .87, .29)))
    ramp = violet + (magenta - violet) * np.minimum(1, 2 * u)
    ramp = ramp + (yellow - ramp) * np.maximum(0, 2 * u - 1)
    bar = axes[2][5].inset_axes([.52, .17, .34, .06])
    bar.imshow(ramp[None], aspect='auto', extent=(0, 1, 0, 1))
    bar.set_yticks([]); bar.set_xticks([0, .5, 1]); bar.set_xticklabels(['0', '1', '≥4 mm'])
    bar.tick_params(length=0, pad=1, labelsize=5.5, colors='black')
    for side in bar.spines.values():
        side.set_visible(True); side.set_color('white'); side.set_linewidth(.4)
    for label in bar.get_xticklabels():
        label.set_path_effects([withStroke(linewidth=1.2, foreground='white')])
    # One scale bar, in the last enlarged panel (10 mm at zoom 135% and 960 px).
    ax = axes[3][5]
    px_per_mm = 960 / (168 / 1.35)
    ax.plot([370, 370 + 10 * px_per_mm], [342, 342], color='white', lw=1.1, solid_capstyle='butt')
    ax.text(370 + 5 * px_per_mm, 332, '10 mm', color='white', fontsize=5.5, ha='center', va='bottom')
    fig.savefig(OUT / 'fig-teaser.pdf', bbox_inches='tight', pad_inches=.01, metadata={'CreationDate': None})
    plt.close(fig)


# ------------------------------------------------------------------ Figure 2
def ray_steps():
    acc, times = load('accuracy.json'), load('accuracy-times.json')
    steps = {f'{s["step"]:g}': s for s in acc['steps']}
    ms = {(t['name'], t['skip']): t['median'] for t in times['times'] if t['group'] == 'step'}
    panels = [('step6', '6', False, '(a) 6 mm'), ('step3', '3', False, '(b) 3 mm'),
              ('step1.5', '1.5', False, '(c) 1.5 mm'), ('step0.75', '0.75', False, '(d) 0.75 mm, standard'),
              ('step0.1875', '0.1875', True, '(e) 0.1875 mm, skipping'), ('reference', None, None, '(f) Reference')]
    ref = img('reference').astype(int)
    crop = (40, 150, 600, 570)                   # 4:3 around the surface, in the 640 px pane
    # Insets: the two windows where the 1.5 mm step differs most from the reference.
    diff = (np.abs(img('step1.5').astype(int) - ref).max(2) >= 8).astype(float)
    w, h = 96, 72
    score = {}
    for y in range(crop[1], crop[3] - h, 8):
        for x in range(crop[0], crop[2] - w, 8):
            score[(x, y)] = diff[y:y + h, x:x + w].mean()
    picks = []
    for (x, y), _ in sorted(score.items(), key=lambda kv: -kv[1]):
        if all(abs(x - px) > w or abs(y - py) > h for px, py in picks):
            picks.append((x, y))
        if len(picks) == 2:
            break
    picks.sort()
    inset_colors = [RED, BLUE]

    cell = WIDTH / 6 - .02
    fig = plt.figure(figsize=(WIDTH, cell * .75 + .5))
    gs = fig.add_gridspec(1, 6, left=0, right=1, bottom=.25, top=.87, wspace=.04)
    cw, ch = crop[2] - crop[0], crop[3] - crop[1]
    for i, (name, key, skip, title) in enumerate(panels):
        ax = fig.add_subplot(gs[0, i])
        a = img(name)
        show(ax, cut(a, crop))
        ax.set_title(title, pad=2.5)
        for k, ((x, y), colr) in enumerate(zip(picks, inset_colors)):
            iw = cw * .47
            x0 = cw * (.02 + .51 * k)
            ax.imshow(a[y:y + h, x:x + w], extent=(x0, x0 + iw, ch - 3, ch - 3 - iw * .75), interpolation='lanczos', zorder=3)
            ax.add_patch(Rectangle((x0, ch - 3 - iw * .75), iw, iw * .75, fill=False, ec=colr, lw=.9, zorder=4))
            if name == 'reference':
                ax.add_patch(Rectangle((x - crop[0], y - crop[1]), w, h, fill=False, ec=colr, lw=.7, zorder=4))
        ax.set_xlim(0, cw); ax.set_ylim(ch, 0)
        if key is None:
            line = f'0.05 mm, {acc["referenceSamples"]:.0f} samples/px'
        else:
            s = steps[key]
            n = s['skipSamples'] if skip else s['samples']
            line = f'{n:.1f} samples/px · {half_up(ms[(key, skip)])} ms\nvisible error {s["visiblePercent"]:.2f}%'
        ax.text(.5, -.04, line, transform=ax.transAxes, ha='center', va='top', fontsize=6.3, linespacing=1.25)
    fig.savefig(OUT / 'fig-raysteps.pdf', bbox_inches='tight', pad_inches=.01, metadata={'CreationDate': None})
    plt.close(fig)


# ------------------------------------------------------------------ Figure 3
def blob(x, y, shift=(0, 0)):
    """A smooth closed outline: the 0.5 level of a sum of Gaussians."""
    x = x - shift[0]; y = y - shift[1]
    return (np.exp(-(x ** 2 / .55 + (y - .05) ** 2 / .30)) + .55 * np.exp(-((x + .55) ** 2 / .12 + (y + .15) ** 2 / .10))
            + .5 * np.exp(-((x - .55) ** 2 / .10 + (y - .25) ** 2 / .09)) + .35 * np.exp(-((x - .15) ** 2 / .05 + (y + .42) ** 2 / .05)))


def overview():
    fig = plt.figure(figsize=(WIDTH, 1.5))
    n = 5
    axes = [fig.add_axes([i / n + .006, .13, 1 / n - .012, .86]) for i in range(n)]
    for ax in axes:
        ax.set_aspect('equal'); bare(ax)
        ax.set_xlim(-1.25, 1.25); ax.set_ylim(-1.0, 1.0)
    X, Y = np.meshgrid(np.linspace(-1.25, 1.25, 400), np.linspace(-1.0, 1.0, 320))
    F = blob(X, Y)
    arrow = dict(arrowstyle='-|>,head_length=.45,head_width=.2', lw=.7, color=INK, shrinkA=0, shrinkB=0)

    def head(ax, fill=True):
        if fill:
            ax.contourf(X, Y, F, levels=[.5, 9], colors=[TISSUE], zorder=0)
        ax.contour(X, Y, F, levels=[.5], colors=[OUTLINE], linewidths=.7, zorder=1)

    # (1) Camera from a landmark pair: plane through m and u, normal n, camera e on the n side.
    ax = axes[0]; head(ax)
    m, u = np.array([-.28, -.05]), np.array([.30, .12])
    a = (u - m) / np.linalg.norm(u - m); nrm = np.array([-a[1], a[0]]); b = (m + u) / 2
    far = np.array([b - 1.6 * a, b + 1.6 * a])
    ax.fill([far[0, 0], far[1, 0], far[1, 0] + 2 * nrm[0], far[0, 0] + 2 * nrm[0]],
            [far[0, 1], far[1, 1], far[1, 1] + 2 * nrm[1], far[0, 1] + 2 * nrm[1]], color='white', alpha=.75, zorder=2, lw=0)
    ax.plot(far[:, 0], far[:, 1], color=INK, lw=.6, ls=(0, (3, 2)), zorder=3)
    ax.annotate('', xy=u, xytext=m, arrowprops={**arrow, 'color': MUTED}, zorder=4)
    ax.scatter(*m, s=14, color=AMBER, zorder=5, ec='white', lw=.4); ax.scatter(*u, s=14, color=TEAL, zorder=5, ec='white', lw=.4)
    ax.text(*(m + [-.04, -.19]), r'$m$', ha='center'); ax.text(*(u + [.05, -.19]), r'$u$', ha='center')
    ax.annotate('', xy=b + .42 * nrm, xytext=b, arrowprops=arrow, zorder=4); ax.text(*(b + .47 * nrm + [-.15, 0]), r'$n$')
    # The camera is orthographic: parallel rays, all along -e.
    e = (nrm * .9 + a * .45) / np.hypot(.9, .45)
    for t in (-.2, 0, .2):
        tip = b + t * a
        ax.annotate('', xy=tip, xytext=tip + .72 * e, zorder=3,
                    arrowprops=dict(arrowstyle='-|>,head_length=.28,head_width=.13', lw=.5, color=BLUE, shrinkA=0, shrinkB=0))
    base = b + .42 * a + .3 * e
    ax.annotate('', xy=base + .42 * e, xytext=base, arrowprops=arrow, zorder=4)
    ax.text(*(base + .42 * e + [.05, -.03]), r'$e$')
    ax.text(.9, -.88, 'cut plane', color=MUTED, fontsize=6, ha='center')

    # (2) Empty-space skipping on bricks: distances are computed from the outline.
    ax = axes[1]
    small = lambda x, y: blob(x / .6 - .35, y / .6)     # a smaller head, right of center
    size = .25
    xs = np.arange(-1.25, 1.25 + 1e-9, size); ys = np.arange(-1.0, 1.0 + 1e-9, size)
    nx, ny = len(xs) - 1, len(ys) - 1
    occ = np.zeros((ny, nx), bool)
    for j in range(ny):
        for i in range(nx):
            sx, sy = np.meshgrid(np.linspace(xs[i], xs[i + 1], 7), np.linspace(ys[j], ys[j + 1], 7))
            occ[j, i] = (small(sx, sy) >= .5).any()
    oj, oi = np.nonzero(occ)
    dist = np.array([[0 if occ[j, i] else np.min(np.maximum(abs(oj - j), abs(oi - i))) for i in range(nx)] for j in range(ny)])
    for j in range(ny):
        for i in range(nx):
            ax.add_patch(Rectangle((xs[i], ys[j]), size, size, fc=TISSUE if occ[j, i] else 'white', ec=LIGHT, lw=.4, zorder=0))
            if not occ[j, i]:
                ax.text(xs[i] + size / 2, ys[j] + size / 2, str(dist[j, i]), ha='center', va='center', fontsize=5,
                        color='#a0a0a0', zorder=1)
    ax.contour(X, Y, small(X, Y), levels=[.5], colors=[OUTLINE], linewidths=.7, zorder=2)
    # A ray from the left through one brick row, with steps of half a brick. Jumps follow the distances
    # and are rounded up to whole steps, as in emptySteps(), so a jump lands on the first of the full
    # march's samples outside the empty box.
    jrow = 4
    yr, step = ys[jrow] + size / 2, size / 2
    xsamp = np.arange(xs[0] + step / 2, xs[-1], step)
    visited, jumps, k = [0], [], 0
    while k < len(xsamp) - 1:
        x = xsamp[k]
        if small(np.array(x), np.array(yr)) >= .5:
            break
        i = int((x - xs[0]) // size); d = dist[jrow, i]
        hop = max(1, int(np.ceil((xs[0] + (i + d) * size - x) / step - 1e-9))) if d > 0 else 1
        if hop > 1:
            jumps.append((x, xsamp[k + hop]))
        k += hop; visited.append(k)
    ax.plot([xs[0], xsamp[k]], [yr, yr], color=BLUE, lw=.5, zorder=2)
    ax.scatter(xsamp[:k + 1], [yr] * (k + 1), s=3, color='#c4c4c4', zorder=3, lw=0)
    ax.scatter(xsamp[visited], [yr] * len(visited), s=7, color=BLUE, zorder=4, lw=0)
    for x0, x1 in jumps:
        ax.add_patch(FancyArrowPatch((x0, yr), (x1, yr), connectionstyle='arc3,rad=-.6',
                                     arrowstyle='-|>,head_length=2.2,head_width=1.1', lw=.6, color=BLUE, zorder=3,
                                     shrinkA=1.5, shrinkB=1.5))
    ax.text(xs[0] + .03, yr - .21, r'$p(s)$', color=BLUE, fontsize=6.5)

    # (3) Warped lookup: the moving pane at p reads the scan at p + tD(p).
    ax = axes[2]
    shift = (.3, .1)
    Fw = blob(X, Y, shift)
    ax.contourf(X, Y, Fw, levels=[.5, 9], colors=[TISSUE], zorder=0)
    ax.contour(X, Y, Fw, levels=[.5], colors=[OUTLINE], linewidths=.7, zorder=1)
    ax.contour(X, Y, F, levels=[.5], colors=[OUTLINE], linewidths=.6, linestyles=[(0, (2, 1.6))], zorder=1)
    for gx in np.linspace(-1.0, 1.0, 6):
        for gy in np.linspace(-.7, .7, 5):
            ax.annotate('', xy=(gx - shift[0] * .9, gy - shift[1] * .9), xytext=(gx, gy),
                        arrowprops=dict(arrowstyle='-|>,head_length=.28,head_width=.13', lw=.35, color='#b8b8b8'), zorder=1)
    p = np.array([.62, .38])
    q = p - np.array(shift)
    ax.annotate('', xy=q, xytext=p, arrowprops={**arrow, 'color': RED}, zorder=4)
    ax.scatter(*p, s=10, color=BLUE, zorder=5, lw=0); ax.scatter(*q, s=10, color=RED, zorder=5, lw=0)
    ax.text(*(p + [.06, -.04]), r'$p$', color=BLUE)
    ax.text(*(q + [-.02, -.12]), r'$p+tD(p)$', color=RED, ha='right', va='top')
    ax.plot([-1.15, -.97], [-.88, -.88], color=OUTLINE, lw=.7); ax.text(-.93, -.88, 'warped', fontsize=6, color=MUTED, va='center')
    ax.plot([.18, .36], [-.88, -.88], color=OUTLINE, lw=.6, ls=(0, (2, 1.6)))
    ax.text(.4, -.88, 'original', fontsize=6, color=MUTED, va='center')

    # (4) Hit, refinement and shading: central differences, normal, shadow samples toward the light.
    ax = axes[3]; head(ax)
    y0 = .2
    xr = np.linspace(-1.25, 1.25, 4000)
    hit = xr[np.argmax(blob(xr, np.full_like(xr, y0)) >= .5)]
    hp = np.array([hit, y0])
    ax.plot([-1.25, hit], [y0, y0], color=BLUE, lw=.5, zorder=2)
    xs4 = np.arange(-1.2, hit, .15)
    ax.scatter(xs4, [y0] * len(xs4), s=4, color=BLUE, lw=0, zorder=3)
    eps = .1
    g = np.array([blob(hp[0] - eps, hp[1]) - blob(hp[0] + eps, hp[1]), blob(hp[0], hp[1] - eps) - blob(hp[0], hp[1] + eps)])
    N = g / np.linalg.norm(g)
    for d in ([eps, 0], [-eps, 0], [0, eps], [0, -eps]):
        ax.scatter(*(hp + d), s=4, color=MUTED, lw=0, zorder=4)
    ax.annotate('', xy=hp + .5 * N, xytext=hp, arrowprops=arrow, zorder=5)
    ax.text(*(hp + .6 * N), r'$N$', ha='center')
    L = np.array([.35, .94]); L = L / np.linalg.norm(L)
    for k in range(1, 7):
        ax.scatter(*(hp + .11 * k * L), s=3.5, color=ORANGE, lw=0, zorder=4)
    ax.text(*(hp + .8 * L), 'light', color=ORANGE, fontsize=6, ha='center')
    ax.scatter(*hp, s=12, color=RED, zorder=6, ec='white', lw=.4)
    ax.text(*(hp + [.06, -.2]), r'$S_t=0.49$', fontsize=6.3)

    # (5) Comparison pass: depth s_h per pixel, and an arrow hidden where it passes behind the surface.
    ax = axes[4]; head(ax)
    cols = np.linspace(-1.2, 1.2, 241)
    top = np.full_like(cols, np.nan)
    ygrid = np.linspace(1.0, -1.0, 1200)
    for k, c in enumerate(cols):
        v = blob(np.full_like(ygrid, c), ygrid) >= .5
        if v.any():
            top[k] = ygrid[np.argmax(v)]
    ax.plot(cols, top, color=BLUE, lw=1.0, zorder=3)
    ax.text(-1.2, .8, r'stored depth $s_h$', color=BLUE, fontsize=6.3)
    for c in (-.65, -.05, .55):
        kk = np.nanargmin(abs(cols - c))
        ax.annotate('', xy=(c, top[kk]), xytext=(c, .98), arrowprops=dict(arrowstyle='-|>,head_length=.35,head_width=.16',
                    lw=.45, color='#a0a0a0'), zorder=2)
    hx = .35; hpt = np.array([hx, np.interp(hx, cols, top)])
    tail = hpt + np.array([-.85, -.55])
    pts = tail[None] + np.linspace(0, 1, 300)[:, None] * (hpt - tail)[None]
    vis = pts[:, 1] >= np.interp(pts[:, 0], cols, top) - .12      # the 1.5 mm margin, to the sketch's scale
    for flag, style, colr in ((False, (0, (1.5, 1.2)), '#a8a8a8'), (True, '-', TEAL)):
        idx = np.nonzero(vis == flag)[0]
        for r in np.split(idx, np.nonzero(np.diff(idx) > 1)[0] + 1):
            if len(r) > 1:
                ax.plot(pts[r, 0], pts[r, 1], color=colr, lw=1.0, ls=style, zorder=4)
    d = (hpt - tail) / np.linalg.norm(hpt - tail)
    ax.annotate('', xy=hpt, xytext=hpt - .1 * d, arrowprops=dict(arrowstyle='-|>,head_length=.5,head_width=.26', lw=1, color=TEAL), zorder=5)
    ax.scatter(*tail, s=8, color=AMBER, zorder=5, lw=0)
    ax.text(*(tail + [0, -.19]), r'$h-\kappa\, w(h)$', fontsize=6.3, ha='center')
    ax.text(*(hpt + [.06, .06]), r'$h$', fontsize=6.5)
    mid_hidden = pts[np.nonzero(~vis)[0][len(np.nonzero(~vis)[0]) // 2]]
    ax.text(*(mid_hidden + [.12, -.1]), 'hidden', fontsize=6, color='#8a8a8a', ha='left', va='top')
    mid_drawn = pts[np.nonzero(vis)[0][len(np.nonzero(vis)[0]) // 2]]
    ax.text(*(mid_drawn + [.1, -.1]), 'drawn', fontsize=6, color=TEAL, ha='left', va='top')

    labels = ['(1) Camera from a pair', '(2) Skip empty bricks', '(3) Warped lookup', '(4) Hit and shading',
              '(5) Comparison pass']
    for i, t in enumerate(labels):
        fig.text((i + .5) / n, .04, t, ha='center', va='center', fontsize=7)
    fig.savefig(OUT / 'fig-overview.pdf', bbox_inches='tight', pad_inches=.01, metadata={'CreationDate': None})
    plt.close(fig)


# ------------------------------------------------------------------ Figure 4
def comparison():
    cmp = load('compare.json')
    after = next(r for r in cmp['summary'] if r['stage'] == 'after' and r['cut'] == 0)
    panels = [('pre', '(a) Pre-op MRI', ''), ('mri3', '(b) Warped MRI', ''),
              ('difference', '(c) Image difference', 'brightness gap of (a) and (b)'),
              ('hidden', '(d) Hidden motion', f'{after["hidden % of moved"]:.0f}% below threshold across 8 views'),
              ('arrowsNoDepth', '(e) Arrows, no depth test', f'{after["… without depth test"]} arrow pixels per view'),
              ('arrowsDepth', '(f) Arrows, depth test', f'{after["arrow pixels per view"]} arrow pixels per view')]
    cell = WIDTH / 6 - .02
    fig = plt.figure(figsize=(WIDTH, cell * .75 + .36))
    gs = fig.add_gridspec(1, 6, left=0, right=1, bottom=.17, top=.88, wspace=.04)
    for i, (name, title, note) in enumerate(panels):
        ax = fig.add_subplot(gs[0, i])
        a = img(name)
        k = a.shape[0] / 960                       # arrows are captured at 640 px
        show(ax, cut(a, tuple(round(v * k) for v in ZOOM)))
        ax.set_title(title, pad=2.5)
        if note:
            ax.text(.5, -.04, note, transform=ax.transAxes, ha='center', va='top', fontsize=5.8 if name == 'hidden' else 6.2)
    fig.savefig(OUT / 'fig-compare.pdf', bbox_inches='tight', pad_inches=.01, metadata={'CreationDate': None})
    plt.close(fig)


# ------------------------------------------------------------------ Figure 5
def landmark_errors():
    """Post-resection leave-one-out errors for the plot under Table 2."""
    rows = load('sensitivity-results.json')['after']['rows']
    pairs = np.array([r['pair'] for r in rows])
    # On macOS, Office fonts may be private to the application.
    calibri = Path('/Applications/Microsoft Word.app/Contents/Resources/DFonts/Calibri.ttf')
    if calibri.is_file():
        matplotlib.font_manager.fontManager.addfont(calibri)
    with plt.rc_context({'font.family': [SANS, 'DejaVu Sans'], 'font.size': 7.5}):
        fig, ax = plt.subplots(figsize=(3.33, 1.32))
        fig.subplots_adjust(left=.12, right=.99, top=.97, bottom=.29)
        ax.set_axisbelow(True)
        ax.grid(axis='y', color='#dedede', lw=.45)
        ax.bar(pairs - .27, [r['identity'] for r in rows], .26, color='#a9b4bf', label='Identity')
        ax.bar(pairs, [r['translation'] for r in rows], .26, color='#e0a030', label='Translation')
        ax.bar(pairs + .27, [r['held'] for r in rows], .26, color='#008574', label='Warp')
        ax.set(xticks=pairs, xlim=(.4, len(rows) + .6), ylim=(0, 11), yticks=range(0, 11, 2),
               xlabel='Landmark pair after resection', ylabel='Held-out error (mm)')
        # Listed as a problematic annotation by Luo et al. (2020). See validate_landmarks.py.
        ax.set_xticklabels([f'{p}*' if p == 9 else str(p) for p in pairs])
        ax.tick_params(length=2, pad=2)
        ax.legend(loc='upper left', frameon=False, ncol=3, handlelength=1, columnspacing=1)
        fig.savefig(OUT / 'fig-landmarks.pdf', bbox_inches='tight', pad_inches=.02,
                    metadata={'CreationDate': None})
        plt.close(fig)


def charts():
    """Line plots in the manner of the reference paper: framed axes, no grid, a title, a small legend."""
    acc, times, cmp = load('accuracy.json'), load('accuracy-times.json'), load('compare.json')
    style = {'font.family': SANS, 'font.size': 7.5, 'axes.titlesize': 8.5, 'axes.labelsize': 7.5,
             'xtick.labelsize': 7, 'ytick.labelsize': 7, 'legend.fontsize': 7, 'axes.spines.top': True,
             'axes.spines.right': True, 'axes.linewidth': .6, 'axes.edgecolor': '#222222',
             'xtick.direction': 'out', 'ytick.direction': 'out', 'xtick.major.size': 2.5, 'ytick.major.size': 2.5,
             'mathtext.fontset': 'custom', 'mathtext.it': f'{SANS}:italic', 'mathtext.rm': SANS}
    GRAY_LINE, BLUE_LINE = '#e06666', '#6fa8dc'
    AMBER_LINE, TEAL_LINE = '#f1b33c', '#45b5a6'
    with plt.rc_context(style):
        fig, axes = plt.subplots(1, 3, figsize=(WIDTH, 1.9), gridspec_kw={'wspace': .3})
        fig.subplots_adjust(left=.06, right=.99, bottom=.21, top=.87)

        def line(ax, xs, ys, colr, label):
            ax.plot(xs, ys, color=colr, lw=1.0, marker='o', ms=3.2, mfc=colr, mec=colr, label=label)

        def legend(ax, loc):
            lg = ax.legend(loc=loc, frameon=True, fancybox=False, edgecolor='#bbbbbb', framealpha=1,
                           borderpad=.35, handlelength=1.6, handletextpad=.5, labelspacing=.25)
            lg.get_frame().set_linewidth(.5)

        # Ray step: visible error against frame time, with and without skipping.
        ax = axes[0]
        med = {(t['name'], t['skip']): t['median'] for t in times['times'] if t['group'] == 'step'}
        err = [st['visiblePercent'] for st in acc['steps']]
        plain = [med[(f'{st["step"]:g}', False)] for st in acc['steps']]
        skip = [med[(f'{st["step"]:g}', True)] for st in acc['steps']]
        line(ax, plain, err, GRAY_LINE, 'All samples')
        line(ax, skip, err, BLUE_LINE, 'Skipping')
        # Each step has the same error on both curves; label it once, on the right of the red point.
        for k, (st, x, y) in enumerate(zip(acc['steps'], plain, err)):
            last = k == len(err) - 1
            ax.text(x if last else x + 5, y * (.74 if last else 1), f'$\\Delta={st["step"]:g}$', fontsize=6.3,
                    va='top' if last else 'center', ha='right' if last else 'left')
        ax.set_yscale('log'); ax.minorticks_off()
        ax.set_yticks([.1, .2, .5, 1, 2, 5, 10, 20]); ax.set_yticklabels(['0.1', '0.2', '0.5', '1', '2', '5', '10', '20'])
        ax.set_xlim(0, 200); ax.set_ylim(.1, 26)
        ax.set_xlabel('Frame time (ms)'); ax.set_ylabel('Visibly wrong pixels (%)')
        ax.set_title('Ray step $\\Delta$ (mm)', pad=5)
        legend(ax, 'upper right')

        # The share of moved pixels that the pictures hide, as each limit varies, per stage.
        totals = {}
        for v in cmp['views']:
            if v['clip'] not in (0, 30):
                continue
            for w in v['sweep']:
                key = (v['stage'], w['mm'], w['levels'])
                m, h = totals.get(key, (0, 0))
                totals[key] = (m + w['moved'], h + w['hidden'])
        share = {k: 100 * h / m for k, (m, h) in totals.items() if m}
        for ax, title, xlabel, xs, key in (
                (axes[1], 'Picture-change limit', 'Changed by at least (levels of 255)', [4, 8, 16], lambda x: (1, x)),
                (axes[2], 'Movement limit', 'Moved by at least (mm)', [.5, 1, 2], lambda x: (x, 8))):
            for stage, colr, name in (('before', AMBER_LINE, 'Before resection'), ('after', TEAL_LINE, 'After resection')):
                line(ax, xs, [share[(stage, *key(x))] for x in xs], colr, name)
            ax.set_xscale('log', base=2); ax.minorticks_off()
            ax.set_xticks(xs); ax.set_xticklabels([f'{x:g}' for x in xs])
            ax.set_xlim(xs[0] / 1.25, xs[-1] * 1.25); ax.set_ylim(0, 80)
            d = xs[1]
            ax.axvline(d, color='#cccccc', lw=.6, ls=(0, (2, 2)), zorder=0)
            ax.text(d * 1.04, 3, 'default', fontsize=6.3, color='#777777', ha='left', va='bottom')
            ax.set_xlabel(xlabel); ax.set_ylabel('Moved but unchanged (%)')
            ax.set_title(title, pad=5)
            # Shares rise along one axis and fall along the other, so the free corner differs.
            legend(ax, 'upper left' if key(0)[0] == 1 else 'upper right')
        fig.savefig(OUT / 'fig-charts.pdf', bbox_inches='tight', pad_inches=.01, metadata={'CreationDate': None})
        plt.close(fig)


# ------------------------------------------------------------------ Figure 6, one column
def samples():
    s = json.loads((RAW / 'samples.json').read_text())
    n = s['size']
    plain, skipped = (np.array(s[k], float).reshape(n, n) for k in ('plain', 'skip'))
    cmap = LinearSegmentedColormap.from_list('blue', ['#eef5fd', '#a9cdf3', BLUE, '#0b2e59'])
    norm = PowerNorm(.5, 0, plain.max())
    box = (0, 60, 640, 540)
    fig, axes = plt.subplots(1, 2, figsize=(3.33, 1.42), gridspec_kw={'wspace': .04})
    for ax, a, title in ((axes[0], plain, 'All samples'), (axes[1], skipped, 'With skipping')):
        ax.imshow(cut(a, box), cmap=cmap, norm=norm, interpolation='nearest')
        bare(ax)
        ax.set_title(f'{title}, mean {a.mean():.1f}', pad=2.5)
    cax = fig.add_axes([.35, .0, .3, .035])
    cb = fig.colorbar(plt.cm.ScalarMappable(norm=norm, cmap=cmap), cax=cax, orientation='horizontal')
    cb.set_ticks([0, 25, 100, 250]); cb.ax.tick_params(labelsize=5.5, length=1.5, pad=1); cb.outline.set_linewidth(.4)
    fig.savefig(OUT / 'fig-samples.pdf', bbox_inches='tight', pad_inches=.01, metadata={'CreationDate': None})
    plt.close(fig)


if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    for old in ('fig-architecture.pdf', 'fig-results.pdf'):
        (OUT / old).unlink(missing_ok=True)
    teaser(); ray_steps(); overview(); comparison(); landmark_errors(); charts(); samples()
    print('Wrote', ', '.join(p.name for p in sorted(OUT.glob('fig-*.pdf'))))
