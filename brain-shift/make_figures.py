"""Build the report figures from the captured panes and the saved results.

    node capture_figures.mjs      # once, renders figures/raw/ in Chrome
    python -B make_figures.py     # writes figures/fig-*.pdf

Every number shown is read from a results file in this folder: accuracy.json,
accuracy-times.json, compare.json, validation/results/*-all-cases.csv,
validation/results/timing-paired.csv and figures/raw/samples.json. The overview
(figure_pipeline.py) is computed from the Case 1 data. The Case 5 panes in
figures/raw/ come from check-all-cases.mjs, see validation/REPRODUCE.md.
"""
import csv
import json
from pathlib import Path

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.colors import LinearSegmentedColormap, PowerNorm
from matplotlib.patches import Rectangle
from matplotlib.patheffects import withStroke
import numpy as np
from PIL import Image

import figure_pipeline

ROOT = Path(__file__).resolve().parent
RAW = ROOT / 'figures' / 'raw'
OUT = ROOT / 'figures'
WIDTH = 7.0                                     # inches, full text width

RED = '#d62728'                                 # zoom boxes, as in the reference figures
BLUE, ORANGE, TEAL = '#257de0', '#f47230', '#00b894'
AMBER = '#f2a33a'                               # the viewer's MRI point color
INK, MUTED, LIGHT = '#1a1a1a', '#6b6b6b', '#d9d9d9'

# Libertinus is the open successor of the Libertine and Biolinum fonts of acmart (subset, SIL OFL).
for font in (ROOT / 'figures' / 'fonts').glob('*.ttf'):
    matplotlib.font_manager.fontManager.addfont(font)
SANS = 'Libertinus Sans'

plt.rcParams.update({
    'font.family': SANS, 'mathtext.fontset': 'custom', 'mathtext.it': 'Libertinus Serif:italic', 'mathtext.rm': SANS,
    'axes.unicode_minus': False, 'font.size': 7.5, 'axes.titlesize': 7.8, 'axes.labelsize': 7.8, 'xtick.labelsize': 6.5, 'ytick.labelsize': 6.5,
    'legend.fontsize': 6.5, 'axes.linewidth': .5, 'axes.edgecolor': '#444444', 'xtick.major.width': .5,
    'ytick.major.width': .5, 'xtick.major.size': 2, 'ytick.major.size': 2, 'xtick.color': '#444444',
    'ytick.color': '#444444', 'axes.spines.top': False, 'axes.spines.right': False, 'legend.frameon': False,
    'pdf.fonttype': 42, 'savefig.dpi': 300, 'text.color': INK, 'axes.labelcolor': INK})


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
                if c >= 2:
                    # Projected pair 9 in the 960 px pane, computed with the viewer's camera.
                    for (x, y), colr in (((429.1, 424.5), AMBER), ((379.4, 407.0), TEAL)):
                        ax.scatter(x - ZOOM[0], y - ZOOM[1], s=13, color=colr, ec='white', lw=.7, zorder=5)
        axes[r][0].set_ylabel(label, labelpad=3)
    # Sensitivity scale, with the ink ramp and square-root coordinate of paint() in landmark-shader.js.
    u = np.linspace(0, 1, 256)[:, None]
    violet, magenta, yellow = (np.array(c) for c in ((.29, .22, .66), (.83, .25, .57), (1., .87, .29)))
    ramp = violet + (magenta - violet) * np.minimum(1, 2 * u)
    ramp = ramp + (yellow - ramp) * np.maximum(0, 2 * u - 1)
    axes[2][5].add_patch(Rectangle((.42, .03), .55, .23, transform=axes[2][5].transAxes, fc='white', alpha=.85, lw=0))
    bar = axes[2][5].inset_axes([.47, .17, .37, .055])
    bar.imshow(ramp[None], aspect='auto', extent=(0, 1, 0, 1))
    bar.set_yticks([]); bar.set_xticks([0, .5, 1]); bar.set_xticklabels(['0', '1', '≥4 mm'])
    bar.tick_params(length=0, pad=1, labelsize=6, colors='black')
    for side in bar.spines.values():
        side.set_visible(True); side.set_color('white'); side.set_linewidth(.4)
    # One scale bar, in the last enlarged panel (10 mm at zoom 135% and 960 px).
    ax = axes[3][5]
    px_per_mm = 960 / (168 / 1.35)
    ax.plot([370, 370 + 10 * px_per_mm], [342, 342], color='white', lw=1.1, solid_capstyle='butt')
    ax.text(370 + 5 * px_per_mm, 332, '10 mm', color='white', fontsize=6.5, ha='center', va='bottom')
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
            line = f'{n:.1f} samples/px · {half_up(ms[(key, skip)])} ms\ncolor error {s["visiblePercent"]:.2f}%'
        ax.text(.5, -.04, line, transform=ax.transAxes, ha='center', va='top', fontsize=6.8, linespacing=1.2)
    fig.savefig(OUT / 'fig-raysteps.pdf', bbox_inches='tight', pad_inches=.01, metadata={'CreationDate': None})
    plt.close(fig)


