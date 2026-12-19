# Fur Across Scales: project plan

**Due:** 25 Dec 2026, 23:55 WIB (SCeLE). **Today:** 19 Dec. **Team:** 4 people plus AI agents.
**Brief:** [Final-Project.pdf](Final-Project.pdf). **Background research:** [research/](research/) (5 reports with verified citations).

## The project in one paragraph

We build a real-time fur renderer that grows fur on **animated animals in natural environments** (a fox walking through a snowy forest, a wolf in a meadow at sunset). It renders the same groom three ways: **shells**, **strands**, and a **hybrid that blends smoothly from strands to shells with distance**. Every step of our improvement ladder (geometry, shading, shadows, LOD) is measured against a **path-traced reference of the exact same strands**, using FLIP image error and GPU milliseconds. Strand dynamics (fur reacting to motion and wind) is a stretch goal once the core works.

## Why this, and what's new (positioning against prior work)

- Games use shells (Acerola, Godot ShellFur, three.js demos) or strands (TressFX, Frostbite, Unreal Groom, Indiana Jones 2025). Nobody we found publishes **shell-fur error against a path tracer**, or a **direct shells vs strands vs hybrid comparison over distance**. Huang et al. (EGSR 2025) only compare strands with cards. → research/04
- Indiana Jones (2025) reports that strand fur on animals "wasn't a complete success": dogs still use cards, and their density volume can't follow bending bodies. That's exactly the problem a hybrid on skinned animals tackles. → research/04
- We found no published **cross-representation strand↔shell LOD blend for fur**. That's our technical contribution. (Claim it carefully: "we found no prior work", not "first ever".)
- We found no real-time medulla-aware fur shading paper. That's an optional extra, judged by eye only.

**Our contributions:**
1. A strand↔shell LOD driven by one groom.
2. A systematic quality/performance study against a path-traced reference.
3. Fur on skinned, animated animals in lit environments.
4. *(stretch)* Guide-hair dynamics.

## Platform

- **OpenGL 4.6 core, C++17, CMake.** Libraries: GLFW, glad, glm, Dear ImGui, cgltf (skinned glTF), stb_image (HDRI and textures), tinyexr (EXR output).
- **Why:** compute shaders and SSBOs, timer queries, MSAA/alpha-to-coverage and atomics all work on AMD, Intel and NVIDIA under Windows. Fadil's laptop has an **AMD Radeon iGPU**, so we can't use CUDA-only code in the real-time app.
- **Avoid:** Vulkan/DX12 (too much setup code), macOS (stuck at GL 4.1, no compute shaders).
- **Kaggle (tested today):**
  - Works: 2× Tesla T4, g++ 13, CMake 3.31, CUDA 13, C++ and CUDA compile and run.
  - Doesn't work: OpenGL/EGL. The container only exposes `compute,utility` driver capabilities, so no NVIDIA graphics driver; just Mesa running on the CPU.
  - So use Kaggle for **offline reference renders and batch jobs** (pbrt-v4 on CPU, or Blender Cycles on CUDA). It can't run the real-time app.
  - Smoke test: [tools/kaggle_smoke/](tools/kaggle_smoke/).

## The improvement ladders (each rung = one change, one measurement)

### A. Geometry / LOD (core)

| Rung | Technique | Measure |
|---|---|---|
| A1 | Shells, N = 8/16/32/64 (Lengyel et al. 2001) | ms vs N, silhouette failure at grazing angles |
| A2 | + fins at silhouettes | silhouette quality with/without, at equal ms |
| A3 | Strands: compute-generated, rooted by barycentric coordinates on skinned triangles, guide + child interpolation, drawn as camera-facing ribbons from storage buffers | ms and MB vs 10k…500k strands |
| A4 | Strand LOD: shuffled strand order, draw the first k, widen by √(N/k) | ms saved, popping (adjacent-frame PSNR) |
| A5 | **Hybrid: cross-fade strands → shells by distance from the same groom** (our contribution) | FLIP vs reference at near/mid/far, ms, transition smoothness |

### B. Shading (core): same inputs at every rung (melanin → σₐ, β_m, β_n, α = 2°, η = 1.55)

