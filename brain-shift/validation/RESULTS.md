# When does the undeformed map fail?

**The original Case 1 result did not generalize.** At 4 mm, using the undeformed map at normal displacement changed at least one color, hit or depth value in 32 of 120 views. All failures came from the two additional cases. The three deformation-aware methods matched full marching across all 720 tested case, view and brick-size combinations per method. This includes 4× stress tests and repeats each view at three sizes.

| RESECT case | Static failures at 1× / 40 | Static failures at 4× / 40 | Changed color pixels at 1× | Changed first hits at 1× |
|---|---:|---:|---:|---:|
| 1 | 0 | 3 | 0 | 0 |
| 2 | 10 | 24 | 271 | 288 |
| 3 | 22 | 24 | 1,970 | 2,018 |

The denominator includes eight zero-slider controls per case. Restricting the normal 4 mm comparison to nonzero slider positions yields 32 failures in 96 views. Pixel counts are summed across views. The illustration selects the largest native 4 mm color discrepancy in this test, so it represents a failure case rather than a typical image.

![Matched views and pixel differences](results/comparison.png)

## Cost of changing brick size

Draw times below are synchronized medians across 96 nonzero normal-strength draws per method and size. Initial build times are medians across six stage maps. The final columns separate logical texture payload from whole-process CPU memory.

| Brick | Full ms | Global ms | Swept ms | Swept build ms | Static failures 1× / 120 | Three maps KiB | Node peak RSS MiB |
|---|---:|---:|---:|---:|---:|---:|---:|
| 2 mm | 7.70 | 4.55 | 4.10 | 1524.7 | 38 | 2592 | 234.2 |
| 4 mm | 8.80 | 5.40 | 4.90 | 775.5 | 32 | 324 | 180.9 |
| 8 mm | 7.75 | 5.10 | 5.00 | 476.1 | 13 | 40.5 | 200.6 |

Median peak RSS with inputs alone was 95.7 MiB. The memory test used Case 1 in separate Node processes. Driver overhead and GPU residency were not measured.

At 4 mm the local method marked 135,413 bricks potentially occupied across six normal-strength maps, compared with 174,953 for signed global bounds (22.6% fewer) and 233,929 for a symmetric whole-block neighborhood proxy. The current-position method marked 135,306 at full strength. Local setup cost 775.5 ms per stage at the median, compared with 79.8 ms globally. The current-position alternative required a median 50.6 ms per positive slider update before upload. The timing experiment is exploratory and does not establish a universally optimal brick size.

## Interpretation

The data support accounting for deformation and show that local bounds reduce conservative overcoverage. Full marching, signed global bounds and per-position rebuilding remain credible alternatives. No claim of first use or general superiority follows from these comparisons. This is a T1-only follow-up with new input scaling for Cases 2 and 3. Keep the original film and paper timing protocols separate.

See [protocol, sources, related work and limitations](REPRODUCE.md) and [per-condition results](results/results.csv).

## Repeatability at 4 mm

Two more runs repeated the same inputs and camera settings. All three runs
gave the same mismatch counts for color, depth and hit status. At normal
scale, static occupancy failed in 32 of 120 settings per run. Global,
swept and current-state bounds matched full marching. Repeated views do
not add independent cases.

Median draw times in milliseconds (global / swept) were 5.40 / 4.90,
4.65 / 4.70 and 4.65 / 4.60. System load was not controlled. The smaller
occupied set did not guarantee faster drawing. See the [per-stage estimates](results/repeat-summary.txt)
for the amortization model. These estimates assume a fixed map and
stationary mean draw times. They are not measured session durations.

## All patients

**A static map fails in most patients, and part of that is not brain shift.** At 4 mm and normal scale, the undeformed map changed the image in 163 of 608 views, from 17 of 21 patients. The offsets of some patients are almost one shared vector, which may be residual misalignment between the scans. After a rigid fit removed that part, the undeformed map still failed in 43 of 608 views, from 9 patients. Swept and global bounds matched full marching in every view of both tests.

| Fields | Mean offset | Static failures | Patients | Global failures | Swept failures | Swept bricks vs global |
|---|---:|---:|---:|---:|---:|---:|
| Landmark warp | 5.85 mm | 163 / 608 | 17 / 21 | 0 | 0 | 21.4% fewer |
| After a rigid fit | 1.29 mm | 43 / 608 | 9 / 21 | 0 | 0 | 15.8% fewer |