# ------------------------------------------------------------------ Figure 3
def overview():
    fig = plt.figure(figsize=(WIDTH, 1.38))
    figure_pipeline.draw(fig, [fig.add_axes([i / 5 + .004, .235, .192, .745]) for i in range(5)])
    fig.savefig(OUT / 'fig-overview.pdf', bbox_inches='tight', pad_inches=.01, metadata={'CreationDate': None})
    plt.close(fig)


# ------------------------------------------------------------------ Figure 4
def comparison():
    cmp = load('compare.json')
    after = next(r for r in cmp['summary'] if r['stage'] == 'after' and r['cut'] == 0)
    panels = [('pre', '(a) Pre-op MRI', ''), ('mri3', '(b) Warped MRI', ''),
              ('difference', '(c) Image difference', 'brightness gap of (a) and (b)'),
              ('hidden', '(d) Hidden motion', f'{after["hidden % of moved"]:.0f}% hidden across 8 views'),
              ('arrowsNoDepth', '(e) Arrows, no depth test', 'drawn over the surface'),
              ('arrowsDepth', '(f) Arrows, depth test', 'parts behind it removed')]
    cell = WIDTH / 6 - .02
    fig = plt.figure(figsize=(WIDTH, cell * .75 + .36))
    gs = fig.add_gridspec(1, 6, left=0, right=1, bottom=.17, top=.88, wspace=.04)
    for i, (name, title, note) in enumerate(panels):
        ax = fig.add_subplot(gs[0, i])
        a = img(name)
        k = a.shape[0] / 960
        show(ax, cut(a, (270, 262, 530, 457) if name.startswith('arrows') else tuple(round(v * k) for v in ZOOM)))
        ax.set_title(title, pad=2.5)
        if note:
            ax.text(.5, -.04, note, transform=ax.transAxes, ha='center', va='top', fontsize=6.8)
    fig.savefig(OUT / 'fig-compare.pdf', bbox_inches='tight', pad_inches=.01, metadata={'CreationDate': None})
    plt.close(fig)


# ------------------------------------------------------------------ Figure 5
def table(name):
    with open(ROOT / 'validation' / 'results' / name, newline='', encoding='utf-8') as f:
        return list(csv.DictReader(f))


