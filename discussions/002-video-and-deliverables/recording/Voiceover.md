# Brain Shift recording cues

All times start at zero in the selected clip. Record the complete clip, including silent lead-in.

## Aldo-01

- 0.5–4.1 s  Imagine a patient who needs surgery to remove a brain tumour.
- 8.6–10.7 s  First, he gets an MRI scan.
- 13.9–18.1 s  It maps his brain in detail, and the surgeons plan exactly where to operate.
- 20.6–22.2 s  Then the operation begins.
- 27.3–32.9 s  As the instruments press, and tissue is removed, the brain moves, by several millimetres.
- 34.2–37.8 s  By the end, the scan no longer matches the brain on the table.
- 38.6–40.6 s  So how can we show where it may have moved?

## Ganesha-02

- 0.5–4.3 s  In this case, we have ultrasound during surgery and an earlier MRI.
- 6.5–13.8 s  The public RESECT dataset gives us points that experts marked at the same spot, once in the MRI, and once in the ultrasound.
- 13.6–16.2 s  Some pairs are almost ten millimetres apart.
- 16.6–18.1 s  Others, less than two.
- 19.4–22.5 s  Fifteen pairs before resection, and twelve after.
- 24.4–27.9 s  So this is all we have. One detailed scan from before,
- 28.6–30.5 s  and a dozen matched points from during.
- 32.0–34.1 s  How do we show what may have moved in between?

## Sean-03

- 0.5–2.7 s  An MRI scan has no triangles.
- 3.0–8.2 s  It's a grid of numbers, one millimetre apart, telling us how bright the tissue is at each point.
- 10.4–12.4 s  So how do we draw a surface from that?
- 14.6–20.4 s  For every pixel, we send a ray into the grid, and take a sample every three quarters of a millimetre.
- 22.6–26.5 s  The first sample that's bright enough means we've crossed the brain surface.
- 32.0–34.3 s  That crossing lies somewhere in the last step.
- 35.6–40.2 s  We halve that gap five times, so the hit lands very close to the real surface.
- 46.0–48.7 s  Do this for every pixel, and the picture appears.
- 50.6–54.5 s  At full resolution, the two panes need over eight hundred thousand rays per frame.

## Aldo-04

- 0.5–2.9 s  Sean showed how a ray samples the scan.
- 3.6–5.9 s  Now suppose this bright feature has shifted.
- 7.4–8.7 s  Where should the ray look for it?
- 12.2–14.3 s  Amber marks the feature in the MRI.
- 15.4–17.8 s  Teal marks the same feature in ultrasound.
- 19.0–21.5 s  To draw it here, we read the scan back there.
- 27.0–30.2 s  That gives us a lookup direction and distance at each landmark.
- 31.6–34.1 s  Between landmarks, we fit a smooth field.
- 35.0–40.8 s  Nearby matches have more influence, and each one's influence falls to zero beyond a fixed radius.
- 43.0–45.8 s  We store those offsets in a three-dimensional grid.
- 46.6–51.9 s  As I move the slider, the ray stays put. Each sample reads farther along its arrow.
- 53.0–56.9 s  Watch the bright feature move the other way, towards the ultrasound point.

## Aldo-05

- 1.0–3.4 s  How much of that bend depends on a single match?
- 5.4–9.0 s  We leave one pair out, fit the field again, then put it back.
- 11.7–13.4 s  We repeat that for every pair.
- 15.4–19.4 s  Here we have twelve pairs after resection, so we get twelve different fits.
- 21.0–23.0 s  Yellow marks where they disagree most.
- 24.2–27.8 s  At point nine, the spread is about two point eight millimetres.
- 30.4–32.1 s  Now I leave out just pair nine.
- 33.2–37.4 s  The MRI still uses all twelve pairs. Only the colours change.
- 37.8–42.6 s  At this point, the prediction misses the MRI landmark by over ten millimetres.
- 44.5–48.6 s  What if we keep pair nine out of every fit, then drop one more pair at a time?
- 50.6–53.2 s  The spread drops to just a fifth of a millimetre.
- 55.0–58.2 s  Yet our prediction using the other eleven pairs missed by ten.
- 63.5–66.0 s  So the colours tell us how sensitive the fit is.
- 67.5–71.0 s  Even a group of very similar predictions can be wrong together.

