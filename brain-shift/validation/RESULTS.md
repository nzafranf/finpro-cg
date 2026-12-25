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
