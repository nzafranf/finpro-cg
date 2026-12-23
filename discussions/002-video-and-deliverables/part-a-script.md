# Parts 4 and 5: warping the MRI and landmark sensitivity (Aldo, about 2:15)

Draft by Codex for aldofahrezy, 21 December 2026. Aldo rewrites this in his own words before recording.
Format follows [part-b-script.md](part-b-script.md). Times restart at zero for each clip, as in
[part-c-script.md](part-c-script.md).

## Part 4: warping it (1:00)

| Time | On screen | Say |
|---|---|---|
| 0:00–0:12 | S2 picks up Sean's white ray. Freeze one sample on a flat MRI grid. Mark a bright feature in amber. | "Sean showed how a ray samples the scan. Now suppose this bright feature has shifted. Where should the ray look for it?" |
| 0:12–0:27 | Mark the matching ultrasound point in teal. From that point draw a white lookup arrow back to the amber feature. | "Amber marks the feature in the MRI. Teal marks the same feature in ultrasound. To draw it here, we read the scan back there." |
| 0:27–0:43 | Add more pairs. Show the smooth lookup field between them. Highlight one sample between two landmarks. | "That gives us a lookup direction and distance at each landmark. Between landmarks, we fit a smooth field. Nearby matches have more influence, and each one's influence falls to zero beyond a fixed radius." |
| 0:43–1:00 | Keep the ray fixed. Animate the lookup from p to p + tD(p). Show the rendered feature travelling the other way. | "We store those offsets in a three-dimensional grid. As I move the slider, the ray stays put. Each sample reads farther along its arrow. Watch the bright feature move the other way, towards the ultrasound point." |

About 115 words. Point at teal on "here" and amber on "there". Pause on the two opposite directions.

## Part 5: A, how much does one landmark change the fit? (1:15)

| Time | On screen | Say |
|---|---|---|
| 0:00–0:15 | S3 shows a full fit. Fade out one pair, compare the two fields, then restore it before dropping another. | "How much of that bend depends on a single match? We leave one pair out, fit the field again, then put it back. We repeat that for every pair." |
| 0:15–0:30 | Live viewer, After, pair 9, cut 0, warp 100%. Select All refits. Zoom in on the right pane, legend and readout. | "Here we have twelve pairs after resection, so we get twelve different fits. Yellow marks where they disagree most. At point nine, the spread is about two point eight millimetres." |
| 0:30–0:44 | Click Omit pair 9. Hold on Change from full fit. Keep both panes visible. | "Now I leave out just pair nine. The MRI still uses all twelve pairs. Only the colours change. At this point, the prediction misses the MRI landmark by over ten millimetres." |
| 0:44–1:03 | Cut to the real chart under Table 1. Highlight pair 9. Beside it show a separate result card, “Pair 9 excluded throughout” with “Spread 0.198 mm” and “Error 10.155 mm”. | "What if we keep pair nine out of every fit, then drop one more pair at a time? The spread drops to just a fifth of a millimetre. Yet our prediction using the other eleven pairs missed by ten." |
| 1:03–1:15 | Return to Omit pair 9. Scrub warp to zero. Hold on the two matching panes before Zafran's ray diagram. | "So the colours tell us how sensitive the fit is. Even a group of very similar predictions can be wrong together." |

About 150 words. Allow a beat for the click and another for the chart. If time is tight, shorten the
second row to "Yellow shows where the twelve fits disagree most. Here the spread is about two point eight millimetres."

## Numbers and where they come from

| Said | Exact | Source | Final? |
|---|---|---|---|
| Three-dimensional grid | 144³ offsets per stage, fitted in 16 increments with a compact Wendland kernel | Report §3.2, `brain-shift/report.tex` | Yes |
| Twelve pairs, twelve fits | RESECT Case 1 after resection, each refit retains 11 pairs | `brain-shift/sensitivity-results.json`, `after.rows` | Yes |
| About 2.8 mm | RMS spread across all 12 refits at US point 9, 2.807 mm | Pair 9, `spread` | Yes |
| Over 10 mm | Held-out error 10.1546245 mm, shown as 10.155 mm in Table 1 | Pair 9, `held` and `figures/fig-landmarks.pdf` | Yes |
| A fifth of a millimetre | Nested RMS spread 0.198 mm. Hold out pair 9 throughout, then fit 11 models using 10 pairs each | Pair 9, `nested` and `brain-shift/SENSITIVITY.md` | Yes |

Paths refer to `brain-shift-uncertainty`, data commit `3a6c51c`. Table numbers follow the rewritten paper on `main`. These results are independent of the timing rerun.

**Don't claim**
- That the slider reproduces the timing of surgery. It scales the lookup offsets between two endpoints.
- That the overlay changes which pairs generate the underlying MRI. The full fit stays in use.
- That the viewer displays the nested spread. Show that separate calculation on the results card only.
- That low spread guarantees accuracy. The 0.198 mm is an RMS spread, not a bound on individual errors.

**Four questions the owner has to answer without notes** (from [deliverables.md](deliverables.md))

1. *How do a few points define the warp?* We fit smooth, local functions to map ultrasound positions back
   to MRI positions. We compose 16 small steps and store the resulting offsets for the shader.
2. *What changes when one pair is left out?* We recompute the fit, including its support radius. The
   single-pair map shows the distance between the two lookup positions at each location.
3. *Why isn't this confidence?* Different fits share most of their data and can make the same mistake.
   Pair 9 lets us check that against a known match.
4. *Why did a fixed shift do better after resection?* The mean offset of the remaining pairs gave
   2.865 mm mean error versus 3.600 mm for the warp. A local fit can be sensitive to sparse matches.
   One case cannot establish the cause or tell us which method wins on other patients.

## Shot list for the recording

Open `brain-shift/index.html#sensitivity` in Chrome. Pause playback and verify After, pair 9, cut 0 and
100% warp. Keep the camera fixed. Record All refits, Omit pair 9 and the scrub to zero in one take.
Insert the chart and result card before the scrub. Leave the cursor clear of the readout.

## Animation prompts

```text
Make two silent Manim Community clips for computer graphics students, 1920x1080 at 30 fps.
S2, 60 s. Follow the four Part 4 timings above. Use a 2D grid and a fixed white ray. Show the MRI
feature in amber and the ultrasound match in teal. Compute the displayed intensity at p by sampling
the source at p + tD(p). For a rightward feature shift, the lookup arrow points left. Check both
endpoints. The arrow is a lookup offset. Keep the grid and camera fixed.
S3, 15 s. Start with the full set of pairs. Remove one pair and recompute the field. Colour by the
distance between full and refitted lookups. Restore that pair before removing the next one. Keep
the full-fit image underneath. End on the colour map and cut to the real viewer.
Label both clips "Diagram, not patient data". Use background #060910, white rays and at most eight
words on screen at once. No logos, music or generated narration. Keep measured results in the live
recording and result card. Deliver source, one MP4 and one still per clip. List simplifications.
```

## File names

- `04-warping-it-aldo.mp4` and `04-warping-it-aldo.wav`
- `05-landmark-sensitivity-aldo.mp4` and `05-landmark-sensitivity-aldo.wav`

Follow the [shared format](video-plan.md#shared-format-so-the-parts-fit-together). Use H.264 at
1920×1080, 30 fps, 48 kHz audio, a small speaker caption and half a second of silence at each end.