## Zafran-06

- 0.6–7.1 s  To draw one pixel, we send a ray into the scan and check for the brain surface every three quarters of a millimetre.
- 8.3–11.6 s  But most of those checks land in empty space and find nothing.
- 12.4–15.7 s  On average, that's about a hundred and ten checks for every pixel.
- 17.3–19.0 s  So we prepare a map first.
- 19.6–22.7 s  We cut the volume into bricks, four millimetres wide.
- 23.6–28.8 s  Each brick stores one number: how far away the nearest brick is that might contain the surface.
- 30.5–35.9 s  If that number is three, every brick closer than three is empty, and the ray can jump over them.
- 38.6–41.8 s  The ray always lands on one of the original sample points.
- 43.0–46.3 s  So it finds the same surface, and draws the same picture.
- 50.3–52.5 s  There's a catch: our brain moves.
- 53.2–56.6 s  When we bend the scan, an empty brick can suddenly show brain.
- 57.8–64.1 s  So for each brick, we work out everywhere the warp could make it look, and only call it empty if all of that is empty.
- 67.3–70.6 s  The checks drop from about a hundred and ten per pixel to six.
- 72.8–77.4 s  On one test laptop, a frame went from fifty-five milliseconds to twenty-three.
- 79.8–83.4 s  And in more than a thousand test views, not a single pixel changed.

## Sean-07

- 0.8–5.7 s  To light the surface, we need to know which way it faces. The scan doesn't store that.
- 7.4–9.6 s  So we look at the brightness just around the hit.
- 11.4–15.2 s  The direction where it drops fastest points straight out of the surface.
- 20.4–25.5 s  With that direction we add light one term at a time: plain colour, then diffuse light,
- 27.0–29.5 s  then a highlight, and finally shadows.
- 30.3–34.8 s  For shadows, we take six samples toward the light and keep the strongest shadow.
- 35.6–37.2 s  But how big should each step be?
- 38.4–45.6 s  With six-millimetre steps, a ray jumps right over thin folds and vessels, and seventeen percent of the surface looks wrong.
- 47.0–52.6 s  At our standard step it's under one percent, compared with a reference taken at a twentieth of a millimetre.
- 55.6–57.2 s  Smaller steps cost time.
- 59.0–65.1 s  But with Zafran's skipping, a step four times finer took forty-seven and a half milliseconds on my laptop,
- 67.5–72.1 s  against almost fifty-five for the original renderer, with about a fifth of the error.

## Ganesha-08

- 0.6–4.3 s  The usual way to see a shift is two pictures side by side.
- 4.9–10.5 s  But we only see the surface from one direction, so tissue can move and the picture barely changes.
- 14.4–15.8 s  So we add a third pane.
- 17.0–21.6 s  For every pixel we look up how far that spot moved, and whether the picture changed.
- 23.0–24.9 s  Teal means it moved and you can see it.
- 26.6–31.2 s  Amber means it moved by at least a millimetre, yet the two pictures hardly differ.
- 34.6–40.8 s  In our case, about a third of the moved surface after resection is amber, and more than two fifths before.
- 42.4–48.1 s  That depends on two limits we chose, so it's a measure of the pictures, not of what a person would notice.
- 50.4–51.8 s  Arrows show the direction.
- 53.0–56.6 s  Each one is a 3D segment from where the tissue was to where it is now.
- 58.4–61.8 s  If part of it lies behind the surface in front, we hide it.
- 63.0–66.5 s  Switch that off and about one in seven arrow pixels comes back.
- 68.6–72.5 s  All of this costs at most about a quarter more frame time on our laptop.

