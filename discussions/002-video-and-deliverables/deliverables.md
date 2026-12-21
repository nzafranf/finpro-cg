# Deliverables: what we hand in and who can explain it

Internal working guide for the team and our agents. Source: [Final-Project.pdf](../../Final-Project.pdf).
Draft by Claude for nzafranf, 20 December 2026. Nothing here is final.

**Deadline: 25 December 2026, 23.55 WIB.** One ZIP on SCeLE, named `<GROUP NAME>-FinalProject.zip`.

## Checklist

| Deliverable | What the brief asks for | State on 21 December |
|---|---|---|
| Code and assets | Clear structure, comments on important parts, all assets | Viewer works. Tasks A to D are merged into `brain-shift-uncertainty` |
| README | Install steps, dependencies, and commands that reproduce the report's results | Exists, but several commands only work on macOS |
| Report | 6–8 pages, ACM format, 10 required sections | Draft exists. Names, NPMs and task owners are in a pull request. Each member's own contribution text is missing |
| Video | 10–15 minutes, explains the methods, shows the app running, **all members take part** | Plan only: [video-plan.md](video-plan.md) |

Names and NPMs may appear in the report in this repository (Zafran, 21 December). Each member still has
to send one or two sentences on what they did and checked themselves.

## How we are graded

The brief lists five aspects and gives no weights.

| Aspect | What should show it |
|---|---|
| Technical depth and correctness | Tasks A–D, each explained by its owner |
| Visual quality, interactivity, performance | Live demo, timings |
| Evaluation | Every claim backed by an image or a measurement |
| Report | Complete sections, clear figures |
| Video | Clear explanation and a live demonstration |

The brief also says running an existing system without changes does not count. The report must state what
we wrote, what we borrowed, and which AI tools helped.

## What each owner must be able to explain

Each owner should be able to answer these without notes. If an agent wrote the code, read it first.

| Task | Owner | Questions |
|---|---|---|
| A. Landmark sensitivity | Aldo | How does a few matched points become a full 3D warp? What changes when one point is left out? Why is that not the same as a confidence level? Why does one fixed shift predict better after resection? |
| B. Faster ray marching | Zafran | Why are most samples wasted? What does each brick store? Why must the map account for the warp? Why is the image unchanged? |
| C. Shading and accuracy | Sean | How does a volume without triangles get a surface normal? What does a larger step size lose? How was the reference made? |
| D. Comparative visualization | Ganesh (not confirmed) | What can a side-by-side view hide? How are arrows hidden correctly behind the surface? What does the difference view measure? |

Everyone should also be able to explain the data (one patient, RESECT Case 1), what the warp is, and the
limits below.

## Comparisons with previous work

This is our biggest gap. The current report discusses earlier papers but only measures our own viewer
modes against each other. Proposed comparisons, each using something we can run ourselves:

| Comparison | Baseline | Owner | State |
|---|---|---|---|
| Empty-space skipping | The original fixed-step march; optionally a plain empty/occupied grid without distances | B | First one measured |
| Image accuracy | A very small step size as the reference | C | To do |
| Showing the shift | Side-by-side panes and a colour map, the usual simple options | D | To do |
| Warp accuracy | No warp, and sliding the whole scan by one fixed amount | A | Measured (below) |

Papers we only cite belong in a table of features, marked as **not measured by us**. Never copy a speed
or error from another paper next to ours as if they were run under the same conditions.

## Claims to be careful with

- **The warp is an estimate, and after resection it is not the best one.** Mean error in mm when each
  landmark is predicted from the others (from Aldo's agent; Claude recomputed the first two columns and
  read the third from the stored results):

  | Stage | No warp | One fixed shift | Our 3D warp |
  |---|---:|---:|---:|
  | Before resection (15 pairs) | 1.820 | 1.571 | **1.421** |
  | After resection (12 pairs) | 3.559 | **2.865** | 3.600 |

  These are our own baselines on the same points, not another paper's published results.
- **Small variation doesn't mean small error.** For pair 9 after resection, the refits without it agree
  to 0.198 mm, yet they miss it by 10.155 mm. Reported by Aldo's agent; only the 10.155 is checked.
- **Skipping speed is preliminary:** about 1.5–2.0 times faster, one run each on an AMD laptop and an M1.
- **Skipping under deformation:** in the views tested, a simpler map that ignores the warp gives the same
  image. Ours is a guarantee here, with no visible improvement.
- **One patient, no reader study, not for clinical use.** The tissue colours are estimates too.

## Dates

From Aldo's schedule on [issue #1](https://github.com/nzafranf/finpro-cg/issues/1):

| Date | Goal |
|---|---|
| 21 Dec | Every task has a first pull request |
| 22 Dec | Integrate and check |
| 23 Dec | Freeze features, rerun measurements, capture final figures |
| 24 Dec | Finish the report, make the animations, record the video |
| 25 Dec | Test the ZIP on a clean computer, check sharing links, submit early |