def patients():
    """Leave-one-out error of the warp and of a rigid map for every patient, under Table 1."""
    rows = [r for r in table('landmarks-all-cases.csv') if r['flagged_removed'] == '0']
    fig, axes = plt.subplots(1, 2, figsize=(3.33, 1.42), sharey=True, gridspec_kw={'wspace': .06})
    fig.subplots_adjust(left=.095, right=.995, top=.89, bottom=.2)
    for ax, stage, title in zip(axes, ('before', 'after'), ('Before', 'After')):
        r = sorted((x for x in rows if x['stage'] == stage), key=lambda x: float(x['warp']))
        x = np.arange(len(r)); warp = np.array([float(v['warp']) for v in r]); rigid = np.array([float(v['rigid']) for v in r])
        better = rigid < warp
        ax.vlines(x, np.minimum(warp, rigid), np.maximum(warp, rigid), color=np.where(better, '#c9d3dc', '#f3b6ae'), lw=1.6, zorder=1)
        ax.scatter(x, warp, s=9, color=RED, lw=0, zorder=3, label='Landmark warp')
        ax.scatter(x, rigid, s=9, color=BLUE, lw=0, zorder=3, label='Rigid map')
        ax.set_title(f'{title}: rigid better in {better.sum()}/{len(r)}', pad=3, fontsize=7.2)
        ax.set(xlim=(-.8, len(r) - .2), ylim=(0, 4.6), xticks=[], yticks=range(5))
        ax.set_xlabel('Patients, sorted by warp error', labelpad=3, fontsize=7.2)
        ax.grid(axis='y', color='#e6e8ea', lw=.4); ax.set_axisbelow(True)
    axes[1].tick_params(axis='y', length=0)
    axes[1].spines['left'].set_visible(False)
    axes[0].set_ylabel('Mean error (mm)', labelpad=2, fontsize=7.2)
    axes[0].legend(loc='upper left', handletextpad=.1, borderpad=.1, labelspacing=.2, borderaxespad=.2, fontsize=6.8)
    fig.savefig(OUT / 'fig-patients.pdf', bbox_inches='tight', pad_inches=.01, metadata={'CreationDate': None})
    plt.close(fig)