| Rung | Model |
|---|---|
| B1 | Kajiya–Kay 1989 |
| B2 | Scheuermann 2004 (two shifted lobes) |
| B3 | Karis 2016 real-time Marschner (R/TT/TRT) |
| B4 | GLSL port of pbrt-v4 `HairBxDF` (d'Eon M, Chiang logistic N, residual lobe), the closest match to the reference |
| B5 *(stretch)* | Approximate multiple scattering (dual-scattering-style Beer–Lambert) and/or a medulla lobe |

### C. Shadows and transparency (core)

- **Shadows:** none → shadow map → **deep opacity maps** (Yuksel & Keyser 2008, 3–4 layers).
- **Transparency:** opaque → MSAA + stochastic coverage (sample mask from sub-pixel width; done) → **weighted blended OIT** (McGuire & Bavoil 2013).
- Skip per-pixel linked lists unless there's spare time.
- Lighting: HDRI environment (prefiltered) plus one sun or key light that casts the shadows.

### D. Dynamics (stretch, only after Dec 22 if A–C are solid), on guide hairs only

- **Ladder:** static skinned → explicit Euler springs (shows the blow-up) → Verlet + PBD length constraints → **DFTL** (Müller 2012) or **XPBD** + global shape constraint → sphere/capsule collision + wind gusts.
- **Measure:**
  - stretch error over time;
  - XPBD vs PBD: does stiffness stay the same as iterations and dt change?
  - stability limit;
  - ms vs number of guide strands.
- → research/03

## Evaluation (what goes in Results)

1. **Reference.** Export our exact strands to pbrt-v4 `Shape "curve"` + `Material "hair"`, with the same camera, light and σₐ.
   - Render two references: direct-only and full path tracing (≥1024 spp), saved as linear EXR.
   - Run on Kaggle or a teammate's PC.
   - Also use pbrt-v4-scenes `bunny-fur/` as a standard test scene.
2. **Metrics:** mean FLIP (LDR and HDR) on a fur mask plus FLIP error maps, PSNR/SSIM, GPU ms per pass from timer queries, memory.
   - Tool: `pip install flip-evaluator`. Check the package name; NVlabs/flip is the source.
3. **Experiments:**
   - ms vs shell count / strand count;
   - FLIP vs ms (one point per rung);
   - FLIP vs camera distance for shells / strands / hybrid;
   - shading-model ablation images plus FLIP;
   - per-pass frame-time breakdown, formatted like the Indiana Jones table;
   - *(D)* stretch and stability plots.
4. **Reproducibility:**
   - scripted camera paths;
   - every figure generated by one command listed in the README;
   - results saved under `results/<experiment>/` with the config used.

### Benchmark suite (runs with `tools/bench/run_bench.py`; see README "Benchmarks")

Public scenes, so our numbers can be set against other papers' and reproduced:

| Scene | Strands | Why |
|---|---|---|
| Fox (Khronos), walking | 10k–500k generated | Animated fur on a skinned body: our main case; shells / strands / hybrid |
| pbrt-v4 `bunny-fur` | as published, converted | Standard pbrt fur scene: same camera and HDRI as the official reference |
| Yuksel straight / wavy / curly | 50k each | Hair models used across the hair-rendering literature; long fibres, no body |
| *(next)* Blender Studio Rex / Autumn | studio grooms | "Movie character" shots with real production fur (bpy export needed) |

What each scene is compared against:
- **Ground truth:** pbrt-v4 path tracing of the same strands (`Material "hair"`, Chiang 2016).
- **Classic baselines:** shells (Lengyel 2001), Kajiya–Kay (1989), Scheuermann (2004).
- **Current real-time methods:** Karis 2016 Marschner (Unreal), deep opacity maps (Yuksel & Keyser 2008),
  weighted blended OIT (McGuire & Bavoil 2013), our hybrid LOD.
- **Optional external system:** Blender EEVEE (real-time) and Cycles (path traced) on the same grooms.

Suites: `scenes` (gallery + per-pass table), `strands` (ms vs strand count), `shells` (ms vs shell
count), `shading` (B1–B4 ablation). Add FLIP-vs-reference once P4.2–P4.3 work.

## Scenes and assets (all legally usable; credit them in the report and README)

- **Hero:** Khronos glTF **Fox**: rigged with Survey/Walk/Run clips, the easiest starting point.
  - Credit: "PixelMannen (CC0); rig/anim tomkranis (CC-BY 4.0); glTF AsoboStudio & scurest (CC-BY 4.0)".
- **More animals:** Quaternius Husky / Wolf / Fox (CC0, animated); Sketchfab Shiba Inu by quander (CC-BY 4.0).
- **"Movie character" shot:** Blender Studio open-movie characters with real fur grooms:
  - **Rex** (Sprite Fright) and **Autumn** (Spring) are CC-BY 4.0 and free.
  - Franck the sheep, Big Buck Bunny, Rinky and Koro need a Blender Studio subscription.
  - The grooms are legacy particle hair: export them with a bpy script. Stretch goal.
- **Don't** use fan models of Pixar/Disney/DreamWorks characters. The uploader can't license the character, and many are ripped game assets.
- **Environments (Poly Haven, CC0):**
  - HDRIs: snowy_forest_path_01, forest_slope, meadow_2, rosendal_park_sunset, studio_small_09 (turntable).
  - Ground textures and props (fir_tree_01, boulder_01, fern_02) from Poly Haven; Quaternius Stylized Nature MegaKit.
- → research/05

## Team split (each person directs agents on their area; people own correctness and measurements)

| Member | Area | Also owns |
|---|---|---|
| **P1** | Engine core: GLFW/ImGui app, glTF skinning in compute, HDRI/environment, camera paths, frame dump | Integration, demo build, README |
| **P2** | Geometry: shells + fins, strand generation, guides/children, LOD, **hybrid blend** | Geometry/LOD experiments |
| **P3** | Shading + lighting: B1–B5, deep opacity maps, OIT | Shading ablation |
| **P4** | Reference + evaluation: strand exporter → pbrt-v4 (and Kaggle runs), FLIP/timing harness, plots, LaTeX tables | Manim scenes, report figures |
| Stretch | Dynamics (D) goes to whoever finishes first, likely P2 or P4 | |

**Agree on these on day 1** so agents can work in parallel:
- `Groom` SSBO layout: root triangle ID + barycentric coordinates, segments, per-strand random seed, guide ID + weights.
- Shading inputs struct.
- Scene/config JSON format.
- Timer-query naming.
- The `.hair` / pbrt export format.

## Schedule

| Date | Goal (end of day) |
|---|---|
| **Sat 19** | Repo plus agreed interfaces. P1: window + Fox skinned on screen. P2: shells on Fox. P3: Kajiya-Kay on test strands. P4: pbrt-v4 builds and renders `bunny-fur`. ACM template on Overleaf. |
| **Sun 20** | Strands on the animated Fox. Marschner (B3). Shadow map. Strand exporter → first matching pbrt render. FLIP harness runs. |
| **Mon 21** | Deep opacity maps + OIT. B4 port. Strand LOD. HDRI + environment scene. First full metrics run. Video script draft. |
| **Tue 22** | Hybrid blend (A5). Second animal + scene. **Feature freeze 22:00.** Start dynamics only if A–C are green. |
| **Wed 23** | Run all experiments. Capture all footage via camera paths (1080p60 frame dumps). Write the report: Method + Results. |
| **Thu 24** | Edit the video (voiceover + Manim + footage). Finish the report. README reproducibility check on a clean machine. |
| **Fri 25** | Buffer only. Zip `<GROUP>-FinalProject.zip`, upload the video to Drive, test the link in incognito, submit by evening (not 23:50). |

## Video (10–15 min; every member speaks their section)

Structure:
1. Hook: the fox in snow, final quality (30 s).
2. The problem: why fur is hard (millions of thin, semi-transparent fibers).
3. Shells → strands → hybrid, built up one step at a time in the style of Acerola's video.
4. How light scatters in a hair fiber: a Manim cross-section animating R, TT, TRT. We found no 3Blue1Brown-style explainer of this, so it's an open niche.
5. Shadows / OIT.
6. Evaluation: split-screen wipe between real-time and path-traced, a FLIP heat map, plots.
7. Live demo with UI toggles.
8. Limitations.

Production:
- Record from scripted camera paths, not by hand.
- Record the voiceover separately.
- Edit in DaVinci Resolve.
- Use one palette per method across the video and the report figures.

## Report (ACM `acmtog`/`sigconf`, 6–8 pages) → sections required by the brief

- Intro + Related Work: from research/01–04 (citations already verified).
- Method: equations for Marschner/Chiang M and N terms, deep opacity maps, WBOIT, the hybrid blend.
- Implementation: list our code vs libraries and assets.
- Results: the experiments above.
- Discussion.
- Per-member contributions.
- **AI-tool disclosure:** the brief requires acknowledging external help. Name the AI tools and what they were used for.

## Risks and fallbacks

| Risk | Fallback |
|---|---|
| Strand count too slow on iGPUs | Benchmark on the strongest team GPU, report hardware, LOD |
| B4 port wrong | B3 is the main physically based rung; B4 gets validated against pbrt on one close-up |
| Reference mismatch (shadows, tonemapping) | Compare direct-only first; same linear EXR → same tonemap |
| Hybrid blend has visible density/colour shift | Report it honestly with adjacent-frame PSNR; it's still a valid finding |
| Skinned rooting bugs | Static Fox pose first, animation second |
| Running out of time | Dynamics and the Blender character are cut first; A1–A4, B1–B3, C and the evaluation are the minimum submission |
