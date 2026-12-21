# Timeline of the paper video (brag-output/brag.mp4)

Generated from `video/hf_build.py`. Each member records their own voice-over for the parts with their name,
timed to the start below; the video has no voice and is silent between the title and the closing card.

| Starts | Part | Speaker | On-screen text, in order |
|---|---|---|---|
| 0:00.0 | Title (12 s) | (music) | panels with labels |
| 0:12.0 | 01 Opening (30 s) | Muhammad Aldo Fahrezy | 2s "The brain moves during surgery."; 13s "The scan made before it goes out of date." |
| 0:42.0 | 02 Problem and data (60 s) | Ganesha Taqwa | panels with labels |
| 1:42.0 | 03 Drawing a volume (60 s) | Sean Marcello Maheron | 1s "An MRI is a grid of values, one millimetre apart."; 16s "One sample every 0.75 mm, until one lands inside the surface."; 31s "The surface lies somewhere inside the last step."; 38s "Halve that step five times."; 47s "One ray per pixel builds the picture." |
| 2:42.0 | 04 Warping it (60 s) | Muhammad Aldo Fahrezy | 1s "The landmarks give an offset D(p) at every point."; 15s "A sample at p reads the scan at p + D(p)."; 30s "Every sample does the same. The volume never moves."; 50s "The ultrasound point reads the MRI where the expert marked it." |
| 3:42.0 | 05 Landmark sensitivity (75 s) | Muhammad Aldo Fahrezy | 46s "Pair 9 after resection"; 61s "Each pair predicted by a warp fitted to the others" |
| 4:57.0 | 06 Skipping empty space (90 s) | Naufal Zafran Fadil | 1s "Most samples land in empty space."; 17s "Each 4 mm brick stores the distance to the nearest brick that may hold the surface."; 38s "So the ray jumps, and lands on one of the original samples."; 50s "With the warp, a brick is empty only if everywhere it can look is empty." |
| 6:27.0 | 07 Light and accuracy (75 s) | Sean Marcello Maheron | 1s "Brightness falls fastest straight out of the surface: that is the normal."; 13s "Light is the cosine between the normal and the light."; 55s "Smaller steps cost time. Skipping pays for them." |
| 7:42.0 | 08 Seeing the difference (75 s) | Ganesha Taqwa | panels with labels |
| 8:57.0 | 09 The viewer, running (60 s) | All members | panels with labels |
| 9:57.0 | 10 Results (40 s) | Naufal Zafran Fadil and Sean Marcello Maheron | 22s "Mean error predicting each left-out landmark (mm)" |
| 10:37.0 | 11 Limits and conclusion (23 s) | Ganesha Taqwa | 1s "One patient: RESECT Case 1."; 4s "The warp is an estimate from 12 matched points."; 8s "After resection, one fixed shift predicts better (2.86 against 3.60 mm)."; 11s "No observer study, and not for clinical use."; 15s "Rendering Brain Shift from Sparse Landmarks" |
| 11:00.0 | end | | |
