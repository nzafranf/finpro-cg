# Video plan: first draft for discussion

Draft by Claude for nzafranf, 20 December 2026. Please comment on the GitHub issue for this topic.

**Don't produce anything yet.** Final narration, animation prompts and rendering wait until features are
frozen and the numbers are final (planned for 23 December).

## Style

Zafran confirmed both references: the lecturer expects something like the [NeRF paper video](https://www.matthewtancik.com/nerf):
a short visual story with a high-level explanation, results and comparisons with earlier work. The
explanations should feel like 3Blue1Brown: one idea at a time, built up visually, with few words on
screen.

The brief adds requirements that style alone doesn't cover: 10–15 minutes, the techniques and how they
are implemented, a **live demonstration**, results, conclusions, and **all members taking part**. So:

- Animations explain ideas. Real screen recordings show the app and its results.
- All four members narrate in their own voices, and each explains their own task. Nobody appears on
  camera; a small caption names the speaker.
- Never use an animated or generated picture as a result.

## What the example video does

Ganesha's agent watched the NeRF video the lecturer shared (4:15, frames every 2 s; the sound could not be
heard, but its pauses suggest a narrator). Its order and look:

| Time | What | How it looks |
|---|---|---|
| 0:00–0:09 | Title | White card: title, authors with affiliations, and a strip of results sliding left underneath |
| 0:10–1:00 | Method | One animated idea on a dark grey ground: cameras, one ray, samples on it, a small dark panel with the function. Arrows appear one at a time |
| 1:01–2:09 | Results, synthetic | A plain section card ("Synthetic Scenes"), then the earlier method and NeRF side by side, each labelled above in small text ("SRN [Sitzmann 2019]", "NeRF"), the camera moving all the time |
| 2:10–2:40 | Results, real | Dark section card, the same side-by-side layout |
| 2:41–4:15 | Additional results | Pairs with a short caption below each ("Rendered Camera Path", "Expected Ray Termination Depth"), then a gallery |

What we take from it: short labels above the panes instead of sentences, the camera always moving, plain
section cards between parts, the method shown with one idea at a time, and results always next to what
they are compared with. No logos and no bullet lists.

## Shared picture kit

`brain-shift/video/make_video.py` (branch `brain-shift/video`) builds these in that style, from frames
our viewer renders:

- `00-title.mp4`: the white title card with a strip of our renders. Names come from `report.tex`.
- `card-02.mp4` to `card-11.mp4`: a 2.5 s dark section card for each part of the structure below.
- Helpers for one, two or three panes with labels above, a line below and a colour legend. Any member can
  add a shot to `capture_video.mjs` and a function to `make_video.py` for their own part.

## Structure (about 12 min 45 s)

| # | Part | Time | Speaker (A to D settled) | On screen | The one thing to say |
|---|---|---:|---|---|---|
| 1 | Opening | 0:30 | Aldo | Best cutaway, shift playing | The brain moves during surgery, so the scan made beforehand goes out of date |
| 2 | Problem and data | 1:00 | Ganesha | Animation, then matched MRI and ultrasound | We have a detailed old scan and a few matched points. How do we show what may have moved? |
| 3 | Drawing a volume | 1:00 | Sean | Animation S1 | We walk a ray through the scan until it meets the brain surface |
| 4 | Warping it | 1:00 | Aldo | Animation S2 | We don't move the brain. We bend where each ray looks it up |
| 5 | A: how much does one landmark change the fit? | 1:15 | Aldo | S3, then app: after resection, pair 9, cut 0, full warp; switch between "All refits" and "Omit pair 9", then scrub to zero | Leave a point out, and see where the answer changes |
| 6 | B: skipping empty space | 1:30 | Zafran | S4, then timing table | Most steps hit nothing. Skip them without changing the picture |
| 7 | C: light and accuracy | 1:15 | Sean | S5, then matched images | Light gives depth, and small steps cost time |
| 8 | D: seeing the difference | 1:15 | Ganesha | App recording | Two pictures side by side can hide a change, so draw it directly |
| 9 | Live demo | 2:00 | All, 30 s each | One unbroken recording | Orbit, cut, play the shift, switch each member's feature on and off |
| 10 | Results and comparisons | 1:15 | Zafran and Sean | Tables and side-by-side images | What we compared against, and what changed, including where a simple shift beats our warp |
| 11 | Limits and conclusion | 0:45 | Ganesha, then all | Cutaway with the observed ultrasound | One patient and an estimated warp. It helps you look, and doesn't diagnose |

