"""Build the task C figures from accuracy.json and the captures of
node check-accuracy.mjs --images. Run: python3 -B accuracy_figures.py"""
import json
from pathlib import Path
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent
data = json.loads((ROOT/'accuracy.json').read_text())
plt.rcParams.update({'font.family': 'DejaVu Sans', 'font.size': 9, 'text.color': '#0b0b0b',
                     'axes.labelcolor': '#52514e', 'xtick.color': '#52514e', 'ytick.color': '#52514e'})


def capture(name):
    # Part of the right, warped pane where thin folds and vessels are visible.
    return Image.open(ROOT/'accuracy-captures'/(name+'.png')).convert('RGB').crop((760, 40, 1120, 300))


def strip(names, titles, path, reference=None):
    rows = 2 if reference else 1
    fig, axes = plt.subplots(rows, len(names), figsize=(7.2, 1.43*rows+.17), squeeze=False)
    for k, name in enumerate(names):
        axes[0][k].imshow(capture(name))
        axes[0][k].set_title(titles[k], fontsize=8.5)
        if reference:
            a, b = (np.asarray(capture(n)).astype(int) for n in (name, reference))
            worst = abs(a-b).max(axis=2)
            # White marks every pixel that differs by 8 levels or more in any channel.
            axes[1][k].imshow(np.where(worst >= 8, 255, 22), cmap='gray', vmin=0, vmax=255)
            axes[1][k].set_xlabel('reference' if name == reference else
                                  f'{100*(worst >= 8).mean():.1f}% of this crop differs', fontsize=8)
    for ax in axes.flat:
        ax.set_xticks([]); ax.set_yticks([])
        for side in ax.spines.values():
            side.set_visible(False)
    fig.subplots_adjust(left=.005, right=.995, top=.9 if reference else .86, bottom=.07 if reference else .01,
                        wspace=.03, hspace=.04)
    fig.savefig(path, dpi=220)
    plt.close(fig)


def cost():
    steps = data['steps']
    fig, ax = plt.subplots(figsize=(5.2, 3.2))
    error = [s['visiblePercent'] for s in steps]
    for key, color in [('samples', '#257de0'), ('skipSamples', '#f47230')]:
        ax.plot([s[key] for s in steps], error, '-o', color=color, lw=2, ms=6, mec='white', mew=1)
    for s in steps:
        ax.annotate(f"{s['step']:g} mm", (s['samples'], s['visiblePercent']), xytext=(6, 4),
                    textcoords='offset points', fontsize=8, color='#52514e')
    ax.set_xscale('log'); ax.set_yscale('log')
    ax.set_xticks([1, 3, 10, 30, 100, 300], ['1', '3', '10', '30', '100', '300'])
    ax.set_yticks([.2, .5, 1, 2, 5, 10, 20], ['0.2', '0.5', '1', '2', '5', '10', '20'])
    ax.minorticks_off()
    ax.set_xlim(.8, 1100)
    ax.set_ylim(.15, 25)
    ax.set_xlabel('MRI samples per pixel in the main march')
    ax.set_ylabel('Surface pixels that visibly differ (%)')
    ax.grid(color='#e1e0d9', lw=.6); ax.set_axisbelow(True)
    for side in ('top', 'right'):
        ax.spines[side].set_visible(False)
    ax.text(105, 9.2, 'Every sample', fontsize=8.5, weight='bold')
    ax.text(1.75, 11, 'With skipping', fontsize=8.5, weight='bold')
    fig.tight_layout()
    fig.savefig(ROOT/'accuracy-cost.png', dpi=220)
    plt.close(fig)


strip(['step-6', 'step-3', 'step-0.75', 'reference'],
      ['6 mm steps', '3 mm', '0.75 mm (standard)', f"{data['reference']['step']:g} mm (reference)"],
      ROOT/'accuracy-steps.png', 'reference')
strip(['shade-unlit', 'shade-diffuse', 'shade-noshadow', 'shade-full'],
      ['Unlit', 'Diffuse', '+ highlight and rim', '+ shadows (standard)'], ROOT/'accuracy-shading.png')
cost()
