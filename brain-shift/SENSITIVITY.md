# Task A · How much does one landmark change the warp?

Open [index.html#sensitivity](index.html#sensitivity) from the local folder in Chrome. No server or additional MRI files are required. The preset selects Case 1, post-resection US pair 9, cut 0, warp 100%. Switch between 3D cutaway and matched slices. Select another bar for a different pair. Stage changes select the largest offset independently in each table.

| All refits | Omit pair 9 |
|---|---|
| ![RMS spatial spread](sensitivity-spread.png) | ![Effect of dropping pair 9](sensitivity-effect.png) |

The left MRI stays fixed. On the right, both views color the same full-fit MRI. The ultrasound in matched slices remains observed and unchanged. With playback paused, change the cut to reveal different parts of the 3D sensitivity volume. The numeric readout refers to the selected US point even if it is off the current cut. Playback scales all inverse offsets by the same fraction. The colors fade to zero at rest. The time course is illustrative.

## Sampling and display

For a destination p the shader reads the MRI at p + t D(p), with t in [0,1]. The compact Wendland kernel and the 16 incremental solves are described in the [main README](README.md). Dropping pair i changes the control points, kernel support radius and coefficients. We recompute them from scratch to obtain Dᵢ. Each fit maps US to MRI in RAS millimetres.

- **All refits** uses S(p) = sqrt(meanᵢ ||Dᵢ(p) − meanⱼ Dⱼ(p)||²). The population RMS of vector deviations captures direction as well as length. Each fit drops one whole pair.
- **Omit pair i** uses Eᵢ(p) = ||Dᵢ(p) − D(p)||. This isolates one pair's influence relative to the original fit. At the selected US point the full continuous fit interpolates the MRI annotation. Eᵢ there therefore equals the held-out error by construction.
- The two norms scale by t. The shader reads one scalar texture on unit 6 at the unwarped destination p. The original MRI lookup still uses the full t D(p). Motion regions in the separate overlay show endpoint motion magnitude in source coordinates, a different quantity.
- Each stage uses the physical extent and center of its field texture. A 108³ grid stores one byte per voxel at 0.05 mm steps with trilinear interpolation. The builder rejects overflow and nonzero border codes. The 29 R8 textures occupy 36,531,648 bytes before driver overhead. They are loaded at startup. The legend uses sqrt(min(t × value / 4, 1)). Violet to yellow ink fades in below 0.19 mm and saturates at 4 mm. Numbers come from continuous landmark fits rounded for display, so a saturated color can still report more than 4 mm. Grid interpolation can blur peaks.

## What the results support

Each row is a separate stage. All baselines predict MRI from US on the same outer test splits. Identity leaves the point in place. Translation adds the mean MRI-minus-US vector of retained pairs. The spatial model uses the existing 16-step fit. These are local comparisons, with no borrowed performance numbers.

| Stage | Pairs | Identity mean mm | Translation mean mm | Spatial mean mm | Worst spatial mm | Nested Spearman ρ |
|---|---:|---:|---:|---:|---:|---:|
| Before | 15 | 1.820 | 1.571 | 1.421 | 2.692 | −0.425 |
| After | 12 | 3.559 | 2.865 | 3.600 | 10.155 | −0.196 |

The displayed S includes the queried pair in all but one refit. To examine whether spread at a new point tracks error, first remove the test pair entirely. Refit after removing one more retained pair each time. Compute RMS spread of these inner predictions at the outer US location, then correlate it with the outer held-out errors by rank within stage. The [result file](sensitivity-results.json) lists both spread (display) and nested (evaluation).

Post-resection pair 9 has 2.807 mm displayed spread and 10.155 mm omission effect. The nested spread is only 0.198 mm. The remaining landmarks can agree on a poor prediction. Sparse samples, overlapping training sets, one case, and zero variation beyond all kernel supports rule out interpreting a quiet region as evidence of safety or calibrated confidence. No ground truth for dense displacement or tissue removal is available here.

## Baselines and pair 9

`python -B validate_landmarks.py` adds rigid and affine least-squares fits on the same splits and repeats everything without pair 9. [Luo et al. (2020), Table 1](https://arxiv.org/abs/2003.09483) list pair 9 of patient 1 as problematic for both MRI–beforeUS and MRI–afterUS. We assume their numbering follows the order in the tag files. Pair 9 is the largest offset in both files, which fits. Mean held-out error in mm:

| Stage | Pairs | Identity | Translation | Rigid | Affine | Warp |
|---|---:|---:|---:|---:|---:|---:|
| Before | 15 | 1.820 | 1.571 | **1.403** | 1.449 | 1.421 |
| Before, without pair 9 | 14 | 1.675 | 1.480 | **1.276** | 1.306 | 1.506 |
| After | 12 | 3.559 | **2.865** | 3.364 | 3.762 | 3.600 |
| After, without pair 9 | 11 | 3.005 | **2.312** | 2.596 | 2.749 | 2.359 |

No baseline differs from the warp at the 5% level in a paired sign-flip test. The rank correlations above are not significant either (p = 0.11 and 0.55). At a landmark the displayed spread always equals the held-out error times √(q−1)/q, so 2.807 mm for pair 9 is 10.155 mm rescaled, not separate evidence.

## Reproduce

Run from brain-shift with Python 3, NumPy, SciPy and Pillow. Use Node with installed Chrome for the last command. The default path is macOS. Else set CHROME to the browser executable. Use the shipped tag bytes without CRLF conversion.

```sh
python3 -B test_sensitivity.py
python3 -B sensitivity.py
node benchmark.mjs --sensitivity
```

The first command directly evaluates all refits on 512 deterministic grid points per stage and checks every map, table row, nested rank and baseline. It reuses the existing fit and pullback functions. The second rebuilds the atlases in memory and checks byte equality (PNG compression and floating-point serialization can vary between environments). Append --build only to intentionally replace the JS and JSON. The last runs the Chrome correctness harness and refreshes the two screenshots. It leaves benchmark.json intact.

Observed on Apple M1, Chrome 159.0.8154.112:

- 16 before and 13 after maps passed. Largest CPU interpolation error for individual effects at the omitted points was 0.0453 mm before and 0.1402 mm after.
- The WebGL probe compared 54 texture lookups, two statistics at each US location. Maximum error was 0.1374 mm rounded up, below the 0.25 mm display test tolerance. This is an implementation check. It does not bound errors at arbitrary positions. A preliminary 72³ version missed the tolerance at 0.335 mm and was replaced.
- Both stages passed image checks for slices and 3D at pair 9, including zero, midpoint, endpoint, mode differences, unchanged reference and US, and restoring MRI only. No sensitivity-mode frame rate or clinical validation was measured.

## Provenance

OpenAI Codex implemented this draft for Aldo. Student review and individual contributions remain to be documented by the team. Data and images adapted from Xiao, Fortin, Unsgård, Rivaz and Reinertsen, [RESECT Case 1](https://doi.org/10.11582/2017.00004), 2017, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), via the mirror described in the main README. The interpolation basis follows [Wendland (1995)](https://doi.org/10.1007/BF02123482). Derived outputs are computed by this project.
