# Brag Plan: Brain shift

Run: `/brag --full --tone polished --duration 660`, 21 December 2026. Format: a SIGGRAPH-style paper video
for the CSCE604029 final project. The brief asks for 10–15 minutes, so `--duration 660` (11 min) is
the reason this plan runs past brag's usual 15–25 s. The
phone mock-up first asked for was dropped on 21 December: the video stays a paper video.

## Step 1 rubric

1. **What is the app?** A WebGL2 viewer that renders a surgical MRI as if the brain had shifted, by bending
   where each ray reads the scan, using only the landmarks matched between the MRI and intraoperative
   ultrasound of RESECT Case 1.
2. **Most impressive claim.** "We don't move the brain. We bend where each ray looks it up." And the honest
   one: 32–43% of moved surface pixels change the picture by less than 8 levels.
3. **Visual hook.** The cutaway: grey MRI section against the pink cortex, the section sliding as the warp plays.
4. **Actual UI to show.** The viewer page itself (`index.html`): Matched slices / 3D cutaway, Play shift,
   Warp slider, overlays, Compare menu.
5. **Shortest satisfying video.** Not a brag short: the brief needs 10–15 min with methods and a demo.
6. **Tone.** Preset `polished`; direction "SIGGRAPH technical paper video": quiet, exact, the pictures
   carry it, short labels above panes, nothing that looks like a slide.
7. **Audio.** Music only under the title and the closing card. Everything between is left for the four
   members' own voice-over (the brief requires every member to take part), so no bed under it.
8. **Share caption.** See share-copy.txt.
9. **User flow.** Open the page → 3D cutaway → Play shift (warp 0→100%) → switch an overlay or the
   Compare pane → turn the camera.

## What is this app?
An interactive viewer that shows how a brain may have shifted during surgery, drawn from one detailed
MRI and a dozen matched points, with four extensions: landmark sensitivity, empty-space skipping, shading
and step accuracy, and comparison views.

## The angle
A paper video, not an ad. The same restraint as the NeRF video the lecturer gave as the example: the
renders are the content, labels are small and above the panes, the camera never stops moving, and every
claim on screen is a number from the project's own result files.

## Hook (first 2–3 seconds)
No text. A full-frame cutaway, the section sliding as the shift plays. The title arrives over it at 4 s.

## Key moments
- The warp: one sample reads the scan somewhere else, then every sample does, and the picture bends.
- The ray: dots every 0.75 mm, the first one inside the surface, the last step halved five times.
- 110 → 6 samples per pixel with the same picture.
- The hidden-motion pane: amber where tissue moved but the picture barely changed.
- The viewer page running: Play shift, then the Compare pane.

## Outro
The cutaway turning slowly, the four limits one at a time, then the title and the four names.

## User flow worth showing
Page opens → 3D cutaway → Play shift → Compare: Hidden motion with arrows.

## Tone
- Preset: polished
- Creative direction: SIGGRAPH technical paper video, after the NeRF video
- Interpretation: long holds on moving renders, one idea at a time, titles land and stay still, few
  transitions and each caused by something on screen.

## Format: landscape — 1920x1080, 30 fps
## Duration: 660 s

