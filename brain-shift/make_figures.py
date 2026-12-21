"""Build the report figures from the captured panes and the saved results.

    node capture_figures.mjs      # once, renders figures/raw/ in Chrome
    python -B make_figures.py     # writes figures/*.pdf

Every number plotted here is read from a results file in this folder:
accuracy.json, accuracy-times.json, sensitivity-results.json, skipping.json,
compare.json and figures/raw/samples.json. Nothing is typed in by hand.
"""
import json
from pathlib import Path

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.colors import LinearSegmentedColormap, PowerNorm
from matplotlib.patches import FancyBboxPatch, Rectangle
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent
RAW = ROOT / 'figures' / 'raw'
OUT = ROOT / 'figures'

# Colors. Before and after resection keep the viewer's amber and teal; both were
# checked for color-vision deficiency with a third, blue series (all pairs pass).
BEFORE, AFTER, BLUE = '#f47230', '#00b894', '#257de0'
INK, MUTED, GRID = '#191919', '#666666', '#e3e3e3'
TASK = {'A': BLUE, 'B': BEFORE, 'C': AFTER, 'D': '#6a4ce2'}
MM_PER_PX = 168 / 1.35 / 640          # zoom 135%, 640 px panes (landmark-view.js)
BOX = (185, 130, 415, 360)            # enlarged region around pair 9, in pane pixels

plt.rcParams.update({
    'font.family': 'DejaVu Sans', 'font.size': 6.5, 'axes.titlesize': 7, 'axes.labelsize': 6.5,
    'xtick.labelsize': 6, 'ytick.labelsize': 6, 'legend.fontsize': 6, 'axes.linewidth': .5,
    'axes.edgecolor': MUTED, 'axes.labelcolor': INK, 'xtick.color': MUTED, 'ytick.color': MUTED,
    'xtick.major.width': .5, 'ytick.major.width': .5, 'xtick.major.size': 2, 'ytick.major.size': 2,
    'axes.spines.top': False, 'axes.spines.right': False, 'axes.grid': True, 'grid.color': GRID,
    'grid.linewidth': .5, 'axes.axisbelow': True, 'legend.frameon': False, 'pdf.fonttype': 42,
    'savefig.dpi': 300, 'text.color': INK})


def load(name):
    return json.loads((ROOT / name).read_text(encoding='utf-8'))


def pane(name):
    return np.asarray(Image.open(RAW / f'{name}.png').convert('RGB'))


def crop(img, box=BOX):
    x0, y0, x1, y1 = box
    return img[y0:y1, x0:x1]


def image_axis(ax, img, title=None, letter=None):
    ax.imshow(img, interpolation='lanczos')
    ax.set_xticks([]); ax.set_yticks([]); ax.grid(False)
    for s in ax.spines.values():
        s.set_visible(False)
    if title:
        ax.set_title(title, pad=2.5)
    if letter:
        ax.text(.03, .97, letter, transform=ax.transAxes, color='white', fontsize=7, fontweight='bold',
                va='top', ha='left')


def bare(ax):
    ax.set_xticks([]); ax.set_yticks([]); ax.grid(False)
    for s in ax.spines.values():
        s.set_visible(False)


def scale_bar(ax, img_width_px, mm=10, scale=1.0, color='white'):
    """A bar of `mm` millimetres in the lower left of an image axis."""
    length = mm / MM_PER_PX * scale
    x0, y0 = .06 * img_width_px, .93 * img_width_px
    ax.plot([x0, x0 + length], [y0, y0], color=color, lw=1.2, solid_capstyle='butt')
    ax.text(x0 + length / 2, y0 - .025 * img_width_px, f'{mm} mm', color=color, fontsize=5.5, ha='center',
            va='bottom')


def box_outline(ax, color='white'):
    x0, y0, x1, y1 = BOX
    ax.add_patch(Rectangle((x0, y0), x1 - x0, y1 - y0, fill=False, ec=color, lw=.8, ls=(0, (3, 2))))


# ---------------------------------------------------------------- Figure 1: teaser
def teaser():
    fig, axes = plt.subplots(1, 7, figsize=(7.0, 1.19))
    fig.subplots_adjust(left=0, right=1, bottom=0, top=.87, wspace=.03)
    pre, warped = pane('pre'), pane('warped')
    panels = [
        (pre, 'Pre-op MRI', True),
        (warped, 'Warped (estimate)', True),
        (pane('motion'), 'Motion regions', False),
        (pane('tissue'), 'Tissue estimates', False),
        (pane('omit'), 'A: omit pair 9', False),
        (crop(pane('arrows')), 'D: arrows (box)', None),
        (crop(pane('hidden')), 'D: hidden motion', None),
    ]
    for ax, (img, title, boxed) in zip(axes, panels):
        image_axis(ax, img)
        ax.set_title(title, pad=2.5, fontsize=6.2)
        if boxed:
            box_outline(ax)
        if boxed is None:                 # enlarged crops lose the viewer's own 10 mm bar
            scale_bar(ax, img.shape[1], mm=10)
    fig.savefig(OUT / 'fig-teaser.pdf', bbox_inches='tight', pad_inches=.01)
    plt.close(fig)