At a calm pace of about 130 words a minute, 30 seconds is roughly 65 words.

## Animation shots

| Shot | What it shows | Must be correct |
|---|---|---|
| S1 | A ray steps through a grid and stops at the surface, then one ray per pixel builds the picture | Fixed steps of 0.75 mm; the hit is then refined by halving the interval |
| S2 | A flat grid with arrows. A sample at `p` reads the scan at `p + amount × offset(p)` | The lookup point moves. The image content appears to move the opposite way |
| S3 | Points with a warp; one point fades out and the warp changes | Each version removes exactly one point. Only the sensitivity colours change; the MRI keeps the full fit. Don't call it probability |
| S4 | Bricks showing their distance to the nearest possible surface. A ray jumps, then samples normally near the surface | Jumps land on the original sample positions, so the image is identical |
| S5 | Brightness differences around a point become a normal, then light and shadow appear | Use the final settings from task C |

[Manim](https://www.manim.community/), the community version of 3Blue1Brown's animation tool, suits these
and is free. Its output comes from code, so numbers and geometry stay exact. AI video generators tend to
invent anatomy and distort text, so I suggest not using them here. Rendering is CPU work, so it can run
as a Kaggle CPU job and keep the load off our laptops.

## Prompt template for the animation agent

Fill this in per shot **after the freeze**.

```text
Make a 16:9, 1920x1080, 30 fps animation in Manim Community for a computer graphics course video.
Shot: <id and title>            Length: <seconds>
Viewer: computer graphics students who have not seen our project.
The one idea: <one sentence>
Steps, with start times: <0 s ..., 4 s ..., 9 s ...>
Must be correct: <from the table above, checked by the task owner>
Final numbers and their source file: <value, file, commit>
Style: dark background #060910; amber = before, teal = after, white = rays. One idea on screen at a
time, at most 8 words of text, no logos. Don't copy 3Blue1Brown's characters or branding.
Leave silence for a human narrator. Don't generate a voice.
Deliver: the Manim source, an MP4 and one still image. List anything you simplified.
```

## Voice-over

After the freeze, each owner's agent drafts that owner's lines. The owner then rewrites them in their own
words and records them. Draft format:

| Time | On screen | Say | Evidence (file or figure) |
|---|---|---|---|
| | | | |

## Questions to settle

1. Settled: English, for the video (Zafran, 21 December).
2. Voice only, no faces: Zafran's preference. Does anyone disagree? The brief says all members must take
   part but doesn't mention cameras, so show each speaker's name on screen while they talk.
3. Settled for the task parts: each member explains their own task (Aldo A, Zafran B, Sean C, Ganesha D),
   as Zafran decided on 21 December. Are the speakers for the shared parts and the times OK?
4. Which comparisons with earlier work can we finish by 23 December? See
   [deliverables.md](deliverables.md#comparisons-with-previous-work).
5. Settled: there is no single editor (Zafran, 21 December). Each member prepares the video for their own
   part, including its animation and voice-over, and the group edits and polishes the whole together.
   [part-b-script.md](part-b-script.md) has a format to copy.

## Shared format, so the parts fit together

Proposed by Claude. Please object before 23 December if something doesn't work for you.

- One MP4 per part: 1920x1080, 30 fps, H.264, sound at 48 kHz. Name it `<part number>-<topic>-<name>.mp4`.
- The voice-over is also a separate WAV file without music, so volume can be matched later.
- Colours and text follow the animation prompt template above. A small caption names the speaker.
- Stay within the time in the structure table. The total must be 10 to 15 minutes.
- Leave half a second of silence at the start and end of each part. No intro, logo or music inside a part.
- Large video files stay out of Git. Share them in a folder the group agrees on.

When all parts are in, the group watches the joined version once together, lists the fixes, and each
member fixes their own part.
