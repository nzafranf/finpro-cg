# Parts 3 and 7: drawing a volume, and light and accuracy (Sean, about 2:15)

Draft by Claude for seanmarcelloo, 21 December 2026. Sean rewrites this in his own words before recording.
Format follows [part-b-script.md](part-b-script.md). **Timings are not final.** The frame times are rerun
on 23 December.

## Part 3: drawing a volume (1:00)

| Time | On screen | Say |
|---|---|---|
| 0:00–0:15 | Animation S1: a 2D grid of grey squares, the brain outline inside. A camera on the right, one pixel highlighted | "An MRI scan has no triangles. It's a grid of numbers, one millimetre apart, telling us how bright the tissue is at each point. So how do we draw a surface from that?" |
| 0:15–0:35 | S1: a white ray leaves the pixel. Dots appear every 0.75 mm. Grey dots outside, then the first dot inside turns teal | "For every pixel, we send a ray into the grid and take a sample every three quarters of a millimetre. The first sample that's bright enough means we've crossed the brain surface." |
| 0:35–0:47 | S1 zooms into the last gap. It is halved five times and the hit moves onto the outline | "That crossing lies somewhere in the last step. We halve that gap five times, so the hit lands very close to the real surface." |
| 0:47–1:00 | S1: rays from many pixels at once fill in the picture | "Do this for every pixel, and the picture appears. In our app, that's more than eight hundred thousand rays for every frame." |

About 130 words.

## Part 7: light and accuracy (1:15)

| Time | On screen | Say |
|---|---|---|
| 0:00–0:20 | Animation S5: brightness values around the hit point. An arrow points where they fall fastest, labelled "normal" | "To light the surface, we need to know which way it faces. The scan doesn't store that. So we look at the brightness just around the hit. The direction where it drops fastest points straight out of the surface." |
| 0:20–0:35 | The four images of `accuracy-shading.png` appear one after another | "With that direction we add light one term at a time: plain colour, then diffuse light, then a highlight, and finally shadows. For shadows, we take six samples toward the light and keep the strongest shadow." |
| 0:35–0:55 | `accuracy-steps.png`: 6 mm, 3 mm, 0.75 mm and the reference, with the white difference maps | "But how big should each step be? With six-millimetre steps, a ray jumps right over thin folds and vessels, and seventeen percent of the surface looks wrong. At our standard step it's under one percent, compared with a reference taken at a twentieth of a millimetre." |
| 0:55–1:15 | App recording: Ray step menu switched from 6 mm to 0.1875 mm. Then the three-row timing table | "Smaller steps cost time. But with Zafran's skipping, a step four times finer took forty-seven and a half milliseconds on my laptop, against almost fifty-five for the original renderer, with about a fifth of the error." |

About 170 words. At 130 words a minute, 75 seconds holds about 160, so it is a little fast. If it runs
long, cut "plain colour, then diffuse light, then a highlight, and finally shadows" to "colour, light, highlight and shadow".

## Numbers and where they come from

| Said | Exact | Source | Final? |
|---|---|---|---|
| One millimetre apart | 192³ grid at 1 mm | Report, data preparation | Yes |
| Every three quarters of a millimetre | 0.75 mm, `stepMM` | `landmark-view.js`, `standard` | Yes |
| Halve five times | `refineSteps = 5` | `landmark-view.js`, `standard` | Yes |
| More than eight hundred thousand rays | 2 panes of 640² = 819,200 pixels, at rest | Report, implementation | Yes |
| Six shadow samples | Between 1.6 and 10.6 mm toward the light, strongest occlusion kept (weighted by distance) | `ACCURACY.md`, `landmark-shader.js` | Yes |
| Seventeen percent, under one percent | 16.97% at 6 mm, 0.95% at 0.75 mm, of surface pixels differing by at least 8 levels. 12 views, software rendering | Report, Table 3 (`accuracy.json`) | Yes |
| A twentieth of a millimetre | Reference step 0.05 mm | `accuracy.json` | Yes |
| Forty-seven and a half against almost fifty-five ms | 47.5 ms (0.1875 mm, skipping) and 54.7 ms (0.75 mm, no skipping), both 640² panes, one view, Sean's AMD Radeon laptop | `accuracy-times.json`, #38 | Yes (final run 22 Dec) |
| About a fifth of the error | 0.19% against 0.95% | Report, Table 3 | Yes |

**Don't claim**
- That the reference is the true brain surface. It is a finer version of our own renderer, so it measures sampling error only.
- That "looks wrong" means a person would notice. It means a difference of at least 8 of 255 levels in a colour channel.
- That the finer setting is faster on every computer. It was measured on one laptop and one view.
- That the six shadow samples are physically correct shadows. They are a short-range approximation.

## Must be able to answer without notes

- Why the surface needs a normal estimate, and why the samples go through the warp (the normal belongs to the deformed surface).
- Why bisection can't recover a fold that a large step jumped over: no sample landed inside it.
- Why skipping doesn't change the picture: every jump lands on one of the original sample positions.

## Animation prompts

```text
Make a 16:9, 1920x1080, 30 fps animation in Manim Community for a computer graphics course video.
Shot: S1, drawing a volume with rays       Length: 60 seconds, silent, in four clips
Viewer: computer graphics students who have not seen our project.
The one idea: a ray samples the grid at fixed steps until it crosses the surface, then refines the hit.
Clips:
 1. 0-15 s: 2D cross-section. A grid of grey squares whose brightness follows a smooth brain-like
    outline. A small camera on the right, one pixel highlighted.
 2. 15-35 s: a white ray leaves the pixel. Dots appear at equal steps. Dots below the threshold are
    grey; the first dot above it turns teal.
 3. 35-47 s: zoom into the last step. Halve the interval five times, each time keeping the half that
    contains the crossing. Show the final point on the outline.
 4. 47-60 s: many rays at once, one per pixel, filling a 1D strip of pixel colours.
Must be correct: the threshold crossing is computed from the drawn values, not placed by hand. The
step is constant. Exactly five halvings.
On-screen note: "Diagram, not patient data".
Style: dark background #060910; amber = before, teal = after, white = rays. One idea on screen at a
time, at most 8 words of text, no logos. Don't copy 3Blue1Brown's characters or branding.
Don't generate a voice.
Deliver: the Manim source, one MP4 per clip and one still image. List anything you simplified.
```

```text
Make a 16:9, 1920x1080, 30 fps animation in Manim Community for a computer graphics course video.
Shot: S5, a normal from the volume        Length: 20 seconds, silent
Viewer: computer graphics students who have not seen our project.
The one idea: the direction in which brightness falls fastest is the surface normal.
Steps:
 0-6 s: 2D grid of brightness values around a teal hit point on a curved outline.
 6-14 s: show the six neighbours (left/right, up/down in 2D: four) at 0.85 mm. Draw the difference
        along each axis as a short arrow, then their sum as one arrow.
 14-20 s: that arrow becomes the normal. A light direction appears and the point brightens by the
        cosine between them.
Must be correct: the normal is the negative gradient of brightness, computed from the drawn values.
Brightness increases into the brain, so the normal points out of it.
Style: dark background #060910; amber = before, teal = after, white = rays. At most 8 words of text,
no logos. Don't copy 3Blue1Brown's characters or branding. Don't generate a voice.
Deliver: the Manim source, an MP4 and one still image. List anything you simplified.
```