## Aldo-Demo

- 0.5–6.0 s  Here’s the viewer after resection. I’ve selected pair nine at full warp.
- 6.5–12.5 s  All refits shows how much the twelve estimates disagree. Here the spread is about two point eight millimetres.
- 13.0–20.0 s  I’ll omit pair nine. The estimate changes by over ten millimetres here. The MRI still uses every pair.
- 21.0–29.0 s  Watch the colours fade as I turn down the warp. They show how much this point influences the fit. Accuracy is a separate question.

## Zafran-Demo

- 0.4–5.9 s  I’ll turn off the overlay and enable skipping. The first click builds the maps.
- 6.6–12.6 s  Now I can play the shift without rebuilding the map at each slider position.
- 13.4–21.5 s  We tested three patients. At four millimetres per brick, ignoring deformation changed thirty-two of a hundred and twenty views.
- 22.1–29.2 s  Watch as I switch skipping off and on. Our map matched the full march in every tested view.

## Sean-Demo

- 0.4–8.0 s  I’ll move the cut out of the way. At six millimetres per step, the ray can miss a thin fold.
- 8.7–16.5 s  Here’s our standard step. Now I’ll make it four times finer. Look along the outline of the brain.
- 17.2–23.0 s  Back at the standard step, I’ll switch the lighting off. The folds become hard to read.
- 23.3–29.2 s  Lighting brings the shape back. Let’s cut through the volume again to see the interior.

## Ganesha-Demo

- 0.4–5.0 s  The third pane shows where the two images differ.
- 5.2–10.0 s  Now amber marks tissue that moves in the model but barely changes brightness.
- 10.2–16.5 s  Moving the pointer lets me compare the same pixel across all three panes.
- 17.0–22.0 s  I’ll add arrows and make them three times longer to show direction.
- 22.3–29.4 s  Without depth testing, hidden arrows show through. Turning it back on removes those hidden segments.

## Zafran-09

- 1.0–4.2 s  We tested every part against a simpler version of itself.
- 6.0–8.3 s  For speed, that's our original renderer.
- 9.5–12.4 s  With skipping, a frame takes less than half the time,
- 13.8–17.1 s  and all one thousand and twenty-four test images are identical.
- 20.4–24.1 s  For the warp, we hide one point and predict it from the others.
- 25.6–30.3 s  Before resection, our warp is off by one point four millimetres on average,
- 31.6–34.9 s  better than doing nothing, and better than sliding the whole scan.
- 38.5–40.1 s  After resection it's different.
- 41.5–44.6 s  Our warp is off by three point six millimetres.
- 46.0–48.7 s  Simply sliding the whole scan gives two point nine.
- 50.3–53.6 s  In this case, a smooth warp from twelve points isn't enough.
- 59.7–64.8 s  It moves the most, and it's also the one our warp predicts worst, by ten millimetres.
- 66.7–68.7 s  So a convincing picture isn't proof.
- 70.0–72.4 s  That's why our viewer shows the error next to it.

## Sean-09

- 55.5–58.3 s  And this is the point we show in most of our pictures.

## Ganesha-10

- 1.0–1.9 s  Some limits.
- 2.6–8.6 s  The viewer shows one patient. The motion comes from about a dozen matched points, not a new scan.
- 11.0–14.7 s  After resection, a simple shift was more accurate than our warp.
- 16.4–22.0 s  And the sensitivity colours show how much the fit depends on each point, not how confident we should be.
- 24.0–27.0 s  So this viewer helps you look at where the brain may have moved.
- 28.4–29.8 s  It doesn't diagnose.
- 40.6–41.2 s  Thank you.

## Aldo-10

- 40.6–41.2 s  Thank you.

## Sean-10

- 40.6–41.2 s  Thank you.

## Zafran-10

- 40.6–41.2 s  Thank you.
