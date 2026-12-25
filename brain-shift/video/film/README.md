# The final video, made with HyperFrames

Built by Claude for Sean on 23 December 2026, after the team asked for a video that looks less like slides
(Aldo's request: HyperFrames). The parts, timings, speakers and numbers follow the approved scripts in
`discussions/002-video-and-deliverables/`. Every frame of the brain comes from the real viewer.

**Length:** 12:45, 1920×1080, 30 fps, eleven parts. **Voice-over:** not yet recorded. The film is silent
until each member's file is added (see below).

| # | Part | Length | Speaker | Picture |
|---|---|---:|---|---|
| 1 | Brain shift (opening) | 0:30 | Aldo | Viewer: the warp playing, title, team |
| 2 | Problem and data | 1:00 | Ganesha | Viewer, matched MRI / warped / ultrasound planes |
| 3 | Drawing a volume | 1:00 | Sean | Manim S1 |
| 4 | Warping it | 1:00 | Aldo | Diagram drawn in HyperFrames (S2) |
| 5 | How much does one point matter? | 1:15 | Aldo | Diagram (S3), viewer All refits / Omit pair 9, chart |
| 6 | Skipping empty space | 1:30 | Zafran | Manim S4, viewer off/on, samples per pixel |
| 7 | Light and accuracy | 1:15 | Sean | Manim S5, shading, step errors, Ray step, timing |
| 8 | Seeing the difference | 1:15 | Ganesha | Viewer: hidden motion, difference, arrows |
| 9 | Live demo | 2:00 | All, 30 s each | **Screen recording still to be made** (placeholder) |
| 10 | Results | 1:15 | Zafran, Sean | Speed, held-out errors, per-point chart |
| 11 | Limits and thanks | 0:45 | Ganesha, then all | Viewer, credits |

## Data on screen

`gen.py` reads `sensitivity-results.json` for the landmark numbers (Tables 1 and 2) and holds the rest in
`DATA` with its source: `accuracy.json` (step errors, samples per pixel), `accuracy-times.json` (final run,
#38), `skipping.json` (1,024 views), `compare.json` (43% / 32%). Diagrams in parts 4 and 5 are marked
"Diagram, not patient data".

## How to rebuild

```
cd brain-shift/video/film
node capture_film.mjs > capture.log      # viewer footage at 15 fps (about 80 min in software rendering)
# Manim: render video/anim/shots.py S1a-S1d, S5 and skipping.py S4a-S4d with Text.set_default(font='Outfit')
#        into manim/ (S1 joined as 03-S1.mp4)
npx hyperframes init finpro --skip-skills    # then put gsap.min.js (3.15) in finpro/assets/
python3 prepare.py && python3 encode_done.py # footage, stills, difference maps, heat maps
python3 gen.py                               # finpro/compositions/*.html and one project per part in parts/
./render_part.sh p01 p02 ... p11             # renders/pNN.mp4
python3 assemble.py                          # final/Brain-Shift-Final-Project.mp4, with voice/ if present
```

Part 7 also uses the 30 fps frames from `capture_video.mjs` (`p7-*` shots, #34).

## Voice-over files

One file per part in `voice/`, named by part number first: `01-opening-aldo.wav`, `03-drawing-a-volume-sean.wav`,
… Any format works. A part with two speakers (10) or four (9) can have several files, `10a-…`, `10b-…`; they
play one after another. A voice longer than its part is reported by `assemble.py`.

### Part 1, opening (Aldo, 30 s, about 65 words). New

> During brain surgery, the brain moves. Once the skull is open and tissue is removed, it can shift by
> several millimetres, so the detailed MRI made before surgery goes out of date. We built a WebGL2 viewer that
> shows where that scan may have moved, using one patient from the public RESECT dataset. I'm Aldo, and with
> Zafran, Sean and Ganesha, here's how it works.

### Part 11, limits (Ganesha, then everyone, 45 s, about 85 words). New

> Some limits. We used one patient, and the movement you see is an estimate from about a dozen matched points,
> not a new scan. After resection, a simple shift was more accurate than our warp. And the sensitivity colours
> show how much the fit depends on each point, not how confident we should be. So this viewer helps you look at
> where the brain may have moved. It doesn't diagnose.
>
> *All:* Thank you.

## Part 9, the live demo (one screen recording, 2:00)

Open `brain-shift/index.html` in Chrome, press F11, click the window, then Win + Alt + R. Speak your own 30 s.

| Time | Who | Do |
|---|---|---|
| 0:00–0:30 | Zafran | Drag to orbit, set Cut (mm), press **Play shift**. Tick and untick **Skip empty space** |
| 0:30–1:00 | Aldo | Bands: **Landmark sensitivity**. US after resection, pair 9. **All refits**, then **Omit selected pair**, drag Warp to 0 |
| 1:00–1:30 | Sean | **Surface shading**: Unlit → Diffuse only → No shadows → Full. **Ray step**: 6 mm → 0.1875 mm |
| 1:30–2:00 | Ganesha | **Compare**: Hidden motion, then Image difference. Tick **Displacement arrows**, toggle **Hide behind surface** |

Save it as `demo.mp4` in `finpro/assets/footage/`, run `gen.py` and render part 9 again.
