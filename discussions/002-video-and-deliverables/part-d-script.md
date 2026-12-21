# Part D: seeing the difference (Ganesha, about 1:15)

Draft by Claude for ganeshatq, 21 December 2026. Ganesha rewrites this in their own words before recording.
Format follows [part-b-script.md](part-b-script.md). The picture track is finished and silent:
`brain-shift/video/make_video.py part8` writes `08-seeing-the-difference-ganesha.mp4`. Every pane is a frame
from our viewer; only labels, legends and fades are added. **The frame-time line is not final**: it is rerun
on 23 December.

## Voice-over and pictures

| Time | On screen | Say |
|---|---|---|
| 0:00–0:14 | Two panes, after resection, pair 9: "Preoperative MRI" and the warped MRI, the warp playing from 0 to 100% | "The usual way to see a shift is two pictures side by side. But we only see the surface from one direction, so tissue can move and the picture barely changes." |
| 0:14–0:34 | A third pane, "Hidden motion", with its legend below. The camera sways slowly | "So we add a third pane. For every pixel we look up how far that spot moved, and whether the picture changed. Teal means it moved and you can see it. Amber means it moved by at least a millimetre, yet the two pictures hardly differ." |
| 0:34–0:50 | Only the hidden-motion pane, before and after resection side by side, with 43% and 32% below | "In our case, about a third of the moved surface after resection is amber, and more than two fifths before. That depends on two limits we chose, so it's a measure of the pictures, not of what a person would notice." |
| 0:50–1:08 | 0:50 "Image difference" as the third pane. 0:57 the warped pane with arrows, "Depth test off" next to "Depth test on" | "Arrows show the direction. Each one is a 3D segment from where the tissue was to where it is now. If part of it lies behind the surface in front, we hide it. Switch that off and about one in seven arrow pixels comes back." |
| 1:08–1:15 | Hidden motion and arrows together | "All of this costs at most about a quarter more frame time on our laptop." |

About 178 words. At the planned 130 words a minute, 75 seconds holds about 160, so it is a little fast. Cut the last sentence of the 0:34 row and the 1:08 row if it runs long.

## Numbers and where they come from

| Said | Exact | Source | Final? |
|---|---|---|---|
| About a third, more than two fifths | 32% after, 43% before resection, of surface pixels that moved at least 1 mm. 432² per pane, MRI only, cut 0, full warp, 8 camera views per stage | `brain-shift/compare.json`, `summary` | Yes. Does not depend on timing |
| Two limits we chose | Moved at least 1 mm, picture changed by at least 8 of 255 levels. The share ranges from 22% to 60% as the level limit goes from 4 to 16 | `compare.json`, `sweeps` | Yes |
| About one in seven arrow pixels | The depth test removes 16% before resection (648 against 773 per view) and 15% after (483 against 570) | `compare.json`, `summary` | Yes |
| At most about a quarter | 0.97 to 1.16× in the saved run, up to 1.24× in an earlier run, on one Intel Iris Xe laptop | `compare.json`, `overhead` | **Update after the 23 December rerun** |

**Don't claim**
- That an amber pixel is "invisible" or that a person would miss it. No observer was tested.
- That the difference pane shows tissue movement. It shows how much the rendered brightness changed.
- That the arrow depth is exact. A head is drawn whole at the depth of its tip, so on a short steep arrow
  the back of a head can lie behind the surface and still be shown (17 of 299 head points in our check).
- That the arrows give a value everywhere. They sample a grid of points. The existing colour map gives a
  value at every pixel but no direction. The arrows change about 15% as many pixels as the colour map.

**Three questions the owner has to answer without notes** (from the brief)
1. *What can a side-by-side view hide?* Tissue that moved along the line of sight, or into a region of similar
   brightness, so the two pictures hardly differ.
2. *How are arrows hidden correctly?* The pass that draws the picture also stores the depth of the surface at
   each pixel. An arrow is a 3D segment, and the part more than 1.5 mm behind the stored depth is not drawn.
3. *What does the difference view measure?* The difference in rendered brightness between the two panes.
   That's an image measure, not a tissue measure.

## Picture track

Rendered, not screen-recorded, so the camera moves smoothly and every run gives the same frames:

```
cd brain-shift
node video/capture_video.mjs        # about 10 minutes; frames go to video/frames (not in Git)
python -B video/make_video.py part8 # video/out/08-seeing-the-difference-ganesha.mp4
```

The hover over a pixel is left to the live demo (part 9), which must be a real screen recording: open
`brain-shift/index.html#compare`, after resection, pair 9, cut 0, full warp. The optional clip below is not needed.

## Optional animation prompt

```text
Make a 16:9, 1920x1080, 30 fps animation in Manim Community for a computer graphics course video.
Shot: S6, a shift the picture does not show        Length: 12 seconds, silent, one clip
Viewer: computer graphics students who have not seen our project.
The one idea: a surface can move without the picture of it changing much.
Steps: 0-4 s: side view. A camera at the top looks down at a grey curved surface and a ray hits it.
 4-9 s: the surface slides along the ray towards the camera. Show the pixel's brightness as a number
 that stays almost the same.
 9-12 s: label "moved 3 mm" next to "brightness 142 to 143".
Must be correct: the numbers are an illustration chosen by us, not patient data. Mark the clip
"Diagram, not patient data". Don't suggest that all hidden motion is along the line of sight: a second cause
is a region of similar brightness.
Style: dark background #060910; amber = before, teal = after, white = rays. One idea on screen at a
time, at most 8 words of text, no logos. Don't copy 3Blue1Brown's characters or branding.
Don't generate a voice.
Deliver: the Manim source, an MP4 and one still image. List anything you simplified.
```

## File names

`08-seeing-the-difference-ganesha.mp4` and `08-seeing-the-difference-ganesha.wav`, as in the
[shared format](video-plan.md#shared-format-so-the-parts-fit-together). Half a second of silence at the start and end.