# ---------------------------------------------------------------- Figure 2: architecture
def architecture():
    fig = plt.figure(figsize=(7.0, 2.35))
    ax = fig.add_axes([0, 0, 1, 1]); ax.set_xlim(0, 100); ax.set_ylim(0, 34); ax.axis('off')

    def node(x, y, w, h, text, task=None, fill='#f6f6f6', size=5.6):
        edge = TASK[task] if task else '#b9b9b9'
        face = fill if not task else matplotlib.colors.to_hex(
            np.array(matplotlib.colors.to_rgb(TASK[task])) * .12 + .88)
        ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle='round,pad=0,rounding_size=.8', fc=face, ec=edge,
                                    lw=.8 if task else .6))
        ax.text(x + w / 2, y + h / 2, text, ha='center', va='center', fontsize=size, color=INK, linespacing=1.25)
        if task:                          # task letter on the top edge, clear of the text
            ax.add_patch(FancyBboxPatch((x + 1.0, y + h - 1.05), 2.4, 2.1, boxstyle='round,pad=0,rounding_size=.5',
                                        fc=TASK[task], ec='white', lw=.6))
            ax.text(x + 2.2, y + h, task, ha='center', va='center', fontsize=5.5, color='white', fontweight='bold')
        return (x, y, w, h)

    def arrow(a, b, side_a='r', side_b='l', color='#8a8a8a', text=None, rad=0):
        def port(n, side):
            x, y, w, h = n
            return {'r': (x + w, y + h / 2), 'l': (x, y + h / 2), 't': (x + w / 2, y + h), 'b': (x + w / 2, y)}[side]
        pa, pb = port(a, side_a), port(b, side_b)
        ax.annotate('', xy=pb, xytext=pa, arrowprops=dict(arrowstyle='-|>,head_length=.35,head_width=.18', lw=.7,
                    color=color, shrinkA=0, shrinkB=0, connectionstyle=f'arc3,rad={rad}'))
        if text:
            ax.text((pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2 + .7, text, ha='center', va='bottom', fontsize=5,
                    color=MUTED)

    # Lanes
    for y0, h, label in ((19.2, 14.2, 'Offline, once per case (Python)'),
                         (0.4, 17.6, 'Every frame, every pixel (WebGL2 fragment shaders)')):
        ax.add_patch(Rectangle((.4, y0), 99.2, h, fc='none', ec='#d0d0d0', lw=.5, ls=(0, (2, 2))))
        ax.text(1.4, y0 + h - 1.4, label, fontsize=6, color=MUTED, fontweight='bold', va='center')

    # Offline lane
    data = node(2, 26.3, 13, 5, 'RESECT Case 1\nT1, FLAIR, US,\nlandmark tags')
    resample = node(19, 26.3, 15, 5, 'Resample to RAS mm\nwindow, filter, crop')
    textures = node(38, 26.3, 17, 5, 'Packed PNG volumes\nMRI 192³ (T1, surface, FLAIR)\nUS 128³ per stage')
    pairs = node(2, 20.6, 13, 4.6, 'Landmark pairs\n15 before, 12 after')
    fit = node(19, 20.6, 15, 4.6, 'Wendland RBF fit\n16 small steps, u→m')
    field = node(38, 20.6, 17, 4.6, 'Inverse offset D\n144³ grid per stage')
    refit = node(59, 20.6, 16, 4.6, 'Leave-one-out refits\nspread and change', 'A')
    atlas = node(79, 20.6, 19, 4.6, 'Sensitivity volumes\n108³, 0.05 mm steps', 'A')
    arrow(data, resample); arrow(resample, textures); arrow(pairs, fit); arrow(fit, field)
    arrow(field, refit); arrow(refit, atlas)
    arrow(data, pairs, 'b', 't')

    # Per-frame lane
    cam = node(2, 9.6, 12, 5.4, 'Camera from pair\nplane through m, u;\nu−m to the right')
    ray = node(17, 9.6, 12, 5.4, 'Ray p(s) = o + s e\nclip to cube\nand cut plane')
    skip = node(32, 9.6, 13, 5.4, 'Skip empty bricks\n48³ distance map,\nswept by the warp', 'B')
    march = node(48, 9.6, 14, 5.4, 'March 0.75 mm in\nS(p + t D(p)) ≥ 0.49,\n5 bisections', 'C')
    shade = node(65, 9.6, 14, 5.4, 'Shade: warped gradient,\n6 shadow samples,\nrim and highlight', 'C')
    color = node(82, 9.6, 16, 5.4, 'Color the section\nMRI, motion, tissue\nor sensitivity', 'A')
    gbuf = node(82, 1.6, 16, 5, 'Color and hit depth s_h\nof both panes')
    compare = node(62, 1.6, 16, 5, 'Comparison pass:\ndifference, hidden\nmotion, arrows', 'D')
    occ = node(32, 1.6, 13, 5, 'Occupancy map from\nMRI and D, built on\nfirst use (1.6 s)', 'B')
    arrow(cam, ray); arrow(ray, skip); arrow(skip, march); arrow(march, shade); arrow(shade, color)
    arrow(color, gbuf, 'b', 't'); arrow(gbuf, compare, 'l', 'r')
    arrow(occ, skip, 't', 'b')
    ax.annotate('', xy=(55.5, 4.1), xytext=(62, 4.1),
                arrowprops=dict(arrowstyle='-|>,head_length=.35,head_width=.18', lw=.7, color='#8a8a8a'))
    ax.text(55, 4.1, 'screen', ha='right', va='center', fontsize=5.5, color=MUTED)

    # Uploads from the offline lane into the shader as 3D textures
    for src, dst_x in ((textures, 55.0), (field, 41.0), (atlas, 90.0)):
        x, y, w, h = src
        ax.annotate('', xy=(dst_x, 15.0), xytext=(dst_x, y), arrowprops=dict(
            arrowstyle='-|>,head_length=.35,head_width=.18', lw=.6, color='#a9a9a9', ls=(0, (2, 1.5))))
    ax.text(56.0, 17.2, '3D textures, trilinear', fontsize=5, color=MUTED, ha='left', va='center')
    fig.savefig(OUT / 'fig-architecture.pdf', bbox_inches='tight', pad_inches=.01)
    plt.close(fig)


# ---------------------------------------------------------------- Figure: results
def label(ax, text):
    ax.text(-.02, 1.04, text, transform=ax.transAxes, fontsize=7, fontweight='bold', ha='right', va='bottom')


def results():
    fig = plt.figure(figsize=(7.0, 3.55))
    top = fig.add_gridspec(1, 4, left=.005, right=.995, top=.97, bottom=.56, wspace=.04)
    bottom = fig.add_gridspec(1, 4, left=.06, right=.99, top=.44, bottom=.09, wspace=.55)

    # Row 1: B sample counts, D arrows with and without the depth test
    s = json.loads((RAW / 'samples.json').read_text())
    n = s['size']
    plain, skipped = (np.array(s[k], float).reshape(n, n) for k in ('plain', 'skip'))
    cmap = LinearSegmentedColormap.from_list('blue', ['#e9f2fc', '#a9cdf3', BLUE, '#0b2e59'])
    norm = PowerNorm(.5, 0, plain.max())
    for i, (img, title) in enumerate(((plain, f'B: samples per pixel, no skipping'),
                                      (skipped, f'B: with skipping'))):
        ax = fig.add_subplot(top[0, i])
        ax.imshow(img, cmap=cmap, norm=norm, interpolation='nearest')
        bare(ax)
        ax.set_title(title, pad=2.5)
        ax.text(.03, .97, '(' + 'ab'[i] + ')', transform=ax.transAxes, fontsize=7, fontweight='bold', va='top')
        ax.text(.97, .97, f'mean {img.mean():.1f}', transform=ax.transAxes, fontsize=6, ha='right', va='top')
        if i == 1:
            cax = ax.inset_axes([.70, .06, .26, .035])
            cb = fig.colorbar(plt.cm.ScalarMappable(norm=norm, cmap=cmap), cax=cax, orientation='horizontal')
            cb.set_ticks([0, 50, 250]); cb.ax.tick_params(labelsize=5, length=1.5, pad=1)
            cb.outline.set_linewidth(.4)
    for i, (name, title) in enumerate((('arrowsNoDepth', 'D: arrows, depth test off'),
                                       ('arrowsDepth', 'D: arrows, depth test on'))):
        ax = fig.add_subplot(top[0, 2 + i])
        img = crop(pane(name))
        image_axis(ax, img, title, '(' + 'cd'[i] + ')')
        scale_bar(ax, img.shape[1], mm=10)

    # Row 2, (e): held-out error per pair after resection, against no warp
    sens = load('sensitivity-results.json')
    ax = fig.add_subplot(bottom[0, 0])
    rows = sens['after']['rows']
    pairs = [r['pair'] for r in rows]
    for r in rows:
        ax.plot([r['pair']] * 2, [r['identity'], r['held']], color='#c8c8c8', lw=.8, zorder=1)
    ax.scatter(pairs, [r['identity'] for r in rows], s=10, facecolor='white', edgecolor=MUTED, lw=.7, zorder=2,
               label='no warp')
    ax.scatter(pairs, [r['held'] for r in rows], s=10, color=AFTER, edgecolor='white', lw=.4, zorder=3,
               label='warp, held out')
    worst = max(rows, key=lambda r: r['held'])
    ax.annotate(f'pair {worst["pair"]}: {worst["held"]:.1f} mm', (worst['pair'], worst['held']),
                xytext=(-5, 0), textcoords='offset points', ha='right', va='center', fontsize=5.5)
    ax.set_xticks(pairs); ax.set_xlabel('pair (after resection)'); ax.set_ylabel('error at held-out point (mm)')
    ax.legend(loc='upper left', handletextpad=.2, borderaxespad=0, ncol=2, columnspacing=.6)
    ax.set_ylim(0, 13.5); label(ax, '(e)')

    # (f): refit spread does not predict the error
    ax = fig.add_subplot(bottom[0, 1])
    for stage, colr, mk in (('before', BEFORE, 'o'), ('after', AFTER, 's')):
        r = sens[stage]['rows']
        ax.scatter([x['nested'] for x in r], [x['held'] for x in r], s=10, color=colr, marker=mk, edgecolor='white',
                   lw=.4, label=f'{stage} (ρ = {sens[stage]["nestedSpearman"]:.2f})')
    ax.set_xlabel('spread of inner refits (mm)'); ax.set_ylabel('held-out error (mm)')
    ax.legend(loc='upper right', handletextpad=.1, borderaxespad=0); label(ax, '(f)')

    # (g): C, error against time for each ray step, with and without skipping
    acc, times = load('accuracy.json'), load('accuracy-times.json')
    ax = fig.add_subplot(bottom[0, 2])
    med = {(t['name'], t['skip']): t['median'] for t in times['times'] if t['group'] == 'step'}
    steps = acc['steps']
    for skip, colr, name in ((False, MUTED, 'all samples'), (True, BLUE, 'skipping')):
        xs = [med[(f'{st["step"]:g}', skip)] for st in steps]
        ys = [st['visiblePercent'] for st in steps]
        ax.plot(xs, ys, color=colr, lw=1, marker='o', ms=3, mec='white', mew=.4, label=name)
        at = -1 if skip else 2            # skipping: left of its last point; all samples: beside 1.5 mm
        ax.annotate(name, (xs[at], ys[at]), xytext=(-5, 0) if skip else (5, 3), textcoords='offset points',
                    ha='right' if skip else 'left', va='center' if skip else 'bottom', fontsize=5.8, color=colr,
                    fontweight='bold')
        if skip:
            for st, x, y in zip(steps, xs, ys):
                ax.annotate(f'{st["step"]:g}', (x, y), xytext=(3, 1), textcoords='offset points', fontsize=5,
                            color=MUTED)
    ax.set_xscale('log'); ax.set_yscale('log')
    ax.set_xticks([20, 50, 100, 200]); ax.set_xticklabels(['20', '50', '100', '200'])
    ax.set_yticks([.2, 1, 5, 20]); ax.set_yticklabels(['0.2', '1', '5', '20'])
    ax.minorticks_off()
    ax.set_xlabel('frame time, both 640² panes (ms)'); ax.set_ylabel('visibly wrong surface pixels (%)')
    ax.text(.97, .97, 'point labels: ray step (mm)', transform=ax.transAxes, ha='right', va='top', fontsize=5,
            color=MUTED); label(ax, '(g)')

    # (h): D, share of moved pixels that the two pictures hide, for each pair of limits
    cmp = load('compare.json')
    ax = fig.add_subplot(bottom[0, 3])
    sw = cmp['sweeps']
    names = [f'{w["moved at least (mm)"]:g} mm, {w["changed by (of 255)"]}' for w in sw]
    vals = [w['hidden % of moved'] for w in sw]
    order = np.argsort(vals)
    y = np.arange(len(sw))
    colors = [BLUE if (sw[i]['moved at least (mm)'] == 1 and sw[i]['changed by (of 255)'] == 8) else '#9dc3ee'
              for i in order]
    ax.barh(y, [vals[i] for i in order], color=colors, height=.6)
    for yy, i in zip(y, order):
        ax.text(vals[i] + 1.2, yy, f'{vals[i]:.0f}%', va='center', fontsize=5.5)
    ax.set_yticks(y); ax.set_yticklabels([names[i] for i in order])
    ax.set_xlim(0, 75); ax.grid(axis='y', visible=False)
    ax.set_xlabel('moved but unchanged (% of moved)'); label(ax, '(h)')

    ax.tick_params(axis='y', length=0)

    fig.savefig(OUT / 'fig-results.pdf', bbox_inches='tight', pad_inches=.01)
    plt.close(fig)


if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    teaser(); architecture(); results()
    print('Wrote', ', '.join(p.name for p in sorted(OUT.glob('fig-*.pdf'))))