def charts():
    """Line plots in the manner of the reference paper: framed axes, no grid, a title, a small legend."""
    acc, times, cmp = load('accuracy.json'), load('accuracy-times.json'), load('compare.json')
    style = {'axes.titlesize': 8.2, 'axes.labelsize': 7.5,
             'xtick.labelsize': 7, 'ytick.labelsize': 7, 'legend.fontsize': 7, 'axes.spines.top': True,
             'axes.spines.right': True, 'axes.linewidth': .6, 'axes.edgecolor': '#222222',
             'xtick.major.size': 2.5, 'ytick.major.size': 2.5}
    GRAY_LINE, BLUE_LINE = '#e06666', '#6fa8dc'
    AMBER_LINE, TEAL_LINE = '#f1b33c', '#45b5a6'
    with plt.rc_context(style):
        fig, axes = plt.subplots(1, 4, figsize=(WIDTH, 1.72), gridspec_kw={'wspace': .36})
        fig.subplots_adjust(left=.055, right=.995, bottom=.22, top=.88)

        def line(ax, xs, ys, colr, label):
            ax.plot(xs, ys, color=colr, lw=1.0, marker='o', ms=3.2, mfc=colr, mec=colr, label=label)

        def legend(ax, loc):
            lg = ax.legend(loc=loc, frameon=True, fancybox=False, edgecolor='#bbbbbb', framealpha=1,
                           borderpad=.3, handlelength=1.3, handletextpad=.4, labelspacing=.2, borderaxespad=.3, fontsize=6.6)
            lg.get_frame().set_linewidth(.5)

        # Ray step: color error against frame time, with and without skipping.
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
            ax.text(x - 2 if last else x + 5, y * (.88 if last else 1), f'$\\Delta={st["step"]:g}$', fontsize=6.3,
                    va='top' if last else 'center', ha='right' if last else 'left')
        ax.set_yscale('log'); ax.minorticks_off()
        ax.set_yticks([.1, .2, .5, 1, 2, 5, 10, 20]); ax.set_yticklabels(['0.1', '0.2', '0.5', '1', '2', '5', '10', '20'])
        ax.set_xlim(0, 215); ax.set_ylim(.09, 26); ax.set_xticks([0, 50, 100, 150, 200])
        ax.set_xlabel('Frame time (ms)'); ax.set_ylabel('Pixels with color error (%)')
        ax.set_title('(a) Ray step $\\Delta$ (mm)', pad=4)
        legend(ax, 'upper right')

        # Paired draw times per patient: geometric means over the views, as in summarize_all_cases.py.
        ax = axes[1]
        per = {}
        for r in table('timing-paired.csv'):
            per.setdefault(r['case'], []).append((float(r['swept_over_global']), float(r['full_repeat'])))
        ratio = np.array(sorted(tuple(np.exp(np.log(v).mean(0))) for v in per.values()))
        n = np.arange(1, len(ratio) + 1)
        ax.axhline(1, color='#888888', lw=.6, zorder=0)
        ax.scatter(n, ratio[:, 1], s=8, fc='white', ec='#8a929a', lw=.7, label='Full march, repeated')
        ax.scatter(n, ratio[:, 0], s=10, color=BLUE_LINE, lw=0, label='Swept / global')
        mean = np.exp(np.log(ratio[:, 0]).mean())
        ax.axhline(mean, color=BLUE_LINE, lw=.7, ls=(0, (3, 2)), zorder=0)
        ax.text(len(n) + .6, mean - .008, f'mean {mean:.2f}', fontsize=6.5, color='#3f7fb8', ha='right', va='top')
        ax.set(xlim=(0, len(n) + 1), ylim=(.7, 1.29), xticks=[1, 7, 14, 21], xlabel='Patients, sorted', ylabel='Ratio of draw times')
        ax.set_title('(b) Draw time per patient', pad=4, fontsize=7.8)
        legend(ax, 'upper left')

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
                (axes[2], '(c) Hidden motion, Case 1', 'Brightness limit (levels of 255)', [4, 8, 16], lambda x: (1, x)),):
            for stage, colr, name in (('before', AMBER_LINE, 'Before resection'), ('after', TEAL_LINE, 'After resection')):
                line(ax, xs, [share[(stage, *key(x))] for x in xs], colr, name)
            ax.set_xscale('log', base=2); ax.minorticks_off()
            ax.set_xticks(xs); ax.set_xticklabels([f'{x:g}' for x in xs])
            ax.set_xlim(xs[0] / 1.25, xs[-1] * 1.25); ax.set_ylim(0, 100)
            d = xs[1]
            ax.axvline(d, color='#cccccc', lw=.6, ls=(0, (2, 2)), zorder=0)
            ax.text(d * 1.04, 3, 'default', fontsize=6.3, color='#777777', ha='left', va='bottom')
            ax.set_xlabel(xlabel); ax.set_ylabel('Hidden share (%)', labelpad=2)
            ax.set_title(title, pad=4, fontsize=7.8)
            # Shares rise along one axis and fall along the other, so the free corner differs.
            legend(ax, 'upper left' if key(0)[0] == 1 else 'upper right')
        # The same share for every patient on T1, both stages pooled, with and without the rigid part of the motion.
        ax = axes[3]
        shares = {}
        for r in table('hidden-all-cases.csv'):
            if r['levels'] == '8':
                k = shares.setdefault((r['kind'], int(r['case'])), [0, 0])
                k[0] += int(r['hidden']); k[1] += int(r['moved'])
        order = sorted((c for kind, c in shares if kind == 'warp'), key=lambda c: shares[('warp', c)][0] / shares[('warp', c)][1])
        n = np.arange(1, len(order) + 1)
        for kind, colr, name in (('residual', TEAL_LINE, 'Rigid part removed'), ('warp', AMBER_LINE, 'Landmark warp')):
            ax.scatter(n, [100 * shares[(kind, c)][0] / shares[(kind, c)][1] for c in order], s=10, color=colr, lw=0, label=name)
        ax.set(xlim=(0, len(order) + 1), ylim=(0, 100), xticks=[1, 7, 14, 21], xlabel='Patients, sorted', ylabel='')
        ax.set_ylabel('Hidden share (%)', labelpad=2)
        ax.set_title('(d) Hidden motion per patient', pad=4, fontsize=7.8)
        legend(ax, 'lower right')
        fig.savefig(OUT / 'fig-charts.pdf', bbox_inches='tight', pad_inches=.01, metadata={'CreationDate': None})
        plt.close(fig)


