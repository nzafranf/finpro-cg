# Part 10: results and comparisons (Zafran and Sean, 1:15)

Draft by Claude for nzafranf, 21 December 2026. Zafran and Sean each rewrite their half in their own words.
Format follows [part-b-script.md](part-b-script.md). Parts 6 and 7 already explain skipping and ray steps,
so this part only answers: **what did we compare against, and what came out?**

## Voice-over and pictures

| Time | Who | On screen | Say |
|---|---|---|---|
| 0:00–0:20 | Zafran | Results table with two rows: "Original renderer" and "With skipping" (samples per pixel, frame time, pixels changed) | "We tested every part against a simpler version of itself. For speed, that's our original renderer. With skipping, a frame takes less than half the time, and all one thousand and twenty-four test images are identical." |
| 0:20–0:38 | Zafran | The three-column table: no warp, one shift, our warp. First row, then second row | "For the warp, we hide one point and predict it from the others. Before resection, our warp is off by one point four millimetres on average, better than doing nothing, and better than sliding the whole scan." |
| 0:38–0:55 | Sean | The "after resection" row stays, with 2.87 marked as the best | "After resection it's different. Our warp is off by three point six millimetres. Simply sliding the whole scan gives two point nine. Once tissue is gone, a smooth warp from twelve points isn't enough." |
| 0:55–1:15 | Sean | Bar chart of all 12 points (report, under Table 2), pair 9 highlighted | "And this is the point we show in most of our pictures. It moves the most, and it's also the one our warp predicts worst, by ten millimetres. So a convincing picture isn't proof. That's why our viewer shows the error next to it." |

About 145 words, a calm pace for 75 seconds.

## Numbers and where they come from

| Said | Exact | Source | Final? |
|---|---|---|---|
| Less than half the time | 58.3 to 23.7 ms at the standard step, both 640² panes, Sean's AMD Radeon laptop, one view | `accuracy-times.json`, report Table 3 | **Update after the 23 December rerun** |
| 1,024 identical images | 768 at the standard step, 128 at 3 and 0.1875 mm, 128 with an exaggerated warp | `skipping.json`, report section 5.3 | Yes |
| 1.4 mm, better than both | 1.421 against 1.571 (one shift) and 1.820 (no warp), 15 points | Report Table 2 | Yes |
| 3.6 against 2.9 mm | 3.600 against 2.865 (one shift) and 3.559 (no warp), 12 points | Report Table 2 | Yes |
| Moves the most, predicted worst, ten millimetres | Pair 9 after resection: 9.65 mm apart, held-out error 10.155 mm | `sensitivity-results.json`, report section 5.2 | Yes |

**Don't claim**
- That we beat another paper's method. All baselines are our own simpler versions, run on the same data.
- That the frame time holds on every computer. It was measured on one laptop and one view.
- That tissue removal is proven to be the cause of the larger error. It is a likely reason: the warp can't
  represent missing tissue, but the points can also contain registration and marking errors.
- That the results hold for other patients. We used one case.

## Must be able to answer without notes

- Why hide a point? Because the warp passes through every point it was given, so its error there is almost zero by design.
- Why can one shift beat our warp? With few points and a large, uneven change, the flexible fit can follow its
  neighbours in the wrong direction. One average shift can't.
- Why no comparison with published methods? They solve a different problem or report other cases, so their
  numbers aren't measured under our conditions.

## Pictures

No new animation. The table can use the section-card style of `brain-shift/video/make_video.py`: dark ground,
one row appearing at a time, no more than two rows on screen. The bar chart is `brain-shift/figures/fig-landmarks.pdf`,
redrawn large for video with pair 9 in amber.