## Visual identity (from style.css)
- Background: `#080d13` (`--page`); panels `#111922`; hairlines `#27333f`
- Accent: `#6aead5` (`--aqua`), with amber `#ffb033` for "before" (the viewer's own pairing)
- Text: `#e9f0f6` (`--ink`), quiet `#a5b3c1` (`--low`)
- Display and body: the page uses the system UI face; Roboto is the bundled nearest. Mono labels: IBM Plex
  Mono, for the page's `ui-monospace` tags.
- Strongest visual element: the cutaway render and the paired panes with a label above each.

## Share copy (draft)
Rendering brain shift from twelve matched points: a WebGL2 cutaway of RESECT Case 1 that bends where
each ray reads the scan.

## Audio direction
- Role: intentional silence under the narrated body; a short bed under title and close.
- Music: `happy-beats-business-moves-vol-11-by-ende-dot-app.mp3` (114.8 BPM), credited in the end card.
- Music treatment: 0–12 s at low level, fade out by 12 s; returns for the last 8 s, fades to silence.
- Music cue guidance: preset read (`cues/...vol-11...music-cues.md`). Strong cue 3.70 s near the title
  landing at 4 s; title words may snap to 3.70. Nothing else is beat-locked: the body is narrated.
- Audio-reactive treatment: none. The renders move on their own; a pulsing title would read as generated.
- SFX posture: none in the narrated body. One soft impact under the title landing at most.
- Restraint rule: nothing may sit under a member's voice.

## Storyboard
Speaker names, as the brief wants every member on screen, sit small at the lower left.

### Scene 1 — Hook and title — 12 s
Full-bleed cutaway (after resection, pair 9), the shift playing. 4 s: title, two lines, per-word blur-in;
8 s: four names and "Universitas Indonesia". At 11 s the frame pushes in and becomes scene 2.
Audio: bed fades in, one soft hit at the title. Transition: push-in → scene 2.

### Scene 2 — 01 Opening (Aldo) — 30 s
The same cutaway, still moving. Two lines arrive in turn, lower left: "The brain moves during surgery." /
"The scan made before it goes out of date." Kicker "01 · Opening" types in at the top left.
Transition: the frame narrows into the left pane of scene 3 (object becomes the world).

### Scene 3 — 02 Problem and data (Ganesha) — 60 s
Pre-op cutaway 10 s → the shift plays, label rolls "Preoperative MRI" → "Warped MRI · estimate" 12 s →
three panes slide in one by one, MRI / warped MRI / intraoperative ultrasound, for pairs 9, 3 and 6
(8 s each) with "pair 9 of 12 · 9.7 mm apart" below → back to 3D with the pair's rings, 12 s.
Sequential: the three panes arrive one by one, ~0.5 s apart, then hold.

### Scene 4 — 03 Drawing a volume (Sean) — 60 s
The ray diagram from one real slice: voxel grid; dots every 0.75 mm; the first inside; zoom into the last
step, five halvings with the interval width; one ray per pixel filling a column of pixels.

### Scene 5 — 04 Warping it (Aldo) — 60 s
The offset field as arrows on the slice; one sample p reads at p + D(p); every sample at once, 0→100%;
the ultrasound point reads the MRI where the expert marked it.

### Scene 6 — 05 Landmark sensitivity (Aldo) — 75 s
Pre-op | spread across 12 refits (20 s) → change when pair 9 is left out (18 s) → warp scrubbed to 0
(12 s) → two numbers count up: 0.20 mm spread, 10.15 mm miss (13 s) → 1.42 / 3.60 mm held-out (12 s).

### Scene 7 — 06 Skipping empty space (Zafran) — 90 s
The plain march with a sample counter; 4 mm bricks with their distances; the jumping ray landing on the
original dots; the warp-aware bricks (68 s). Then samples-per-pixel maps side by side (12 s) and three
numbers: 110 → 6 samples, 58 → 24 ms, 0 of 896 views changed (10 s).

### Scene 8 — 07 Light and accuracy (Sean) — 75 s
The normal from brightness (20 s); four panes Unlit → Diffuse → Diffuse and highlight → With shadows
arriving left to right (15 s); ray step 6 / 3 / 0.75 / reference with difference maps (20 s); the step
table, rows arriving one by one (20 s).

### Scene 9 — 08 Seeing the difference (Ganesha) — 75 s
Two panes with the warp playing; the hidden-motion pane; before vs after resection (43% / 32%); image
difference; arrows with the depth test off and on; everything together.

### Scene 10 — 09 The viewer running (all) — 60 s
The real page in Chrome, recorded frame by frame: 3D cutaway with Tissue estimates while Play shift runs
(24 s, with a slow push toward the panes), then Compare: Hidden motion with displacement arrows (16 s),
then back to the wide page (20 s). Labels name the control in use, above the page, not over it.
The team's own hand-driven live demo can replace or follow this scene.

### Scene 11 — 10 Results (Zafran and Sean) — 40 s
Before | after resection (10 s); four overlays in a row (12 s); the warp-accuracy table with the best
value per row in aqua (18 s), including that one fixed shift wins after resection.

### Scene 12 — 11 Limits and conclusion (Ganesha) — 23 s
The wide cutaway turning; four limits, one at a time (15 s). End card: title, four names, music credit (8 s).

**Music mood for this video:** quiet, only at the ends.
**Audio summary:** a short bed under the title, silence for eleven minutes of narration, the bed again under the names.
