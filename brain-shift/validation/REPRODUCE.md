# Reproduce the three-case validation

Run from the brain-shift directory with Python 3, Node.js and Chrome installed. The MRI files for Cases 2 and 3 stay outside the package. The WebGL viewer runs offline. On Windows, use Git Bash and a Python environment with a python3 executable for the full script. The memory test uses macOS.

```sh
python3 -m pip install -r requirements.txt
deps=$(mktemp -d)
npm install --prefix "$deps" --no-save playwright@1.62.1
export NODE_PATH="$deps/node_modules"
bash reproduce-validation.sh "$(mktemp -d)"
```

The script fetches six files from [MedOtter's mirror](https://huggingface.co/datasets/MedOtter/RESECT-SEG/tree/e86fb37dd93f7a9c64e48952f71410af59b04b9b), verifies SHA-256 against validation-inputs.json and uses the original Case 1 texture in the repository. The manifest was checked against the mirror's LFS and Git object IDs. The T1 images and MRI-to-US landmarks come from [Xiao et al., RESECT, 2017](https://doi.org/10.11582/2017.00004), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Adaptations include resampling, intensity scaling, fitting, quantization and rendering. No segmentation masks are used.

## What was tested

- Cases 1, 2 and 3, each with its own estimated pre- and post-resection inverse field. Cases 2 and 3 use 15/14 and 15/15 pairs respectively. Their input intensities differ. The original Case 1 visibility filter failed on unscaled Case 2. For both additional cases, we rescaled each resampled T1 so the 99th percentile equals 650 before applying that filter. Case 1 retains its published preprocessing. This evaluates skipping on the resulting signals. It cannot establish segmentation or registration accuracy.
- MRI-only T1 rendering with the first pair, four fixed orbit/cut combinations and two 320 × 320 panes. Slider values are 0, 0.25, 0.5, 0.75 and 1. Both normal and artificial fourfold displacement were used. Each combination runs with 2, 4 and 8 mm bricks. No sensitivity, tissue or US overlays contribute to the test. The alternate inputs are injected only into temporary benchmark pages.
- Each method has 720 evaluations across the nine runs. There are 240 case/view settings before repeating them across brick sizes. These observations are correlated. A failed view has any RGBA, first-hit kind or march index, or quantized depth discrepancy against full marching. The reported color counts are pixel observations, not unique anatomy. Automated checks include map ordering at full strength and coverage of every planned combination.
- Apple M1, ANGLE Metal, Chrome 159, Node 25.9.0. One pass per case and size. The order is in reproduce-validation.sh. The full march comes first and other methods rotate. Timings include a blocking pixel read. The color and diagnostic comparisons are outside the draw timer. Compare methods within a condition. These exploratory timings are sensitive to caching, method order, thermal state and other activity.
- The raw JSON files hold every draw, difference count and first difference location. Run `python3 summarize_validation.py validation/results` from brain-shift to regenerate CSV summaries from the saved JSON and neighborhood.csv.
- Logical R8UI storage is one byte per brick. The viewer keeps three maps. memory_validation.py also measures process peak RSS in three fresh Node runs for each size on macOS. Each includes Node, decoded RGBA data, the prefix array (27.42 MiB), temporary arrays and garbage collection. The input-only process loads the arrays without building maps. RSS excludes Chrome, driver allocations and GPU memory.

## What the comparison says about novelty

[Brunet et al.](https://graphics.cs.wisc.edu/Papers/2006/BNG06/volwarpelec.pdf) provide context for inverse deformation during volume visualization. [Deakin and Knackstedt](https://doi.org/10.1145/3355088.3365164) established Chebyshev distance maps for skipping. Neither ingredient by itself is a contribution of this work.

[Vetter et al., US8497861B2, steps 202–204 and Fig. 3](https://patents.google.com/patent/US8497861B2/en) already account for motion by combining extrema over blocks reachable under a deformation limit. That prior work rules out claiming the broad idea of expanding occupancy to account for deformation. Their texture bricks, rendering blocks and visibility hierarchy have distinct roles. We isolate the reachability question with an aligned-grid proxy. For a symmetric component limit M taken from the largest absolute decoded field component, expand the rest occupancy by ceil(M / brick width) blocks in each direction. This proxy counts potentially occupied blocks. It does not reproduce the patent's texture layout, traversal, or timing.

The global baseline retains the actual signed range of each component across the whole field. The swept method localizes those ranges to the field texels accessible from each output brick, includes zero and reuses one map throughout linear interpolation. For trilinear lookup, each component is a convex combination of those texels. Multiplication by a slider value in [0,1] keeps the result between the lesser of zero and the local minimum and the greater of zero and the local maximum. Adding these intervals to the brick and covering the MRI interpolation footprint bounds all lookups in exact arithmetic. This argument assumes a fixed field. It does not give a floating-point error bound for every GPU.

A smaller occupied set tests tightness. Only measured traversal timings test cost. Three cases from one dataset and one interpolation family cannot establish generality or priority. Review other block-culling methods, including [Park and Kye](https://doi.org/10.1016/j.irbm.2026.100963), at full-text level before making priority claims. A direct implementation of the closest competing method and repeated sessions on different GPUs remain open.

## Additional 4 mm runs

The original runs used case order 2, 3, 1 at 4 mm. We repeated that size in orders 3, 1, 2 and 1, 2, 3. Each invocation launches a fresh Chrome process. Run `python3 repeated_runs.py` for a matched comparison across all three runs. It checks per-view counts and gives the estimated number of nonzero draws required to repay the extra map setup. Setup is one stage build plus the median first upload. Divide the difference by the difference in mean draw time over 16 nonzero settings per stage. Where the swept map does not save draw time, there is no projected crossover. These projections assume repeated use of a fixed field and stable cost. They are not measured session lengths.

## All patients

These scripts extend two tests to every RESECT patient with MRI-to-US landmarks. They need the landmark files and T1 scans from the same mirror revision (about 320 MB). Every file is checked against `inputs-all.json`.

```sh
B=https://huggingface.co/datasets/MedOtter/RESECT-SEG/resolve/e86fb37dd93f7a9c64e48952f71410af59b04b9b
# For each case N, save into DIR:
#   $B/landmarks/CaseN/CaseN-MRI-beforeUS.tag and -afterUS.tag (Case 11 has only after; Cases 5, 13 and 26 only before)
#   $B/dataset/CaseN/CaseN-T1.nii.gz
python -B validate_all_cases.py DIR                # prediction, needs only the landmark files
python -B validate_smoothing.py DIR                # rigid-first smoothed warp, thin-plate spline, sensitivity
python -B prepare_all_cases.py DIR 1 2 3           # inputs, about 2 minutes and 2 GB of memory per case
node check-all-cases.mjs DIR 2 warp                # skipping against full marching
node check-all-cases.mjs DIR 2 residual            # the same after removing a rigid fit
node check-all-cases.mjs DIR 2 warp time           # paired draw times
VIEW=before,1,1 node check-all-cases.mjs DIR 5 warp capture   # the images of Figure 6
SIZE=640 REPEATS=5 node check-all-cases.mjs DIR 2 warp time   # the same in larger panes
node check-all-cases.mjs DIR 2 warp hidden         # moved pixels with little brightness change
python -B summarize_all_cases.py DIR
```

- **Prediction.** Leave-one-out within each patient and stage, then averaged within the patient. The Wilcoxon signed-rank test compares per-patient means. `rigid_warp` fits a rigid map first and warps only what it leaves. A step of the warp can lose its one-to-one guarantee when a pair is held out. This happens in 23 of 619 folds (Case 16 before and Case 17 after). Interpolation still holds there, so these folds are kept.
- **Smoothing and splines.** `validate_smoothing.py` adds a rigid-first Wendland field with a ridge weight, chosen by leave-one-out on the remaining pairs of each fold, and a 3D thin-plate spline with an affine term. It also repeats the nested sensitivity test for every patient.
- **Residual fields.** A least-squares rigid map first moves the ultrasound landmarks onto the MRI landmarks. The warp is fitted to the rest. This removes any shared shift or rotation, whether it comes from brain shift or from misaligned scans.
- **Views.** First pair of each stage, four orbit and cut combinations, slider at 0.25, 0.5, 0.75 and 1, two 320 x 320 panes, 4 mm bricks, normal scale. A view fails if any pixel differs in color, first-hit type, sample index or encoded depth.
- **Differences from the three-case test.** The 192 mm cube is centered on each head. The three-case inputs kept the Case 1 cube, which cuts off part of the landmark region in Case 2. T1 is scaled to a 99th percentile of 650 in every patient, Case 1 included. Counts for Cases 1 to 3 therefore differ between the two tests.
- **Timing.** Each block draws every method once in random order, with full marching drawn twice as a noise check. Ratios are taken within a block, then summarized by the median over blocks. The interval resamples patients.
- **Figure 6.** Copy `DIR/out/capture-5-before,1,1-full.png`, `-static.png` and `-swept.png` to `figures/raw/case5-full.png`, `case5-static.png` and `case5-swept.png`, then run `make_figures.py`. This is one of the largest failures, not a typical one. It disappears once the rigid part of the motion is removed.
