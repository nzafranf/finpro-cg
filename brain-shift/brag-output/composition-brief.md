# Hyperframes Composition Brief: Brain shift

## Objective
A SIGGRAPH-style paper video for the brain-shift final project, made with the brag full workflow.

## Output
- Composition directory: `brag-output/composition/`
- Rendered video: `brag-output/brag.mp4`
- Format: landscape — 1920x1080, 30 fps
- Duration: 660 s (explicit `--duration`: the course brief asks for 10–15 minutes)

## Source Material
- Project root: `brain-shift/`
- Primary files read: `index.html`, `style.css`, `README.md`, `report.tex`, `compare.json`, `accuracy.json`,
  `accuracy-times.json`, `skipping.json`, `sensitivity-results.json`, `resect-case1.js`
- Product name: Brain shift (viewer title), paper title "Rendering Brain Shift from Sparse Landmarks"
- Key UI to recreate: the viewer page itself, recorded in Chrome at laptop size (`video/capture_ui.mjs`)
- Every render pane: frames from the viewer (`video/capture_video.mjs`); method diagrams drawn from one
  slice of the data (`video/diagrams.py`)
- Copy that must appear verbatim: "Preoperative MRI", "Warped MRI · estimate", "Play shift",
  "Hidden motion", "Image difference"

## Creative Direction
- Tone preset: polished. Direction: SIGGRAPH technical paper video, after the NeRF video.
- Angle, hook and outro: see brag-plan.md.
- Avoid: slide layouts (titles centred over bullet lists), every element fading up, breathing or pulsing
  loops, generic language, invented numbers.

## Visual Identity
- Ground `#080d13`, panel `#111922`, hairline `#27333f`, ink `#e9f0f6`, quiet `#a5b3c1`, aqua `#6aead5`,
  amber `#ffb033`
- Display/body: Roboto (nearest bundled to the page's system UI face). Mono: IBM Plex Mono.
- Labels sit above panes in 26–30 px Roboto; numbers in IBM Plex Mono.

## Storyboard
brag-plan.md is the contract. Scene slots (seconds): 12, 30, 60, 60, 60, 75, 90, 75, 75, 60, 40, 23.

## Audio
- Role: intentional silence under the narrated body; bed under title and end card only.
- Music: `assets/music/happy-beats-business-moves-vol-11-by-ende-dot-app.mp3`, 0–12 s and the last 8 s.
- Music cue guidance: strong cue 3.70 s in the preset; the title may land on it.
- Audio-reactive treatment: none (documented choice).
- SFX: none in the body.

## Hyperframes Instructions
As in the brag step-3 reference. Media are pre-encoded MP4 clips in `assets/clips/` (muted footage).
Keep claims to the numbers in the source files. Run `check` before render.
