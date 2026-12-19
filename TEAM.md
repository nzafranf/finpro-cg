# Team work split and agent workflow

Deadline: **Fri 25 Dec 2026, 23:55 WIB** (implementation + 6–8 page ACM report + 10–15 min video).
Feature freeze: **Tue 22 Dec, 22:00**. The plan and the "ladders" are in [PLAN.md](PLAN.md); this
file says who does what, and how we use AI agents without stepping on each other.

## Who owns what

Each person owns an area, directs agents in it, and is responsible for its correctness and
its numbers. The agents write code; people check it.

| | Area | Owns these files | Ladder rungs |
|---|---|---|---|
| **P1** (Fadil) | Engine, integration, scenes, footage | `src/main.cpp`, `src/core/`, `src/scene/`, `shaders/env.frag`, `shaders/ground.*`, `shaders/tonemap.frag`, `README.md` | Scenes, camera paths, video capture |
| **P2** | Geometry: grooming, shells, fins, LOD, hybrid | `src/fur/groom.*`, `shaders/strand_gen.comp`, `shaders/strand.vert`, `shaders/shell.*`, new `shaders/fin.*` | A2, A3 (guides + children), A4, **A5**, D (stretch) |
| **P3** | Shading, shadows, transparency | `shaders/hair_shading.glsl`, `shaders/shadow.glsl`, `shaders/strand.frag`, `shaders/mesh.frag`, new DOM/OIT shaders | B3, B4, (B5), C |
| **P4** | Reference, evaluation, report figures | `src/eval/`, `tools/`, `results/` scripts, `report/`, Manim scenes | Evaluation, all plots and tables |

**Shared contracts** (anyone can propose changes, but tell the group first and P1 merges them):
`shaders/common.glsl` (UBO/SSBO layouts), `src/fur/fur_params.hpp`, `src/fur/groom.hpp`, the
`FrameUBO` struct in `src/main.cpp`. A C++ struct and its GLSL twin always change in the same commit.

## Current state (19 Dec)

Working: animated Fox in an HDRI, shells, 120k strands, strand LOD, basic hybrid fade,
Kajiya–Kay + Scheuermann shading, sun shadow map, approximate fur self-shadowing, ground
shadow, stochastic strand coverage (MSAA sample mask), GPU timers + CSV, PNG/PFM capture, camera paths,
pbrt export, scene files + benchmark runner (5 scenes: Fox, pbrt bunny-fur, 3 Yuksel hair models).
Not tested yet: pbrt export end to end, `tools/eval/flip_eval.py`.
See the README screenshots for what it looks like now.

## Tasks

Each task lists what "done" means. Done always includes: builds with `build.bat`, renders
headlessly without GL errors, and a before/after image (or numbers) in the pull request.

### P2: geometry

| # | Task | Due | Done when |
|---|---|---|---|
| P2.1 | **Guide + child strands** (A3): ~2–5k guide strands grown on the mesh, children interpolated from the 3 nearest guides (store guide IDs + weights per root in a new SSBO or in `StrandRoot`) | Sun 20 | Same look as now at 120k; groom still follows the animation; dynamics can later move only the guides |
| P2.2 | **Grooming**: clumping (children pulled towards their guide near the tip), length map (short face/legs, long tail/ruff; paint by UV region or from a texture), curl/frizz noise | Mon 21 | Side-by-side screenshot clearly less uniform than now |
| P2.3 | **Fins** (A2) at silhouettes for shells mode | Mon 21 | Shells silhouette no longer shows layer gaps; ms cost logged |
| P2.4 | **Fix shell grid pattern** (jitter cells or use a tileable noise texture instead of a UV grid) | Mon 21 | No visible grid at default camera |
| P2.5 | **Hybrid tuning + measurements** (A5): transition range, keep fraction, width compensation | Tue 22 | With P4: FLIP vs distance and ms vs distance for shells / strands / hybrid |
| P2.6 | *(stretch, only after freeze if A–C are green)* Dynamics on guides: Verlet + PBD length → DFTL/XPBD, sphere/capsule collisions, wind | Wed 23 | Stretch error and stability plots (see research/03) |

### P3: shading, shadows, transparency

