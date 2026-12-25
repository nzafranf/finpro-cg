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
