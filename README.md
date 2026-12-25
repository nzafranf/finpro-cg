# Interactive Rendering of Estimated Brain Shift with Deformation-Aware Empty-Space Skipping

**Muhammad Aldo Fahrezy · Naufal Zafran Fadil · Sean Marcello Maheron · Ganesha Taqwa**
Universitas Indonesia · Computer Graphics (CSCE604029), 2026

[Paper (PDF)](brain-shift/report.pdf) · [Interactive viewer](brain-shift/index.html) · [Reproduction guide](brain-shift/README.md) · [Validation](brain-shift/validation/RESULTS.md)

![The same cutaway after resection: preoperative MRI, warped MRI with matched landmarks, and the comparison layer that marks motion with little change in brightness](brain-shift/compare-after-resection.png)

## Abstract

The brain moves during surgery, so a preoperative scan gradually stops matching the patient. We estimate this shift from landmarks matched between MRI and ultrasound and render it as interactive MRI cutaways in a browser. Because the estimated deformation can move tissue into a region that the renderer had marked empty, we bound the displacement of each brick over the full range of the warp slider. One distance map then serves every slider position, and rays stay on the original sampling grid. Across 21 patients, skipping with this map drew 3.0 to 3.6 times as fast as full marching on an integrated GPU, depending on resolution, and matched it in every view. A map that ignores the deformation was about 1% faster on average but changed 163 of 608 views, and still changed 43 after we removed the rigid part of the motion. A simpler global bound was equally exact. Our swept bounds took longer to build but drew in 13 to 15% less time and were faster in all 21 patients.

A faithful rendering can still show a wrong estimate. A rigid alignment predicted withheld landmarks better than our warp in 20 of 22 patients before resection and 17 of 20 after. On T1 images of the median patient, 45% of the pixels displaced by at least 1 mm before resection changed by fewer than eight of 255 brightness levels, so the viewer marks such motion explicitly.

## Contributions

| | Component | Where in the viewer | Details |
|---|---|---|---|
| A | **Landmark sensitivity.** Leave-one-out refits of the warp, held-out prediction error against identity, translation, rigid and affine baselines | MRI overlay → *Landmark sensitivity* | [SENSITIVITY.md](brain-shift/SENSITIVITY.md) |
| B | **Deformation-aware empty-space skipping.** Per-brick displacement bounds swept over the warp range, Chebyshev distance maps, exact-image validation | *Skip empty space* | [README § skipping](brain-shift/README.md) |
| C | **Shading and sampling accuracy.** Ray step, gradient normals and shadow sampling measured against a 0.05 mm reference | *Surface shading*, *Ray step* | [ACCURACY.md](brain-shift/ACCURACY.md) |
| D | **Comparative visualization.** Hidden-motion layer, image difference and depth-tested displacement arrows | *Compare*, *Displacement arrows* | [README § comparison](brain-shift/README.md) |

## Quick start

The viewer is a single static page and needs no installation, build step or server.

```sh
git clone https://github.com/nzafranf/finpro-cg.git
cd finpro-cg/brain-shift
# open index.html in Google Chrome (WebGL2 required)
```

1. Choose **3D cutaway** and press **Play shift**. The left pane keeps the preoperative MRI; the right pane applies the estimated warp.
2. Drag to orbit. **Cut** moves the section plane, **Warp** scales the displacement from 0 to 100%.
3. Switch on each component from the table above.

## Reproducing the results

Requirements: Python 3.10+ (`pip install -r brain-shift/requirements.txt`), Node.js 22+, and Google Chrome for
the headless browser checks. Every table and figure in the paper maps to one command; the full list, expected
outputs and runtimes are in [brain-shift/README.md](brain-shift/README.md).

| Result | Command (run in `brain-shift/`) | Output |
|---|---|---|
| Landmark fit and leave-one-out prediction | `python -B test_landmarks.py`, `python -B validate_landmarks.py` | `validation-results.json` |
| Prediction on all RESECT patients | see [validation/REPRODUCE.md](brain-shift/validation/REPRODUCE.md) | `validation/results/*.csv` |
| Empty-space skipping: exact images and sample counts | `node test-occupancy.js`, `node check-skipping.mjs` | `skipping.json` |
| Ray step, shadows and normals | `node check-accuracy.mjs --images`, `node check-accuracy.mjs --time` | `accuracy.json`, `accuracy-times.json` |
| Comparative visualization checks | `node check-compare.mjs` | `compare.json` |
| Paper figures | `node capture_figures.mjs`, then `python -B make_figures.py` | `figures/fig-*.pdf` |

Timings depend on the GPU and browser. The committed JSON files hold the values reported in the paper.

## Repository structure

```
brain-shift/
├── index.html, app.js, render.js, ...   WebGL2 viewer (no dependencies)
├── landmark-shader.js, occupancy.js     ray marching, warp and empty-space skipping
├── compare.js, compare-shader.js        comparative visualization
├── prepare*.py, sensitivity.py          data preparation and landmark refits
├── check-*.mjs, test*.js, test_*.py     validation and benchmarks
├── validation/                          all-patient protocol and raw results
├── figures/                             paper figures
├── report.tex, report.pdf               the paper (ACM acmart, acmtog)
└── *.json, *.png                        measured results used in the paper
```

## Data and license

All patient data come from the RESECT database (Xiao, Fortin, Unsgård, Rivaz and Reinertsen, 2017,
[doi:10.11582/2017.00004](https://doi.org/10.11582/2017.00004)) under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Case 1 is bundled in derived form with its
provenance; the validation scripts fetch other cases from a public mirror and verify them by SHA-256. Derived images and measurements in this
repository are distributed under the same license.

## Citation

```bibtex
@misc{fahrezy2026brainshift,
  title  = {Interactive Rendering of Estimated Brain Shift with Deformation-Aware Empty-Space Skipping},
  author = {Fahrezy, Muhammad Aldo and Fadil, Naufal Zafran and Maheron, Sean Marcello and Taqwa, Ganesha},
  year   = {2026},
  note   = {Computer Graphics final project, Universitas Indonesia}
}
```

## Acknowledgments

We thank sykdive for download assistance. As stated in the paper, we used Claude and ChatGPT (Codex) throughout
the project, from discussion to code, figures and text; the authors are responsible for the final work.
