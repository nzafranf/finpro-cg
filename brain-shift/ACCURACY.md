# Task C · Shading and rendering accuracy

Owner: Sean. The 3D cutaway has two new menus, **Surface shading** and **Ray step**. Their standard values draw the same image as before.

## How the surface gets its light

The MRI is a grid of numbers with no triangles, so no stored normals exist. The shader walks along each ray until the surface signal reaches 0.49, halves the last interval five times to place the hit, then estimates the normal from how the signal changes around it. This gradient shading follows [Levoy (1988)](https://doi.org/10.1109/38.511). Every nearby sample goes through the warp, so the normal belongs to the deformed surface.

![The same surface with each lighting term added](accuracy-shading.png)

The shadow term takes six samples toward the light, between 1.6 and 10.6 mm from the surface, and keeps the darkest.

`landmark-shader.js` offers four normal estimates (`gradientMode`): central differences with 6 samples (standard), forward differences with 4, tetrahedral with 4 and 3D Sobel with 26. The check script selects them. They are not in the menu.

## Ray step

![Surface detail lost with larger steps](accuracy-steps.png)

White marks pixels that differ from the reference by 8 levels or more in any RGB channel. With large steps a ray jumps over thin folds and vessels. Halving the last interval cannot bring them back, because no sample landed inside them.

**Reference.** The same shader with 0.05 mm steps and eight halvings, without skipping. Halving its step again moved the depth by more than 1 mm in 0.027% of surface pixels, so it is settled enough for these comparisons.

| Step (mm) | Pixels visibly different | Depth off by more than 1 mm | Surface lost | RGB RMSE | Samples per pixel | With skipping |
|---:|---:|---:|---:|---:|---:|---:|
| 6 | 16.97% | 12.48% | 2.68% | 30.2 | 14.7 | 1.2 |
| 3 | 6.14% | 4.99% | 0.93% | 17.9 | 28.4 | 1.8 |
| 1.5 | 2.15% | 1.82% | 0.32% | 10.5 | 55.7 | 3.2 |
| **0.75** | 0.95% | 0.80% | 0.15% | 7.1 | 110.5 | 6.0 |
| 0.375 | 0.43% | 0.36% | 0.07% | 4.8 | 220.1 | 11.6 |
| 0.1875 | 0.19% | 0.16% | 0.03% | 3.1 | 439.3 | 22.9 |

Percentages are over the 904,377 pixels where the reference ray ends on the outer surface. "Surface lost" means the ray passed through to the background. 12 views: both stages, the first landmark pair, three orbits, cuts 0 and 85 mm, full warp, both 320² panes, MRI only. Samples count the main march only, not refinement, shading or map lookups.

![Error against samples per pixel](accuracy-cost.png)

- The standard 0.75 mm step is a reasonable choice: 0.95% of surface pixels visibly differ.
- **With task B's skipping, a 0.1875 mm step needs 22.9 samples per pixel.** The standard step without skipping needs 110.5. The finer image has about a fifth of the visible error. It is also faster on the GPU we tested (see below).
- Skipping gave an identical image at all six step sizes in all 12 views. This needed one change in `emptySteps`: the fixed 0.75 became `stepMM`.

## Time on a GPU

Sean's laptop: integrated AMD Radeon graphics, Windows, Chrome 159. Median synchronized time in ms for both 640² panes, after resection, whole surface, full warp, MRI only. Each value covers 36 frames over six rounds, with the order of settings rotated every round.

| Step (mm) | Every sample | With skipping | Speedup |
|---:|---:|---:|---:|
| 6 | 14.9 | 12.2 | 1.2× |
| 3 | 20.7 | 13.9 | 1.5× |
| 1.5 | 32.6 | 17.3 | 1.9× |
| **0.75** | 54.7 | 22.6 | 2.4× |
| 0.375 | 93.2 | 32.0 | 2.9× |
| 0.1875 | 169.1 | 47.5 | 3.6× |

**Skipping can pay for accuracy.** A 0.1875 mm step with skipping took 47.5 ms. The original renderer, 0.75 mm without skipping, took 54.7 ms. The finer setting was faster in all six rounds, taking 11 to 15% less time (medians per round), and has about a fifth of the visible error. Time falls less than the sample count because shading, shadows and map lookups remain.

The rest was measured at 0.75 mm with skipping on:

| Setting | Time (ms) |
|---|---|
| Shading: unlit / diffuse / no shadows / full | 15.1 / 17.7 / 18.3 / 21.9 |
| Shadow samples: 1 / 2 / 3 / 6 / 12 / 24 | 18.8 / 19.6 / 20.3 / 22.9 / 26.3 / 33.7 |
| Normals: forward / tetrahedral / central / Sobel | 21.3 / 21.7 / 22.5 / 33.6 |

- Twelve shadow samples cost about 3 ms more than six and cut the visible shadow error from 4.5% to 0.5%.
- The 4-sample normals save about 1 ms over central differences and are less accurate, so they are not worth it here. Sobel adds about 11 ms.

This is one laptop and one view, measured on 22 December at commit `1c49b49` with the Balanced power plan, after the features were frozen. The run in pull request #8 was slower in 23 of 26 rows, by up to 18%, which looks like a different power state; it reached the same conclusions. A run before that was disturbed partway and is not used. Raw times are in [accuracy-times.json](accuracy-times.json).

## Shadow samples

Compared with 181 samples over the same range, on the same surface.

| Samples | Pixels visibly different | RGB RMSE |
|---:|---:|---:|
| 1 | 28.74% | 27.4 |
| 2 | 26.00% | 19.7 |
| 3 | 19.32% | 10.7 |
| **6** | 4.46% | 3.4 |
| 12 | 0.46% | 1.4 |
| 24 | 0.04% | 0.7 |

The standard six leave a small error and twelve nearly remove it. This measures how well the chosen shadow model is sampled. The model itself is a short-range approximation of real shadows.

## Normals on a shape we know

Real anatomy has no known normals. We therefore put a bumpy sphere into the same 1 mm, 8-bit grid. Its radius is 60 mm, its bumps are about 18 mm apart, and its signal slope matches the median slope at the MRI surface. The exact normal follows from its formula. Angles are the mean error in degrees, by sample spacing.

| Normal estimate | Samples | Clean 0.5 mm | Clean 0.85 | Clean 1.5 | Noisy 0.5 mm | Noisy 0.85 | Noisy 1.5 |
|---|---:|---:|---:|---:|---:|---:|---:|
| Central (standard) | 6 | 0.9 | 1.0 | 1.5 | 6.7 | 4.7 | 3.1 |
| Forward | 4 | 2.0 | 2.8 | 4.6 | 8.2 | 7.5 | 7.0 |
| Tetrahedral | 4 | 2.5 | 3.7 | 6.4 | 7.6 | 6.5 | 7.1 |
| Sobel | 26 | 1.1 | 1.7 | 3.9 | 5.3 | 3.2 | 4.0 |

"Noisy" adds Gaussian noise with a standard deviation of 4 of 255 levels. Central differences do best on clean data. With noise, averaging over more samples or a wider spacing helps, and Sobel costs 26 samples. The standard (central, 0.85 mm) is a compromise. Our MRI surface signal is already smoothed, but we have not measured its noise.

The same shape checks the reference: with 0.05 mm steps its median depth error against the formula is 0.02 mm. The 1 mm, 8-bit grid probably explains most of it.

## Reproduce

```sh
node check-accuracy.mjs --images    # image errors and captures, writes accuracy.json
python3 -B accuracy_figures.py      # the three figures, needs NumPy, Pillow and Matplotlib
node check-accuracy.mjs --time      # timing on a computer with a GPU, writes accuracy-times.json
```

Set `CHROME` if Chrome is not in its usual place. The saved numbers come from Chrome 158 on Linux with **software rendering**, which took about 15 minutes. Image errors can differ slightly on a GPU because its texture filtering has limited precision.

## Limits

- One patient and one surface threshold (0.49).
- The reference is a finer version of our own renderer. It shows sampling error, not whether the surface matches the real brain.
- "Visibly different" is a fixed threshold of 8 levels. We ran no viewer study.

Claude (Anthropic) wrote this code and text for Sean. Sean reviewed this study on 21 December 2026. He ran the GPU timing on his own laptop (AMD Radeon, Windows, Chrome 159), checked the report's task C numbers against accuracy.json and accuracy-times.json, and corrected the report text where it overstated or left out what the data show (PR #24). He kept the 0.75 mm step, six shadow samples and central differences at 0.85 mm as the defaults.
