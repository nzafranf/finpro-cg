# Interactive Rendering of Estimated Brain Shift with Deformation-Aware Empty-Space Skipping

An interactive WebGL2 viewer that shows a brain MRI next to an estimate of how the brain moved during surgery. Course project for Computer Graphics (CSCE604029), Universitas Indonesia.

## Quick start

**To run the viewer,** open [index.html](index.html) in Google Chrome. It works offline, with no installation, build or server. It needs a computer with WebGL2, which includes most integrated graphics from recent years. Loading takes a few seconds.

1. Choose **3D cutaway** and press **Play shift**. The left pane stays fixed and the right pane moves.
2. Drag to rotate. Move **Cut** and **Warp** to change the section and the amount of movement.
3. Try each part of the project in the 3D cutaway:

| Part | Owner | Where to find it |
|---|---|---|
| A. Landmark sensitivity | Muhammad Aldo Fahrezy | MRI overlay: **Landmark sensitivity** |
| B. Empty-space skipping | Naufal Zafran Fadil | **Skip empty space** |
| C. Shading and accuracy | Sean Marcello Maheron | **Surface shading** and **Ray step** |
| D. Comparative visualization | Ganesha Taqwa | **Compare** and **Displacement arrows** |

## Which cases does the viewer show?

The interactive viewer and film use RESECT Case 1. The separate T1 skipping study uses Cases 1–3 for brick sizes and fourfold stress tests, and every patient with MRI-to-ultrasound landmarks at 4 mm. The original timing shown in the film is the 640² AMD test in Table 2. The Apple M1 and Intel Iris Xe results in Section 6.3 use 320² panes. Do not pool these timings.

For the additional tests, see [validation protocol](validation/REPRODUCE.md), [raw outputs](validation/results/), [failure example](validation/results/comparison.png), and [limitations](validation/RESULTS.md). The commands below run on the included results without downloading scans.

```sh
python3 -B validate_landmarks.py
python3 -B summarize_validation.py validation/results
python3 -B repeated_runs.py
```

The second command regenerates CSV summaries. To collect new data, follow the protocol. The two extra T1 scans and four landmark files are fetched only for that step.

## Install the tools for the checks

Only the checks and measurements need these. Install the Python dependencies before running the checks above. Use Python 3.10 or newer, Node.js 22 or newer, and Google Chrome.

```sh
python -m pip install -r requirements.txt
```

