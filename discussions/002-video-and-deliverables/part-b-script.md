# Part B: skipping empty space (Zafran, about 1:30)

Draft by Claude for nzafranf, 21 December 2026. Zafran rewrites this in their own words before recording.
Other members can copy this format for their own part.

## Voice-over and pictures

| Time | On screen | Say |
|---|---|---|
| 0:00–0:17 | Animation: one ray enters the volume. Dots appear every 0.75 mm, nearly all in empty space | "To draw one pixel, we send a ray into the scan and check for the brain surface every three quarters of a millimetre. But most of those checks land in empty space and find nothing. On average, that's about a hundred and ten checks for every pixel." |
| 0:17–0:38 | Animation: a grid of bricks appears. Each shows its distance to the nearest brick that may hold the surface | "So we prepare a map first. We cut the volume into bricks, four millimetres wide. Each brick stores one number: how far away the nearest brick is that might contain the surface. If that number is three, every brick closer than three is empty, and the ray can jump over them." |
| 0:38–0:50 | Animation: the ray jumps and lands on one of the original dots, then samples normally | "The ray always lands on one of the original sample points. So it finds the same surface, and draws the same picture." |
| 0:50–1:08 | Animation: the warp bends the lookup, and an empty brick now reads from the brain. More bricks are marked | "There's a catch: our brain moves. When we bend the scan, an empty brick can suddenly show brain. So for each brick, we work out everywhere the warp could make it look, and only call it empty if all of that is empty." |
| 1:08–1:30 | App recording: skipping off, then on. Then the numbers | "The checks drop from about a hundred and ten per pixel to six. On one test laptop, a frame went from fifty-eight milliseconds to twenty-four. And in more than a thousand test views, not a single pixel changed." |

About 200 words, which is a calm pace for 90 seconds.

## Numbers and where they come from

| Said | Exact | Source | Final? |
|---|---|---|---|
| About 110 to 6 checks per pixel | 110.5 to 6.0, mean of 12 views at 0.75 mm | Report, table of ray steps (`accuracy.json`) | Yes |
| 58 to 24 ms | 58.3 to 23.7 ms, both 640² panes, Sean's AMD Radeon laptop, one view | `accuracy-times.json`, pull request #8 | **Update after the 23 December rerun** |
| More than a thousand views | 1,024 views, 0 differ | `check-skipping.mjs` on `c1c6a15` | Yes |

**Don't claim** that the warp-aware map changed the picture in our data. In the normal views tested, a map
that ignores the warp gave the same image. It only failed when we exaggerated the warp four times. The
script therefore says why the map is needed to be safe, not that it fixed a visible error.

## Animation prompt

```text
Make a 16:9, 1920x1080, 30 fps animation in Manim Community for a computer graphics course video.
Shot: S4, skipping empty space       Length: 68 seconds, silent, in four clips
Viewer: computer graphics students who have not seen our project.
The one idea: a ray can jump over space that a map proves empty, and still draw the same picture.
Clips:
 1. 0-17 s: 2D cross-section. A brain outline inside a square. One white ray enters from the right.
    Dots appear along it at equal steps. Dots outside the brain are grey, the hit is teal.
 2. 17-38 s: a grid of square bricks fades in. Each empty brick shows its Chebyshev distance to the
    nearest brick touched by the outline. Highlight one brick with 3 and the empty box around it.
 3. 38-50 s: replay the ray. It jumps across the empty box and lands on one of the dots from clip 1.
    Near the outline it uses every dot. The hit is the same point.
 4. 50-68 s: bend the lookup: from a dot in an "empty" brick, draw an arrow to a place inside the
    brain. Draw the box of all places that brick can look. Mark the brick occupied and update the
    neighbouring distances.
Must be correct: distances are computed by the code from the drawn outline, not typed by hand.
Diagonal neighbours count as distance 1. Every landing point is one of the original dots.
The arrow shows where a sample reads, not where tissue moves.
On-screen note: "Diagram, not patient data".
Style: dark background #060910; amber = before, teal = after, white = rays. One idea on screen at a
time, at most 8 words of text, no logos. Don't copy 3Blue1Brown's characters or branding.
Don't generate a voice.
Deliver: the Manim source, one MP4 per clip and one still image. List anything you simplified.
```