| # | Task | Due | Done when |
|---|---|---|---|
| P3.1 | **B3 Marschner (Karis 2016)** in `shadeMarschnerKaris`: R / TT / TRT, absorption from eumelanin | Sun 20 | Matches Karis' plots qualitatively; selectable in the UI; screenshot vs B2 |
| P3.2 | **Deep opacity maps** (Yuksel & Keyser 2008, 3–4 layers) replacing the fur bias + `furTransmittance` approximation | Mon 21 | Toggle DOM vs current approximation; ms logged; visible self-shadow detail |
| P3.3 | **Weighted blended OIT** (McGuire & Bavoil 2013) for strands, as an alternative to the current stochastic MSAA coverage in `strand.frag` | Mon 21 | Toggle stochastic coverage vs WBOIT; less noise on fine hair (Yuksel scenes, bunny) |
| P3.4 | **B4: port pbrt-v4 `HairBxDF`** (d'Eon M_p, Chiang logistic N_p) | Tue 22 | With P4: FLIP vs pbrt reference lower than B3 on the close-up |
| P3.5 | **Shading ablation** images + numbers for B1–B4 | Wed 23 | One figure + one table for the report |
| P3.6 | *(stretch)* B5 approximate multiple scattering | Wed 23 | Visible softening of light fur; FLIP change reported |

### P4: reference, evaluation, report

| # | Task | Due | Done when |
|---|---|---|---|
| P4.1 | ~~Build pbrt-v4~~ **Done (19 Dec):** CPU build on Kaggle (`tools/kaggle_pbrt/build_cpu`, 5 min); official bunny-fur renders. Kaggle's T4 containers have no OptiX runtime, so pbrt's GPU mode is impossible there: references are CPU renders | ✅ | `cg-fur-pbrt-build-cpu` kernel output holds the binary |
| P4.2 | **Validate our pbrt export**: pipeline built (`export_refs.py` → dataset → `push_refs.py` one Kaggle job per scene). HDRI orientation verified automatically (background error 0.07 vs ≥0.26 for flipped). Still to check: geometry overlay on the first finished references | Sun 20 | Side-by-sides from `flip_eval.py --batch` line up |
| P4.3 | ~~Make `flip_eval.py` work~~ **Done:** batch mode, FLIP over frame and fur mask, PSNR/SSIM, error maps, side-by-sides | ✅ | `metrics.csv/.md` per reference run |
| P4.4 | **Experiment scripts**: `tools/bench/run_bench.py` already runs the scenes / strand sweep / shell sweep / shading suites and writes timings + images. Add: plots from its `timings.csv`, FLIP vs reference per configuration, FLIP vs distance, a Blender EEVEE/Cycles baseline if time allows | Mon 21–Tue 22 | Every report figure comes from one command, listed in README |
| P4.5 | **Report skeleton** on Overleaf (ACM), Related Work + Method outline from `research/` | Sun 20 | Template compiles; section headings and figure placeholders in |
| P4.6 | **Plots, tables, Manim explainer scenes** for the video | Wed 23–Thu 24 | All figures generated from scripts, not by hand |

### P1: engine, integration, footage

| # | Task | Due | Done when |
|---|---|---|---|
| P1.1 | Merge PRs twice a day, keep `main` building | daily | `main` always builds and renders |
| P1.2 | Split the UI out of `main.cpp` into per-area panels (`ui_geometry.cpp`, `ui_shading.cpp`, ...) so P2/P3 don't conflict there | Sun 20 | Each owner edits only their panel file |
| P1.3 | Second animal + environment (Quaternius husky/wolf, Poly Haven forest/meadow) | Mon 21 | Hero shot in a second scene |
| P1.4 | Camera paths + 1080p60 frame dump → ffmpeg; verify recording works | Tue 22 | 10 s clip rendered from a saved path |
| P1.5 | Video script, storyboard, shot list; capture all footage | Wed 23–Thu 24 | Every shot in PLAN.md's storyboard exists |

## Daily rhythm

- **10:00 standup** (10 min, chat is fine): yesterday, today, blocked, any contract change.
- **13:00 and 21:00 merge windows**: open PRs before these; P1 merges.
- **End of day**: each person posts their best screenshot + numbers in the group chat.

## How we use agents

Each person runs their own coding agent (Claude Code or similar) in their own clone. Rules:

1. **One task = one branch = one PR.** Name branches `p2/guides`, `p3/marschner`, etc.
   Keep PRs small and merge them often; don't let a branch live more than a day.
2. **Give the agent a task brief** (template below). The repo's `CLAUDE.md` gives it the
   project rules automatically, so the brief only needs the task.
3. **Parallel agents on separate parts** of your own area are fine: use `git worktree` so
   each agent has its own folder, e.g. `git worktree add ../fur-dom p3/dom`.
4. **Use subagents for rote work**: finding equations in papers, writing plotting scripts,
   LaTeX tables, checking a formula against pbrt's source, summarising a paper.
5. **You review every diff.** Check the equations against the paper, look at the image, and
   check the timings. The agent saying "done" is not done.
6. **Never let an agent change the shared contracts** without telling the group first.
7. **Log AI use** for the report's required acknowledgement: one line per task in
   [docs/AI_LOG.md](docs/AI_LOG.md) (who, tool, what it did, what you checked).

### Task brief template

```text
Task: <ID and name, e.g. P3.1 B3 Marschner (Karis 2016)>
Goal: <one paragraph: what should exist when you're done>
Files you may change: <list>; do not change shared contracts (see CLAUDE.md)
References: <papers / research/0x.md sections / pbrt source files>
Done when:
- builds with build.bat, no GL errors in a headless render
- <task-specific check, e.g. selectable in UI as "B3", screenshot vs B2>
- before/after image in results/smoke_<task>/ and timings for the new pass
Report back: what you changed, what you verified, what you could not verify.
```

### Checks before opening a PR

```bat
build.bat
build\fur_app.exe --mode strands --size 960x540 --frames 30 --shot results\smoke_<task>\strands.png
build\fur_app.exe --mode shells  --size 960x540 --frames 30 --shot results\smoke_<task>\shells.png
```

Attach the images (and the GPU timings from the app's Timings panel or `results/timings.csv`)
to the PR. Shaders hot-reload with F5 while the app runs.