- Use `python3` in place of `python` if your system needs it. On Windows use `python`.
- If Chrome is not in its usual place, set the `CHROME` environment variable to its path.
- Two optional animation exports (`browser-test.py --loop`, `--motion` and `--tissue`) also need `webpmux` from [libwebp](https://developers.google.com/speed/webp/download).
- The browser checks keep the graphics chip busy for a minute or more. Plug a laptop in.

## Reproduce the report's results

Run these from this folder.

| Result in the report | Command | Writes |
|---|---|---|
| Matched visualization benchmark | `node benchmark.mjs`, then `python -B check_benchmark.py` | `benchmark.json`, `bench-*.png` |
| Landmark fit and prediction | `python -B test_landmarks.py` | nothing |
| Landmark sensitivity (A) | `python -B sensitivity.py`, `python -B test_sensitivity.py`, `node benchmark.mjs --sensitivity` | nothing |
| Empty-space skipping (B) | `node test-occupancy.js`, `node check-skipping.mjs` | `skipping.json` |
| Ray step, shadows and normals (C) | `node check-accuracy.mjs --images`, `python -B accuracy_figures.py`, `node check-accuracy.mjs --time` | `accuracy.json`, `accuracy-*.png`, `accuracy-times.json` |
| Landmark prediction and skipping for all patients | [Commands](validation/REPRODUCE.md#all-patients) | `validation/results/*-all-cases.csv`, `timing-paired.csv` |
| Comparing the panes (D) | `node check-compare.mjs` | `compare.json` |
| Report figures | `node capture_figures.mjs`, the Case 5 images from [these commands](validation/REPRODUCE.md#all-patients), then `python -B make_figures.py` | `figures/raw/` (not committed), `figures/fig-*.pdf` |
| Earlier video prototypes (the current film is supplied separately) | `node video/capture_video.mjs`, then `python -B video/make_video.py`. Needs `pip install imageio-ffmpeg` for H.264 | `video/frames/`, `video/out/*.mp4` (neither committed) |
| Controlled validation | `node test.js`, `node oblique.js`, `python -B browser-test.py` | 16 PNG files |

Timings depend on the computer. The files in this folder hold the values used in the report, and these commands overwrite them. On Windows, `sensitivity.py` may report a difference in the last digits of `sensitivity-results.json`. The maps still match.

## Task A · Landmark sensitivity

Open [the sensitivity preset](index.html#sensitivity) or choose **Landmark sensitivity** in the MRI overlay selector. Toggle **All refits** and **Omit pair 9**, then drag Warp to zero. Select another bar to change the omitted pair and the plane through the endpoints. Color on the right measures variation in sampling position in mm. The image underneath always uses the full fit. No confidence or probability is inferred. The original three-mode timing table excludes this option.

[Method, validation and walkthrough](SENSITIVITY.md) · [All refits](sensitivity-spread.png) · [Omit pair 9](sensitivity-effect.png) · [Per-pair results](sensitivity-results.json)

## Graphics question

How does the display affect what a viewer can see of a 3D deformation? Start with the phantom and rotate along the shift axis to show how projection can hide changes. Then use the Case 1 cutaway to compare MRI only, tissue estimates and motion regions at identical camera and warp settings. The phantom tests projected coverage. The real case tests interpolation at withheld points. Neither experiment measures human detection accuracy.

## Matched 3D benchmark

Run from this folder. The recorded run used macOS and Node v25.9.0. The first command replaces the three benchmark screenshots and [raw measurements](benchmark.json) using an isolated headless Chrome profile. The second independently checks the saved results without launching Chrome. Report numbers describe the recorded run.

```sh
node benchmark.mjs
python3 -B check_benchmark.py
```

Chrome 159.0.8154.112, macOS 26.2, Apple M1 via ANGLE Metal. Same Case 1 post-resection pair 9, FLAIR, default orientation, 100% zoom, cut 0, markers off, both panes. The 1280 × 1100 browser window contains two square drawing regions. Each mode uses the same cosine warp cycle with 36 equally spaced phases, uncoupled from elapsed time. At each size the order rotates from MRI/motion/tissue to motion/tissue/MRI to tissue/MRI/motion. Each run starts with 12 warm-up frames. Screenshots use full warp after timing at 640 per pane.

| Pane | Mode and screenshot | Pooled FPS | Three runs (FPS) | Mean interval ms | Sync mean / p95 ms |
|---|---|---:|---|---:|---:|
|432²|MRI only|60.05|60.01 / 60.10 / 60.03|16.65|8.32 / 9.8|
|432²|Motion|60.02|60.00 / 60.00 / 60.06|16.66|8.81 / 9.6|
|432²|Tissue|59.99|59.99 / 60.01 / 59.98|16.67|8.54 / 9.8|
|640²|[MRI only](bench-off.png)|60.03|60.02 / 60.07 / 60.01|16.66|14.40 / 20.4|
|640²|[Motion](bench-motion.png)|56.34|50.18 / 60.04 / 60.00|17.75|14.27 / 19.4|
|640²|[Tissue](bench-tissue.png)|59.37|60.07 / 58.05 / 60.03|16.84|14.59 / 19.8|

FPS = 108 divided by total seconds between animation callbacks per row. The separate sync pass uses performance.now around the two-pane draw and a blocking 1-pixel readPixels, including UI updates, submission, GPU wait and readback. P95 uses nearest rank. Chrome logged CVDisplayLink creation failures. Headless callback rate does not measure physical display refresh. One slower motion run dominates the pooled 640 result. The stronger pattern is the increase in synchronized time at higher resolution. Loading, screenshot encoding and initial compilation are outside both timing windows.

Observed check output was `PASS: 18 runs, 648 intervals, 648 synchronized draws and three distinct captures`. Relative to MRI only, 10,027 motion pixels and 104,597 tissue pixels changed by ≥8 in any RGB channel in the 640² warped pane. This measures overlay extent, including dashed outlines. Visibility and segmentation accuracy require separate evaluation.

## Empty-space skipping

In the 3D cutaway, tick **Skip empty space** to march only through parts of the MRI that may contain the surface. It is off by default, and the image is the same either way.

**How it works.** [occupancy.js](occupancy.js) divides the 192 mm MRI cube into 48³ bricks of 4 mm. Each brick stores its distance, in bricks, to the nearest brick that may contain the surface. A ray in empty space jumps to the edge of the known empty box, then continues on the original 0.75 mm sample positions. Distance maps for volume skipping follow [Deakin and Knackstedt (2019)](https://doi.org/10.1145/3355088.3365164).

**Deformation.** The warped pane reads the MRI at `p + amount × offset(p)`. For each brick, we bound the offsets its samples can read and test the whole region reached for any amount from 0 to 1. The map therefore stays valid during playback. The fixed pane uses a simpler map without the warp.

```sh
node test-occupancy.js      # map only, no browser
node check-skipping.mjs     # images, sample counts and timing in installed Chrome
```

The browser check has been run on Windows and, in an earlier version, on an Apple M1 by Aldo's agent. It takes about a minute and writes [skipping.json](skipping.json).

| Check, 320² per pane, all four overlay modes | Result |
|---|---|
| Images with and without skipping | Identical RGB in all 896 views on the Radeon laptop ([skipping.json](skipping.json)), and in all 1,024 views with software rendering, which adds 128 views at 3 and 0.1875 mm steps ([skipping-software.txt](skipping-software.txt)) |
| Control that ignores the warp, estimated warp | Also identical in all 512 warped views |
| Control that ignores the warp, 4× exaggerated warp | 16 of 128 views lose pixels, at most 22 |

The second row matters. In the Case 1 views tested here, ignoring the warp made no visible difference, so the deformation-aware map is a safeguard and not a measured improvement. The exaggerated warp is not anatomical. It only shows that the check can detect a wrong map.

| Full warp, both panes | MRI samples per pixel | With skipping | Brick reads |
|---|---:|---:|---:|
|Before resection, cut 0|104.8|4.2|9.7|
|Before resection, cut 85|153.1|7.4|15.4|
|After resection, cut 0|90.2|3.0|7.6|
|After resection, cut 85|145.7|7.3|14.9|

These count samples in the main march only, not refinement, shading or shadows.

| Pane | Cut (mm) | Radeon laptop, original → skipping (ms) | Speedup | Apple M1, original → skipping (ms) | Speedup |
|---|---:|---:|---:|---:|---:|
|432²|0|20.75 → 13.20|1.57|9.90 → 5.15|1.92|
|432²|85|16.20 → 11.20|1.45|10.85 → 7.50|1.45|
|640²|0|17.65 → 10.10|1.75|11.40 → 7.15|1.59|
|640²|85|25.60 → 13.30|1.92|20.00 → 9.75|2.05|

Timings are preliminary: one run per machine, in Chrome 159. The laptop has integrated AMD Radeon graphics and ran Windows 10 on battery. The M1 values were [reported in review](https://github.com/nzafranf/finpro-cg/pull/2#issuecomment-7888146013) for commit 4e20445. Each value is the median synchronized time of 48 frames for both panes, post-resection, MRI only, with the two settings alternating. They include readback and use a different method from the benchmark table above. The laptop's original being slower at 432² than at 640² for cut 0 suggests its clock speed changed during the run. Time falls less than the sample count because shading, shadows and fixed costs remain.

The maps are built the first time skipping is switched on, which pauses the viewer for about 1.6 s on the laptop.

### Option A pilot · What does a local deformation bound buy us?

The viewer already builds one map per stage that covers the full slider range. This check compares that swept map with two alternatives in a temporary copy of the viewer. A global map uses the signed displacement range of the entire field on each axis. A current-position map caches each brick's extrema and rebuilds the distance map on every positive slider step. A static control deliberately ignores deformation.

Run from this directory with Chrome and Node.js installed.

```sh
deps=$(mktemp -d)
npm install --prefix "$deps" --no-save playwright
NODE_PATH="$deps/node_modules" node check-bounds.mjs
```

The command writes `bounds-bench.json`. The [reference run](bounds-bench-m1.json) used viewer commit `8b885f3`, Chrome 159 and an Apple M1. Each method rendered 80 two-pane views at 320² per pane across two stages, normal and 4× displacement, four paired camera and cut settings, and five slider positions from 0 to 1. The check compares RGBA, first-hit type and surface march index, and encoded depth against full marching.

Global, current-position and swept maps matched the reference on all three checks in all 80 views. The static control differed in three views, all at 4×. The separate original `node check-skipping.mjs --no-time` check also matched all 1,024 views with the viewer's swept maps.

| Method | Initial map build before / after resection (ms) | Median rebuild per step (ms) | Median synchronized draw (ms) |
|---|---:|---:|---:|
| Full march | — | — | 9.75 |
| Global | 72.8 / 73.6 | — | 5.70 |
| Current position | 1146.8 / 658.2 | 38.40 | 4.50 |
| Swept (viewer) | 530.7 / 770.6 | — | 4.85 |

Each initial build was timed once at normal displacement, excluding shared prefix sums and the rest map. Current-position setup includes a full-strength build to cache extrema. Medians cover 32 positive slider steps at normal displacement. Current-position uploads took a further median 1.50 ms per step. Global and swept maps upload once per sweep in this test. Upload and draw timings each include a one-pixel readback for synchronization. Diagnostic passes run separately.

The swept map marked fewer bricks occupied than the global map (22,279 vs 26,427 before resection and 22,270 vs 30,372 after). It took longer to build and had a lower median draw time in this run. This single-machine pilot uses a separate timing protocol from the report and video. It does not establish a general speedup or novelty.

## Shading and rendering accuracy

In the 3D cutaway, **Surface shading** shows the lighting one term at a time and **Ray step** changes the distance between samples. The standard values draw the original image. Against a 0.05 mm reference, the standard 0.75 mm step visibly changes about 1% of surface pixels, and 6 mm changes 17%. On one AMD laptop, a 0.1875 mm step with skipping took 47.5 ms against 54.7 ms for the original renderer, with about a fifth of the visible error.

![Surface detail lost with larger steps](accuracy-steps.png)

[Method, results and limits](ACCURACY.md) · [Raw results](accuracy.json) · `node check-accuracy.mjs`

## Task D · Comparative visualization

In the 3D cutaway, **Compare** adds a third pane next to the pre-op and warped MRI, and **Displacement arrows** draws the movement on the warped pane. Both are off by default, and [open the preset](index.html#compare) to start with them on. Moving the pointer over any pane marks the same pixel in all three and reads out how far that tissue moved and how much the picture changed there. Choosing a comparison switches the overlay to MRI only, because the overlays draw lines on the warped pane that would show up as a difference. Switching the comparison off again brings back the overlay you had.

![Case 1 after resection: pre-op MRI, warped MRI and a third pane. Top: image difference, with arrows on the warped pane. Bottom: hidden motion.](compare-after-resection.png)

**Image difference** shows `|brightness(warped) − brightness(pre-op)|` per pixel, on a scale of 0–255. It measures how much the rendered picture changed, not how far the tissue moved. A smooth surface sliding sideways, or tissue moving along the line of sight, barely changes the picture. An edge that appears or disappears changes it a lot with almost no movement.

**Hidden motion** puts a number on that gap. The first surface along each ray is stored with the image, so the 3D point behind every pixel is known and the warp field gives its displacement. A pixel is *moved* if that displacement is at least 1 mm and *changed* if its brightness differs by at least 8 of 255 levels (the limit the other viewer checks use). Teal is moved and changed, hatched amber is moved but not changed, and violet is changed without moving. The line under the panes gives the shares for the current view.

**Arrows.** Each arrow runs from where the surface tissue was before to where it is now, with the head on the displayed surface. Seeds sit on a coarse pixel grid. Color goes from amber at the start to teal at the head. A ring means the tissue moved mostly along the view, so an arrow would shrink to a dot. The arrow is a 3D segment, so its far end can lie inside the brain. The part more than 1.5 mm behind the surface drawn at that pixel is hidden, which can be switched off with **Hide behind surface**. **Length** stretches the arrow about its head. Arrows longer than about one and a half grid cells are shortened to fit, so very large movements are drawn below scale.

```sh
node check-compare.mjs             # checks and measurements in installed Chrome, writes compare.json
node check-compare.mjs --no-time   # checks only
```

The check takes under two minutes on a laptop. Its CPU side decodes the MRI and field images itself and shares no code with the shader.

| Check | Result |
|---|---|
| Pre-op and warped panes with the third pane on, against the viewer without it | 48 views. Identical in about half of the runs on the Intel laptop; in the others up to 82 of 35.8 million pixel comparisons (0.0002%) differ by one level in one channel. Identical on software rendering. The check allows a one-level difference |
| Switching the comparison off restores the overlay chosen before | Passes |
| Image difference at 1487 random pixels, against the two panes read back | Within 0.5 of 255 levels |
| Displacement at the same pixels, against a CPU lookup of the field | Within 0.025 mm |
| Stored depth lands on the 0.49 isosurface (or on the cut face) | Within 0.012 of the threshold |
| Points on arrow centre lines in front of the surface are drawn | 620 of 622 |
| Points behind the surface are not drawn | 3 of 244 drawn, 241 hidden |
| Control: the same 244 points with the depth test off | 244 of 244 drawn |

The last two rows use a warp exaggerated four times for some views, to get enough hidden points. That warp is not anatomical. The arrowhead is one flag at the tip, so it is shown or hidden by the depth at the tip, and the check judges head points the same way. On a short, steep arrow the back of the head can lie behind the surface along the line of sight but is still drawn: 17 of 299 head points in this run. Before this rule was written into the check, those 17 points were what showed up as "behind the surface but drawn". The 3 shaft points that are drawn have not been traced.

**What a side-by-side view hides**, 432² per pane, MRI only, full warp, 8 camera views per row (4 orbits, 2 pairs):

| Case 1 | Surface pixels moved ≥ 1 mm | Of those, image changed | Moved but unchanged | Changed without moving | Share of the shift across the view |
|---|---:|---:|---:|---:|---:|
| Before resection, cut 0 | 4.1% | 57% | 43% | 1.4% of surface | 0.82 |
| After resection, cut 0 | 3.6% | 68% | 32% | 0.5% of surface | 0.82 |

Most of the surface is far from the landmarks and does not move, so only a few percent of pixels count as moved. At cut 30 and 85 the visible surface barely moves after resection, and before resection about half of what moves is hidden. The shares depend on both limits:

| Moved at least | Changed by | Moved but unchanged |
|---:|---:|---:|
| 1 mm | 8 | 39% |
| 0.5 mm | 8 | 54% |
| 2 mm | 8 | 29% |
| 1 mm | 4 | 22% |
| 1 mm | 16 | 60% |

These pool cuts 0 and 30 over both stages. The thresholds are our choice, and no observer was tested, so "hidden" means the rendered pictures differ by less than the limit, not that a person would miss it. The share across the view is the sum of the in-plane displacement over the sum of the 3D displacement, for moved pixels. The depth test removes 16% of arrow pixels in the cut 0 views before resection (648 against 773 per view) and 15% after (483 against 570).

**Footprint against the colour map.** The viewer's existing Motion overlay tints every moved pixel and draws dashed contours. In the cut 0 views it changes 4234 pixels per view before resection and 3362 after, against 3795 and 2979 pixels that moved by 1 mm or more. The arrows change 648 and 483 pixels, about 15% of the colour map's footprint, so they leave most of the MRI visible. The price is that they show the movement only at a sparse grid of points. The colour map gives a value everywhere but cannot show direction.

| Time for all panes, after resection, cut 0 | 432² | 640² |
|---|---:|---:|
| Viewer without Task D | 12.80 ms | 25.40 ms |
| Colour map (the existing Motion overlay) | 12.75 (1.00×) | 25.55 (1.01×) |
| Difference | 13.05 (1.02×) | 28.00 (1.10×) |
| Hidden motion | 12.40 (0.97×) | 28.05 (1.10×) |
| Arrows | 13.45 (1.05×) | 29.15 (1.15×) |
| Difference and arrows | 12.45 (0.97×) | 29.50 (1.16×) |

Median synchronized time of 48 frames, four alternating rounds, Intel Iris Xe laptop, Chrome 159 on Windows. The overhead is the extra pass over the pixels, plus 25 field lookups per pixel for arrows. Ratios below 1 are noise, not a speedup. The 640² baseline took 14.55, 22.40 and 25.40 ms in three runs on this laptop, so only the ratios inside one run mean anything, and across runs arrows have ranged from 0.91× to 1.24×. Read the overhead as "between 0 and about 25%". The colour map is drawn inside the main shader, so it adds no pass and costs about nothing. The panes are drawn into a texture first when any of this is on, and straight to the canvas otherwise, so the viewer is unchanged with Compare off.

## Case 1 landmark comparison

[Play tissue animation](index.html#tissues) · [Side-by-side endpoint](resect-after-tissue.png)

![Animated estimated MRI tissue classes](resect-tissue.webp)

**Tissue estimates** is the default. Gold indicates white-like signal, violet gray-like signal and cyan a candidate ventricular fluid region. White dashes in the moving pane mark original white and fluid boundaries on the section. Change cut depth to inspect the 3D masks. Select **MRI only** to inspect the raw contrast. The same source masks move with the MRI for both stages. These are approximate intensity classes, with no reviewed labels, tumor delineation or post-op segmentation. Abnormal tissue, vessels, shading and partial volume can fool the classifier. The ventricular estimate omits smaller components and inferior portions.

Run `python3 -B anatomy.py` to reproduce and check the atlas or append `--build` to regenerate it. On the 192³ MRI grid the largest central dark component (T1 < 76, FLAIR < 57, z ≥ 105 in the ellipsoid in anatomy.py) is closed once. The largest connected support above 55 with T1 < 195 and FLAIR > 25 excludes that fluid. Inside, T1 above local mean + 0.23 standard deviations is white-like. The remainder is gray-like. Gaussian-weighted moments use σ = 10 mm. Fluid, white and inclusive brain masks are softened at σ = 0.85 mm and stored as RGB. Thresholding at byte 128 yielded 5,576 fluid, 457,220 white-like and 702,432 gray-like voxels. Connectivity, nesting and XYZ round trip passed. Thresholds were selected for this case.

`python3 -B browser-test.py --tissue` passed both stages and exports the 80-frame WebP at 158% zoom. At default zoom, zero to full warp changed red by ≥8 in 8,957/409,600 pixels before resection and 6,409/409,600 after, with dashes enabled at both endpoints. The fixed pane was byte-identical between endpoint and midpoint. These are image checks, sensitive to color choice.


The default 3D cutaway uses [RESECT](https://doi.org/10.11582/2017.00004) Case 1 in world coordinates. In **Matched slices**, **left** is the preoperative MRI. **Middle** is the same MRI warped to match one set of ultrasound landmarks. **Right** is the actual ultrasound from that stage. There is no postoperative MRI in this comparison. The estimated field uses all pairs in the selected set and never reads the synthetic probe or peak controls.

![Animated 3D warp at 158 percent zoom, post-resection pair 9](resect-motion.webp)

**Play shift** cycles from the original to the fitted endpoint and back in 5.6 seconds. Pause or drag **Warp** to inspect intermediate positions. The left pane stays fixed. The renderer samples the MRI at `p + t D(p)` where `D` is the saved inverse offset, and `t` eases from 0 to 1. These are illustrative blends of 3D coordinates. Intermediate fields have no timing, biomechanics or injectivity validation.

**Motion regions** groups estimated endpoint magnitudes by color. The display leaves values below 1 mm untinted, uses cyan for 1–3 mm, amber for 3–6 mm and pink at 6 mm or more. White dashes trace the original thresholds. The colors follow the MRI as it moves. They describe total fitted movement, independent of slider position. They have no tissue or tumor labels. Select **MRI only** at 100% to restore the landmark circles.

`motion_regions.py` deposits each destination magnitude onto the pre-op grid at its inverse-mapped location using trilinear weights. It smooths weighted sums and weights separately (Gaussian σ=0.8 texel), divides them and rounds to 0.05 mm. These display bands can smooth small features and have values above the maximum measured landmark distance. Dashes are sampled on visible sections and surfaces, so occlusion and thin contours can interrupt them. The MRI fit remains unchanged.

![Chrome rendering of the MRI pair and actual post-resection ultrasound](resect-view.png)

- **US after resection** starts at the largest offset (pair 9 of 12, 9.65 mm) to make the motion visible. Select any bar to recenter on that pair. The bars are 3D distances, with a shared scale across stages. Pair 9 is a difficult example. Omitting it gives a 10.15 mm prediction error.
- **US before resection** uses its own 15 pairs. Each stage starts from the same preoperative image. Point numbers are row indices within a file. They do not establish a trajectory across stages.
- **Matched slices** reslices all three volumes on the same oblique plane through both endpoints. The plane rotates with the pair. Screen right runs from MRI to ultrasound. The yellow ring is the original MRI point, teal is the US point and the dashed ring retains the start where space permits. The signed Δ RAS values give US minus MRI in right, anterior and superior millimetres. The scale bar is 5 mm.
- Hide the motion regions and markers to check the underlying intensity change. Black regions beyond the ultrasound sweep have no acquired signal. Different modalities have different contrast.
- [3D cutaway](resect-cutaway.png) links two ray-marched views. Drag to orbit, scroll to zoom and change the cut depth to explore the T1-derived surface. Switch between FLAIR and T1 on the section. At zero cut the projected endpoints lie in the cutting plane. The 10 mm scale bar is in the image plane. Foreshortening changes the projected separation. The outer surface may hardly change for a local warp. Append `#tissues` for tissue autoplay, `#motion` for motion autoplay, `#slices` for matched slices or `#pre-resection` to the local URL to open those presets.

### What the data support

| US stage | Pairs | Mean initial distance | Range | Mean held-out error | Worst held-out error |
| --- | ---: | ---: | ---: | ---: | ---: |
| Before resection | 15 | 1.820 mm | 0.561–3.842 mm | 1.421 mm | 2.692 mm |
| After resection | 12 | 3.559 mm | 1.066–9.652 mm | 3.600 mm | 10.155 mm |

Leaving a point out means removing its entire pair, fitting again including recalculating the support radius, mapping its US position back into MRI space and measuring Euclidean distance to its actual MRI point. The unwarped baseline is the initial distance. The pre-resection mean improves. **Post-resection held-out error is slightly worse than the identity baseline.** Fitting the provided points closely does not demonstrate accuracy elsewhere. The sparse offsets can include motion, registration error and annotation variability. Pair 9, the largest offset in both files, is listed as a problematic annotation by [Luo et al. (2020), Table 1](https://arxiv.org/abs/2003.09483). Without it the warp has no advantage over a translation at either stage. See [SENSITIVITY.md](SENSITIVITY.md#baselines-and-pair-9). The field cannot simulate tissue removal, establish material correspondence throughout the brain, quantify calibrated uncertainty or support clinical decisions.

### Source and reproducibility

Yiming Xiao, Maryse Fortin, Geirmund Unsgård, Hassan Rivaz and Ingerid Reinertsen (2017), [RESECT, NIRD RDA](https://archive.sigma2.no/dataset/5D6BFC33-F58D-4F56-88E8-C40AF269D6F2), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Xiao et al., Medical Physics](https://doi.org/10.1002/mp.12268) describe the FLAIR annotations and rigid T1 alignment. The counts and rounded distances agree with [Table II, patient 1](https://users.encs.concordia.ca/~hrivaz/Xiao_Database_MedPhys.pdf#page=9). The [authors’ guide](https://www.healthx-lab.ca/databases.html) specifies the two world-coordinate triplets in each row.

The NIRD object server timed out here. The four unmasked scans and two tag files came from [MedOtter's RESECT mirror at revision e86fb37](https://huggingface.co/datasets/MedOtter/RESECT-SEG/tree/e86fb37dd93f7a9c64e48952f71410af59b04b9b). Its [dataset card](https://huggingface.co/datasets/MedOtter/RESECT-SEG/blob/e86fb37dd93f7a9c64e48952f71410af59b04b9b/README.md) distinguishes the original CC BY 4.0 data and the separate CC BY-NC-SA 4.0 masks of [Behboodi et al.](https://doi.org/10.1002/mp.17317). No external segmentation masks or challenge test data were used. All four compressed SHA-256 values matched the mirror's LFS records. The pre-resection tag file also matched [this public copy](https://github.com/mrdkucher/eecs556_MMIR/tree/HEAD/RESECT/preprocessed/valid/landmarks) by Git blob ID `f5625b8668e214711bd751512caac49a3a582797`. No byte comparison with the NIRD server was possible.

The two original tables are in [resect/](resect/). To recreate the packed asset from the four source images, place the [Case1-T1, Case1-FLAIR, Case1-US-before and Case1-US-after NIfTI files](https://huggingface.co/datasets/MedOtter/RESECT-SEG/tree/e86fb37dd93f7a9c64e48952f71410af59b04b9b/dataset/Case1) with original filenames outside Git. Run the first command to check a rebuild, or add `--build` to intentionally write `resect-case1.js`. The other tests run offline from the included files.

```sh
python3 -B prepare_landmarks.py /path/to/Case1
python3 -B motion_regions.py
python3 -B browser-test.py --motion
python3 -B test_landmarks.py --frames
```

[prepare_landmarks.py](prepare_landmarks.py) pins all six SHA-256 digests, checks finite data, nonempty landmark samples, millimetre units and sform round trips. All four qform codes are 0 and sform codes are 1. T1 and FLAIR share a 192 × 256 × 256 grid, 1 mm steps and the same affine. US before is 348 × 313 × 275 at 0.216352 mm and US after is 316 × 315 × 301 at 0.212390 mm. Each sform maps zero-based voxel centers to RAS+ millimetres. We neither infer a transformation from the older cropped demo nor apply an extra left-right flip. Original sforms and scaling are in `RESECT.meta`. Verification covers array orientation and coordinates, without independent patient laterality review.

- After NIfTI intensity scaling, we resample trilinearly to axis-aligned grids. MRI is 192³ at 1 mm centered on (0, −17, 9) mm. For each stage, ultrasound is 128³ at 0.5 mm centered on the bounding box of both sets of endpoints. Gaussian prefiltering precedes ultrasound reduction. T1, FLAIR and US display windows are [90,655], [35,157] and [5,120]. Clipping, scaling and rounding produce 8-bit textures. The T1 surface uses the soft support described below on (T1 + 150) × 255/1850, multiplied after clipping by a shorter-scale T1 response and smoothed at 0.58 mm. This intensity filter can hide or introduce apparent features.
- Let `m` be the MRI coordinates and `u` the US coordinates. We build an inverse sampling map from US to MRI in 16 steps. At step `j`, solve a vector-valued radial basis interpolation problem at `u + j(m−u)/16` with updates `(m−u)/16`. The [Wendland C² kernel](https://doi.org/10.1007/BF02123482) is `max(1−r,0)⁴(1+4r)` where distance is divided by the maximum pairwise separation among the MRI landmarks in that fit. This is a local interpolation choice. The measured endpoints set directions and magnitudes. The steps are numerical subdivisions with no timing interpretation.
- Bound each displacement derivative by `135/(64 × radius)` times the sum of coefficient norms. The full-fit bounds are below one, making the unquantized steps injective. A 144³ texture stores signed XYZ offsets around byte 128 with one scale per stage. The outer faces encode zero. The renderer interpolates this texture at every MRI sample. No global injectivity guarantee extends to the sampled texture. Central differences at the interior grid nodes gave positive determinants in these two cases.

### Observed Case 1 checks

All four commands exited 0 on this Mac. Add `--build` to the second to regenerate the bands. The third uses webpmux to save 80 frames from Chrome at 70 ms per frame. Use `--landmarks` instead for tests without animation export. The first compared the regenerated asset to the saved version byte for byte. Chrome sampled the actual inverse texture at each US point with residual components rounded to 0.01 mm. With markers off, the changed counts compare red values differing by at least 8 levels at pair 9. The independent CPU frame comparison checks off-marker samples in left, center and right panel order. It uses the decoded textures and a separately constructed plane. The count excludes out-of-grid ultrasound samples.

```text
PASS: 6 digests, 4 NIfTI headers, both tag tables and packed Case 1 fields
before maximum display magnitude 4.975 mm
after maximum display magnitude 11.178 mm
PASS: both motion atlases
PASS · before 15 pairs, max readback 0.022 mm, changed ≥8: 122815/262144 slice, 11906/409600 3D · after 12 pairs, max readback 0.067 mm, changed ≥8: 90522/262144 slice, 8089/409600 3D · select, zero, midpoint, endpoint, bands, T1, cut
before: n=15, mean=1.820, range=0.561..3.842 mm, LOO mean=1.421, max=2.692 mm, cache max at pairs=0.024, random=0.019 mm, step bound=0.332, sampled det=0.575..1.564
before frame counts 1840 1840 1840 max gray errors 0.68 0.62 0.58
after: n=12, mean=3.559, range=1.066..9.652 mm, LOO mean=3.600, max=10.155 mm, cache max at pairs=0.068, random=0.043 mm, step bound=0.890, sampled det=0.328..3.723
after frame counts 1840 1840 1799 max gray errors 0.69 0.72 0.61
PASS: RESECT Case 1 pairs, table, inverse mapping, leave-one-out, textures and sampled Jacobians
```

## Separate synthetic demonstration

Select **EASY-RESECT · Synthetic shift** in the header to reproduce the manually prescribed simulation. The original tests and images below apply to this mode and the phantom only.

**The left pane holds the original anatomy fixed. The right pane deforms the same scan.** Click **Play shift**, drag either side to rotate both, and scroll to zoom. In **3D volume**, set **Cutaway depth** to 34 to expose the interior. Switch to **Z slice** to check the same motion in the unmasked, windowed T1 data.

![3D comparison of Case 1 at zero shift on the left and a simulated peak of +12 on the right](mri-pair.png)

[Watch the 4.2-second loop](mri-motion.webp) · [Inspect the cutaway](mri-cut.png) · [Compare the grayscale slices](mri-slices.png) · [View the displacement map](mri-map.png)

This nonclinical graphics experiment uses a cropped MRI and an invented deformation. All distances in the scenario controls are in display grid units. The scan supplies no measured shift, patient orientation or calibrated probability. The intensity filter can remove anatomy, leave holes and expose flat crop edges. Its surface is a visual aid with no validated anatomical labels.

### Bundled EASY-RESECT image and verification

Yiming Xiao, Maryse Fortin, Geirmund Unsgård, Hassan Rivaz and Ingerid Reinertsen (2020), [EASY-RESECT](https://doi.org/10.11582/2020.00025), NIRD RDA, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The user obtained the [UCL-CANDI training fixed image](https://github.com/ucl-candi/dataset_resect/blob/master/paired_mr_us_brain/train/fixed_images/Case1.nii.gz) with help from sykdive. [DeepReg preprocessing](https://github.com/DeepRegNet/DeepReg/blob/main/demos/paired_mrus_brain/demo_data.py) assigns T1 to fixed images and ultrasound to moving images. This processed demo is distinct from the original NIRD volume, whose transfer timed out.

The local 51,252,071-byte file matched Git blob `61c28facff58d25036e39f87110f15b555a308a9`. Its compressed SHA-256 is `d7c59c143145a0d4bd97f07d103755e11ef1e10e9e794890331a5feb0f976c48`. This simulation reads its MRI from case1.js. To regenerate it if absent or compare it byte-for-byte if present, run

```sh
python3 -B prepare_demo.py ~/Downloads/Case1.nii.gz
```

Observed output was `PASS: Case 1 SHA-256, gzip, header, finite values, 4 index checks and 144³ RGB round trip`. Use `--rebuild` after the filename to replace the bundled asset intentionally.

Both qform and sform codes and the unit code are zero. The converter preserves X-fastest order and pads the 256 × 256 × 288 float array by 16 zeros on each X and Y edge. It averages 2 × 2 × 2 blocks to 144³ texels spanning the 96³ display grid. X increases rightward and Y upward in the Z slice. Patient laterality, physical spacing and scanner orientation cannot be recovered from this header.

The bundled PNG stores three linear byte channels. The converter checks four asymmetric source block averages and an exact PNG round trip.

- **R** stores windowed T1 intensities from 35 to 100, clipped, scaled to 0–255 and rounded. Z slices use this channel directly.
- **G** stores a Case 1 display field. At native resolution, smooth with a Gaussian of σ=1, retain values strictly between 52 and 89, apply a 9-wide minimum filter, select the largest 6-connected component and dilate with a 15-wide maximum filter. Fold the smoothed value `v` to `min(v,158−v)`, clip to [34,79] and smooth at σ=1. Restrict values above 59 to the first region, then repeat the minimum, component and maximum operations with widths 5 and 7. Subtract 45 from the folded smoothed signal, clip to [0,34], mask it with the second region and smooth at σ=1.5. Pool and window over [0,34].
- **B** stores a shading cue. For the pooled surface signal `g` before byte conversion, smooth `clamp((g−15)/6,0,1)` with σ=3.5 texels. This channel darkens recesses.

### Try the synthetic comparison

1. **Compare** defaults to Case 1 with **Anatomy only**, a fixed zero-shift left pane and a +12 right pane. Choose any peak from −12, −6, 0, +6 and +12. **Before** and **After** show a single pane. **Play shift** smoothly interpolates to the selected nonzero peak in 2.1 seconds and back in 2.1 seconds. **Stop** returns to the selected peak. Target masks are hidden during playback because the intermediate frames have no discrete scenario bit.
2. Adjust **Surface threshold** to see which features depend on intensity. **Cutaway depth** removes material from the +Z side. **Z slice** fixes the camera to X right and Y up. Reset restores the current source's defaults. Case 1 uses orbit 27°, elevation −3°, roll −17°, zoom 91%, threshold 56%, probe (Y,Z) = (54,59) and slice 59.
3. Choose **Displacement map** to color the visible sample by absolute X displacement, from blue at zero through teal to amber at 12. The map loses the sign. Adjust **Probe Y** or **Probe Z** under **Camera, probe and target measurements** to move the region of greatest displacement. The optional magenta shaft shows the probe axis.
4. Choose **Procedural phantom** for the original experiments. Its blue tissue stays fixed. Choose **Single target** to see the amber selection. **Union of 5 targets** adds the teal footprint reached by other cases. This invented overlay is projected through the retained depth, so a label can appear over nearer tissue. Set **+X** to look along the shifts and hide the probe. The additional footprint disappears. Compare **+Y** and **+Z**.
5. **Count target pixels** compares the active single mask and union at 640 × 640 before tint and probe drawing, even when hidden. It uses the right pane in Compare. Zoom, slice and clipping affect these counts. The report's coverage tables use separate 96 × 96 diagnostic grids and the phantom.

![Procedural phantom and five-target union](union.png)

### How the synthetic MRI moves

The fragment shader resamples the 3D texture in display coordinates for every ray, surface normal and slice. At position `(x,y,z)`, let `D = peak × exp(−((y−py−0.5)² + (z−pz−0.5)²)/648)`. With GLSL's smoothstep function, the source position is

```text
w = smoothstep(5.5, 46+D, x) × (1 − smoothstep(63+D, 90.5, x))
source = (x − D × w, y, z)
```

This anchors both X edges and moves the source interval [46,63] by the full row displacement. At zero the mapping is the identity. The discrete target separately rounds the row shift to the nearest integer with symmetric ties. The interpolated MRI and discrete masks can therefore differ by up to half a grid unit within the target. The model does not conserve tissue volume or estimate biomechanical forces. The finite union describes the five target placements only.

## Controlled validation of the renderer

These controls isolate two rendering errors that sparse landmarks cannot measure. The procedural grid tests whether projection preserves a discrete target. The separate EASY-RESECT crop tests trilinear resampling under the known taper above. Neither control determines the clinical case's warp.

### Geometry and sampling

- The phantom occupies [0,96)³ with a fixed rippled ellipsoid, internal voids and a separate target. For integer indices (x,y,z), set (a,b,c) = (x,y,z) − (47.5,47.5,47.5). A target cell satisfies ((a−7)/8)² + ((b−8)/10)² + ((c−2)/7)² ≤ 1.
- For each probe (py,pz) and peak s in {−12,−6,0,6,12}, use w = exp(−((y−py)²+(z−pz)²)/648) and shift d = sign(s) floor(|s|w+0.5). Each X row translates intact. Original X indices 47 through 62 stay in bounds. Inverse lookup at (x−d,y,z) sets one bit per scenario. The reference pushes each original cell forward instead.
- For intensity I, density ρ and midpoint segment length Δ ≤ 0.5, scalar opacity is α = 1−exp(−0.12ρI²Δ). Starting at transmittance T = 1, accumulate Tα times sample color and update T to T(1−α). A separate traversal combines scenario bits by OR over positive-length intersections. The selected bit takes color priority. This discards order and multiplicity.
- Along a unit direction v, successive boundary crossings on axis k are separated by 1/|vₖ|. Simultaneous crossings contribute no zero-length cells. The [32,80)³ bound permits 48 crossings per axis plus entry, hence 145 iterations. Near-parallel components use a small denominator. Recheck this bound if geometry changes.

### Reading the validation tables

For exhaustive union R, zero-shift mask S, rendered union U and projected context T, omissions count pixels in R missing from each mask. Potential occlusion counts the mask's intersection with T. At (56,50) along Z, the extra 450 pixels include 440 over context and 10 outside it. Along X the shifted rows collapse to the same 224-pixel footprint. The union represents only these five inputs.

The oblique reference casts rays one grid unit apart on a centered 96² plane. It intersects occupied unit boxes using the overlap of three axis intervals. A grazing ray can cross a corner between sample positions, even with quarter-cell steps. The reference uses the already checked packed volume to separate projection errors from errors in the field.

| Orbit, elevation (degrees) | Box hits | Misses at 1 | At 0.5 | At 0.25 | GPU traversal count |
|---|---:|---:|---:|---:|---:|
| 18, 12 | 712 | 24 | 6 | 1 | 712 |
| 43, 27 | 590 | 16 | 5 | 3 | 590 |
| 74, −33 | 438 | 10 | 5 | 4 | 438 |

## Reproduce offline

From this directory, using Node.js 25.9.0 as tested (requires modern Set methods), run

```sh
for file in app.js model.js gpu-test.js render.js case1.js test.js oblique.js; do node --check "$file" || break; done
node test.js
```

All seven legacy syntax checks exited 0 with no output. The test exited 0 with this output.

```
probe axis reference missedSingle missedUnion tissue overlapSingle overlapUnion
56,50 Z 698 450 0 4492 239 679
56,50 Y 506 330 0 5022 176 506
56,50 X 224 0 0 4313 224 224
40,64 Z 504 256 0 4492 239 486
40,64 Y 362 186 0 5022 176 362
40,64 X 224 0 0 4313 224 224
16,80 Z 260 12 0 4492 239 251
16,80 Y 184 8 0 5022 176 184
16,80 X 224 0 0 4313 224 224
PASS: 3 probes, 5 cases each, 9 projections
PASS: synthetic payload round trip and 5 invalid assets
```

The test regenerates each volume twice, checks all 96³ packed voxels against independent forward enumeration of all five cases, checks target size preservation and projects along X, Y and Z on a 96 × 96 grid. The reference implements the target equation separately with integer arithmetic. It shares the displacement specification and uses the app's tissue for the overlap denominator. It does not validate the anatomy generator independently.

Probe pairs are Y,Z. Reference counts unique pixels in the exhaustive union. Misses count reference pixels absent from the zero-shift or union mask. Tissue counts rays crossing any positive tissue density. Overlap counts tissue pixels under each overlay before probe drawing, a proxy for partial occlusion at positive density. The 72% tint leaves some context visible. These counts do not measure readability, depth ordering or framebuffer coverage.

## Rendering and additional checks

MRI rays step by 0.4 display units and refine the first detected threshold crossing by five bisections. Central differences on the warped field turn the normals with the anatomy. Diffuse, specular and rim lighting, local occupancy and seven samples toward the light give depth cues. The cut plane shows the windowed T1 within the filtered support. Separately imported MRI uses the raw intensity channel as its surface field. During manipulation or playback each pane renders at 384², returning to 640² at rest.

The phantom uses trilinear interpolation and distance-corrected exponential attenuation. Label traversal walks cell boundaries following [Amanatides and Woo, Eurographics 1987](https://diglib.eg.org/collections/ce7b470e-6b6a-472c-9702-afbe7ce326b1). The conservative [32,80) cube must be reviewed if the target or shifts change.

Run the following from brain-shift. These commands exited 0 here. Python 3.14.3, NumPy 2.4.2, SciPy 1.17.0, Pillow 12.1.1 and macOS Chrome 159.0.8154.112 were already installed.

```sh
node oblique.js
python3 -B test_prepare.py
python3 browser-test.py --loop
```

Observed output in order

```
yaw pitch reference missed1 missed0.5 missed0.25
18 12 712 24 6 1
43 27 590 16 5 3
74 -33 438 10 5 4
PASS: synthetic NIfTI reflection, permutation, scaling and 3 invalid headers
PASS · 7 changes, reset, 3 axis masks, 3 oblique counts, MRI 10 slices max errors 1,1,1,1,1,1,1,1,1,1 · changed red ≥8 of 409600: volume 144333, slice 105305 · zero, map, playback, restore
```

The oblique test uses probe (56,50), positive-length intersections with occupied unit boxes and midpoint integration as a comparison. The last three columns count omitted union rays at each maximum step length in grid units. The GPU traversal matched **counts** 712, 590 and 438, which cannot exclude compensating pixel errors. Principal views check every selected and union pixel against CPU output for the default probe. Neither test verifies perceived readability.

The browser script runs installed Google Chrome headlessly with a temporary profile and regenerates 16 PNGs. The optional `--loop` uses the installed `webpmux` to assemble 84 frames at 50 ms per frame in `mri-motion.webp`. Omit that flag for the same tests without the animation export. To inspect the checks in the browser, append `#test` to the local index.html URL.

The MRI test compares a separate CPU trilinear sampler with GPU red values on a 96² diagnostic grid. It checks all five peaks for each (probe Y, probe Z, slice Z) triple (54,59,59) and (40,64,50). All 92,160 values agreed within one 8-bit level, with an allowed tolerance of two. Both implementations use the same decoded texture. At normal 640² resolution, switching from zero to +12 with overlays hidden changed red intensity by at least eight levels for 144,333 volume pixels and 105,305 slice pixels. These counts show an image change, without measuring anatomical accuracy. Zero restored the baseline byte-for-byte. The harness also checked playback at 0, 2.1 and 4.2 seconds, map activation and restoring the phantom.

The seven phantom changes cover single target, scenario, probe, orbit, density, slice and hidden overlays. Reset checks byte equality. Baseline and union use 18°/12°, zero roll, 100% zoom and density, 72% tint, zero shift and (56,50). The slice uses Z=50. Axis images hide the shaft. Far uses +Z with (16,80). The live Chrome check covered comparison, playback and switching between 3D and Z slice. Separate JSON file input, phantom timing, cross-browser behavior, arbitrary oblique pixel agreement and accuracy of the filtered surface remain untested.

## Separate optional import for an original MRI with valid orientation

Intended source [RESECT, NIRD RDA](https://doi.org/10.11582/2017.00004), Yiming Xiao, Maryse Fortin, Geirmund Unsgård, Hassan Rivaz and Ingerid Reinertsen (2017), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The attempted [Case 1 T1 path](https://data.archive.sigma2.no/dataset/5686d8fa-2003-4837-8e66-8e887fabe21e/download/RESECT/NIFTI/Case1/MRI/Case1-T1.nii.gz) redirected but file identity and contents could not be verified. Confirm the archive manifest and sequence before use. Do not distribute an unverified asset.

For a verified local preoperative file outside the repository, the intended command is

```sh
python3 -B prepare.py /path/outside/repo/Case1-T1.nii.gz Case1-T1 Case1-T1.json
```

In the phantom or synthetic mode, select the resulting file under Import MRI JSON. The context menu allows switching back to the phantom. This path requires little-endian single-file 3D NIfTI-1 with millimetre units and a valid sform. The converter trusts sform, applies intensity scaling, centers a world-aligned bounding cube on the source, prefilters before reduction, resamples linearly onto an isotropic 96³ grid, clips at zero and the positive 99.5th percentile, rounds to 8 bits and encodes X-fastest bytes. Increasing XYZ point right, anterior and superior (RAS+). The +Z view puts patient right on screen right. Rendering coordinates are local to the cube. No registration to the synthetic object is performed.

Keep the source outside Git. Record the case ID, input SHA-256, shape, affine, spacing, window, attribution, license and modifications with any derived file. Verify qform/sform consistency and inspect laterality and corresponding slices independently. Test fixtures are invented arrays only. A local file's identifier is supplied by the operator and cannot establish provenance. Sparse landmarks cannot supply dense calibrated uncertainty.

## Report, sources and AI assistance

[report.tex](report.tex) uses the ACM class `acmart` in the journal layout (`acmtog`), which TeX Live and MiKTeX provide. Run `tectonic report.tex` or compile twice with `pdflatex report.tex`.

The report lists the data sources, the borrowed ideas and each member's part. WebGL2 provides the graphics primitives. NumPy, SciPy and Pillow support data preparation, and Matplotlib draws the report figures. OpenAI Codex and Anthropic's Claude wrote much of the code, checks and text under the members' direction, as described in the report's implementation section.

`python -B make_zip.py "GROUP NAME" --report report.pdf --video video.mp4` builds the ZIP from a clean Git checkout. The extracted submission runs directly without Git.