Cases 14 and 15 are excluded. The surface filter was tuned on Case 1 and kept only 2.2% and 3.3% of the cube there, against 9.4% to 16.7% elsewhere, so most of the brain was missing.

**A rigid fit predicts withheld landmarks better than the warp.** Mean leave-one-out error in mm, averaged within each patient first:

| Stage | Patients | Pairs | Identity | Translation | Rigid | Affine | Warp | Rigid, then warp |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Before resection | 22 | 338 | 5.374 | 1.749 | 1.300 | 1.315 | 1.845 | 1.449 |
| After resection | 20 | 281 | 5.916 | 2.010 | 1.728 | 1.735 | 2.231 | 1.863 |

The rigid map was better than the warp in 20 of 22 patients before resection and 17 of 20 after (Wilcoxon signed-rank p < 0.001 for both). Without the pairs listed by Luo et al. it was better in 20 of 22 and 16 of 20, and the order of the mean errors did not change. The Case 1 row matches Table 1 of the report.

**No landmark model we tried beats the rigid map.** The smoothing weight was chosen inside each fold, so the held-out pair never influenced it:

| Stage | Rigid | Rigid, then smoothed warp | p vs rigid | Thin-plate spline | p vs rigid |
|---|---:|---:|---:|---:|---:|
| Before resection | 1.300 | 1.289 | 0.93 | 1.358 | 0.11 |
| After resection | 1.728 | 1.719 | 0.78 | 1.737 | 0.70 |

**Refit spread does not flag errors in other patients either.** The median rank correlation between nested spread and held-out error was 0.01 before and 0.09 after resection (Wilcoxon p = 0.90 and 0.31).

**Swept bounds draw faster than global bounds on an Intel Iris Xe.** Paired timings at full warp, two 320 x 320 panes, eight blocks per view, laptop on mains power:

| Ratio of draw times | Geometric mean | 95% bootstrap interval over patients | Patients below 1 |
|---|---:|---:|---:|
| Swept / global | 0.872 | 0.857 to 0.887 | 21 / 21 |
| Full march repeated / full march (noise check) | 1.001 | 0.998 to 1.005 | 10 / 21 |

Full marching took 2.95 times as long as swept bounds (2.84 to 3.06). Swept bounds took 1.015 times as long as the undeformed map (1.006 to 1.024), which is not safe. Failed views of the undeformed map changed a median of 12 of 204,800 pixels with the landmark warp and 6 after a rigid fit. Median draw times were 7.52 ms for full marching, 2.97 ms for global bounds and 2.53 ms for swept bounds. Median build times were 108 and 639 ms, so the swept map pays off after about 600 to 3,000 draws, depending on the field. This is one integrated GPU at one pane size. The three unpaired Apple M1 runs above did not show a consistent gain.

At 640 x 640 pixels per pane the gain is larger: swept / global is 0.846 (0.830 to 0.861), again below 1 in 21 of 21 patients, and full marching takes 3.61 times as long as swept bounds (3.46 to 3.76). The repeated full march gives 1.000 (0.998 to 1.002). The swept map then pays off after about 300 to 1,250 draws.

**Much of the estimated motion hardly changes the picture in other patients too.** Share of pixels displaced by at least 1 mm that change by fewer than eight of 255 levels, T1, zero cut, median over patients (range):

| Fields | Before resection | After resection |
|---|---:|---:|
| Landmark warp | 45% (25 to 64%) | 48% (27 to 60%) |
| After a rigid fit | 61% (47 to 75%) | 57% (40 to 76%) |

The share depends on contrast. For the same Case 1 views (pairs 1 and 7) it is 61% and 52% on T1 against 39% and 32% on FLAIR.

Data: [prediction](results/landmarks-all-cases.csv), [smoothing](results/smoothing-all-cases.csv), [skipping](results/skipping-all-cases.csv), [timing](results/timing-paired.csv), [timing at 640](results/timing-paired-640.csv), [hidden motion](results/hidden-all-cases.csv). Commands: [REPRODUCE.md](REPRODUCE.md#all-patients).