# ------------------------------------------------------------------ Figure 6, one column
def skipping():
    """Samples per pixel with and without skipping, and what a map without deformation loses."""
    s = json.loads((RAW / 'samples.json').read_text())
    n = s['size']
    plain, skipped = (np.array(s[k], float).reshape(n, n) for k in ('plain', 'skip'))
    cmap = LinearSegmentedColormap.from_list('blue', ['#eef5fd', '#a9cdf3', BLUE, '#0b2e59'])
    norm = PowerNorm(.5, 0, plain.max())
    pane = lambda name: (lambda a: a[:, a.shape[1] // 2:])(img('case5-' + name))      # the warped pane
    full, static, swept = pane('full'), pane('static'), pane('swept')
    wide, close = (30, 110, 930, 785), (452, 152, 812, 422)
    changed = lambda a: int((a != full).any(2).sum())
    fig = plt.figure(figsize=(WIDTH, 1.13))
    gs = fig.add_gridspec(1, 6, left=0, right=1, bottom=.13, top=.88, wspace=.04)
    axes = [fig.add_subplot(gs[0, i]) for i in range(6)]
    for ax, a, title in ((axes[0], plain, '(a) Samples, full march'), (axes[1], skipped, '(b) Samples, skipping')):
        ax.imshow(cut(a, (0, 60, 640, 540)), cmap=cmap, norm=norm, interpolation='nearest')
        bare(ax); ax.set_title(title, pad=2.5)
        ax.text(.5, -.04, f'mean {a.mean():.1f} per pixel', transform=ax.transAxes, ha='center', va='top', fontsize=6.8)
    axes[1].add_patch(Rectangle((.03, .03), .56, .2, transform=axes[1].transAxes, fc='white', alpha=.9, lw=0))
    cax = axes[1].inset_axes([.07, .155, .46, .045])
    cb = fig.colorbar(plt.cm.ScalarMappable(norm=norm, cmap=cmap), cax=cax, orientation='horizontal')
    cb.set_ticks([0, 25, 100, 250]); cb.ax.tick_params(labelsize=5.8, length=0, pad=1); cb.outline.set_linewidth(.3)
    box = (close[0] - wide[0], close[1] - wide[1], close[2] - wide[0], close[3] - wide[1])
    show(axes[2], cut(full, wide), box)
    panels = (('(c) Case 5, full march', 'mean offset 12.0 mm'), ('(d) Full march', 'reference'), ('(e) Undeformed map', f'{changed(static):,} pixels changed'),
              ('(f) Swept map (ours)', f'{changed(swept)} pixels changed'))
    for ax, a in zip(axes[3:], (full, static, swept)):
        show(ax, cut(a, close))
    for ax, (title, note) in zip(axes[2:], panels):
        ax.set_title(title, pad=2.5)
        ax.text(.5, -.04, note, transform=ax.transAxes, ha='center', va='top', fontsize=6.8, color=RED if 'Undeformed' in title else INK)
    fig.savefig(OUT / 'fig-skipping.pdf', bbox_inches='tight', pad_inches=.01, metadata={'CreationDate': None})
    plt.close(fig)


if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    for old in ('fig-architecture.pdf', 'fig-results.pdf', 'fig-landmarks.pdf', 'fig-samples.pdf'):
        (OUT / old).unlink(missing_ok=True)
    teaser(); ray_steps(); overview(); comparison(); patients(); charts(); skipping()
    print('Wrote', ', '.join(p.name for p in sorted(OUT.glob('fig-*.pdf'))))
