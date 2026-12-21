# Part 2: problem and data (Ganesha, 0:59)

Draft by Claude for ganeshatq, 21 December 2026. Ganesha rewrites this in their own words before recording.
Format follows [part-b-script.md](part-b-script.md). The picture track is finished and silent:
`brain-shift/video/make_video.py part2` writes `02-problem-and-data-ganesha.mp4`. Every pane in it is a
frame from our viewer; only labels and fades are added.

## Voice-over and pictures

Times are from the start of the clip, which has half a second of silence at each end.

| Time | On screen | Say |
|---|---|---|
| 0:00–0:10 | "Preoperative MRI": the cutaway after resection, pair 9, camera swaying slowly | "Before surgery, the patient gets a detailed MRI scan, and the surgeon plans the operation on it." |
| 0:10–0:22 | The same view. The label changes to "Interpolated MRI", then "Warped MRI · estimate" as the warp plays from 0 to 100% | "But once the skull is open and tissue is removed, the brain moves. The scan from before no longer matches. What you see here is our estimate of that movement." |
| 0:22–0:46 | Three panes in one plane: preoperative MRI, warped MRI, intraoperative ultrasound. Pair 9 after resection, pair 3 after, pair 6 before, 8 s each | "During surgery there is no new MRI, only ultrasound. The public RESECT dataset gives us points that experts marked at the same spot in both: fifteen pairs before resection and twelve after. Some are almost ten millimetres apart, others less than two." |
| 0:46–0:59 | Back in 3D: pair 9 on the cutaway, amber and teal rings | "So this is all we have: one detailed scan from before, and a dozen matched points from during. How do we show what may have moved in between?" |

About 120 words, a calm pace for 59 seconds.

## Numbers and where they come from

| Said | Exact | Source | Final? |
|---|---|---|---|
| Fifteen before, twelve after | 15 and 12 landmark pairs, RESECT Case 1 | `brain-shift/video/pairs.json`, written by `capture_video.mjs` from `resect-case1.js` | Yes |
| Almost ten millimetres | Pair 9 after resection, 9.65 mm between the MRI and ultrasound point | Same file, and the caption on screen | Yes |
| Less than two | Pair 6 before resection, 1.90 mm | Same | Yes |

**Don't claim**
- That the moving picture is the real brain moving. It is our warp, estimated from the points. The label says "estimate".
- That the ultrasound is a full 3D scan of the brain. It covers the region around the tumour.
- That the points are exact. Experts placed them by eye.

## Must be able to answer without notes

- What RESECT is: a public dataset of preoperative MRI, intraoperative ultrasound and matched landmarks. We use Case 1.
- Why we don't simply register the ultrasound to the MRI: that is a research problem of its own. We start from the points the dataset gives.
- What the amber and teal rings are: the same anatomical spot, marked in the MRI (amber) and in the ultrasound (teal).
