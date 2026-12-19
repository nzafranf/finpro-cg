# Fur Across Scales

Real-time fur on animated animals: shells, strands and a strand↔shell hybrid, evaluated
against a path-traced pbrt-v4 reference of the exact same strands.

- Project plan, schedule and owners: [PLAN.md](PLAN.md)
- Work split, tasks and agent workflow: [TEAM.md](TEAM.md) (agent rules: [CLAUDE.md](CLAUDE.md))
- Background research with citations: [research/](research/)

| Mesh only | Shells (32 layers) | Strands (120k, Scheuermann) |
|---|---|---|
| ![mesh](docs/screenshots/mesh.png) | ![shells](docs/screenshots/shells.png) | ![strands](docs/screenshots/strands.png) |

*Early skeleton renders: the animated Khronos Fox in the Poly Haven `snowy_forest_path_01` HDRI,
960×540, AMD Radeon integrated GPU. Sun shadow map, approximate fur self-shadowing and a ground
shadow catcher; no deep opacity maps or grooming yet.*

## Build (Windows)

You need Visual Studio 2022 with the "Desktop development with C++" workload. Its MSVC, CMake
and Ninja are all used; nothing else needs installing. Dependencies (GLFW, glm, Dear ImGui,
cgltf, stb) are downloaded by CMake on the first build.

```bat
python tools\fetch_assets.py   :: Fox model + 3 HDRIs into assets\ (once)
build.bat                      :: -> build\fur_app.exe   (build.bat Debug for a GL debug context)
build\fur_app.exe
```

Other OSes: `cmake -S . -B build && cmake --build build` with any C++17 compiler and
OpenGL 4.6 drivers. macOS won't work (it stops at OpenGL 4.1, with no compute shaders).

## Run

```
fur_app [--scene name] [--model file.glb] [--env file.hdr] [--mode mesh|shells|strands|hybrid]
        [--shading kk|scheuermann|marschner|pbrt] [--strands N] [--segments N] [--shells N] [--msaa N]
        [--size WxH] [--frames N --shot out.png] [--timings file.csv] [--tag name]
```

- `--scene name` loads `scenes/<name>.scene` (default `fox`). [scenes/fox.scene](scenes/fox.scene) lists every key.
- `--frames N --shot out.png` renders N frames hidden (fixed 60 fps animation step), saves
  `out.png` (tonemapped) and `out.pfm` (linear HDR), then exits.
- `--timings file.csv` (headless) appends the smoothed GPU milliseconds of every pass.

## Benchmarks

```bat
python tools\fetch_assets.py --bench          :: benchmark assets (~150 MB) + conversion
python tools\bench\run_bench.py               :: every suite; or --suite scenes|strands|shells|shading
```

Each run writes `results/bench/<suite>_<time>/` with `timings.csv` (one row per configuration
and pass), `images/` (PNG + linear PFM per configuration) and `run.json` (git commit, GPU,
exact command lines). Benchmark scenes:

| Scene | What it tests | Source |
|---|---|---|
| `fox` | Fur grown on an animated, skinned animal; shells / strands / hybrid | Khronos glTF Fox |
| `bunny_fur` | Dense short fur on a static body; same camera and HDRI as the pbrt-v4 test scene | pbrt-v4-scenes `bunny-fur` (local only, not redistributed) |
| `yuksel_straight`, `yuksel_wavy`, `yuksel_curly` | Long human hair, 50k strands, no body | Cem Yuksel's hair models |

| Fox | Straight | Wavy | Curly |
|---|---|---|---|
| ![fox](docs/screenshots/bench/fox.png) | ![straight](docs/screenshots/bench/yuksel_straight.png) | ![wavy](docs/screenshots/bench/yuksel_wavy.png) | ![curly](docs/screenshots/bench/yuksel_curly.png) |

*Benchmark scenes, 960×540, AMD Radeon iGPU. Hair models: www.cemyuksel.com/research/hairmodels.
The hair is hollow because the dataset has no head mesh. bunny-fur renders are not published here (no licence stated).*

| Input | Action |
|---|---|
| LMB / RMB / wheel | orbit / pan / zoom |
| F5 | hot-reload all shaders (a broken shader keeps the old one and prints the error) |
| F12 | screenshot → `results/captures/` (.png + .pfm) |
| K / P | add camera key / play camera path |
| Space | pause animation |

The UI panel controls the fur mode, shading model, groom (strand count, segments, length,
widths, droop), shells, hybrid LOD, lighting, render resolution and MSAA. It also has buttons
for CSV timing logs, pbrt export and frame recording.

## Layout

```
src/core/     window-independent helpers: shader loader (#include, hot reload), GPU timers, camera + paths
src/scene/    glTF model with CPU skinning (model.*), HDRI environment
src/fur/      groom.hpp  ← SHARED GPU DATA LAYOUT (read this first)   fur_params.hpp ← UI settings + UBO
src/eval/     PNG/PFM capture, pbrt-v4 exporter
src/main.cpp  frame loop, passes, UI
shaders/      common.glsl ← GLSL side of the shared layout; hair_shading.glsl (B1–B4);
              strand_gen.comp (groom → points); strand.*, shell.*, mesh.*, env.frag, tonemap.frag
scenes/       benchmark scene descriptions (*.scene)
tools/        fetch_assets.py, bench/ (run_bench.py, convert_assets.py), eval/flip_eval.py, kaggle_smoke/
results/      captures, timings.csv, pbrt exports, frames (generated)
```

### Frame

1. CPU skinning, then upload.
2. `strand_gen.comp` grows strands on the skinned mesh.
3. Into the MSAA RGBA16F target: environment, then mesh (skin), then shells (instanced), then strands (ribbons, pulled from an SSBO).
4. Resolve, then tonemap into RGBA8. This is the image that gets captured.
5. Blit to the window, then draw ImGui.

Each pass is timed with GPU timer queries, shown live, and logged with "Log timings to CSV".

### Contracts between team members (change only together, in one commit)

| Contract | C++ | GLSL |
|---|---|---|
| SSBO 0–5: skinned verts, indices, strand roots, strand points, strand info, root normals | `src/fur/groom.hpp`, `src/scene/model.hpp` | `shaders/common.glsl` |
| UBO 0 `Frame`, UBO 1 `FurParams` | `FrameUBO` in `main.cpp`, `FurParamsGPU` in `fur_params.hpp` | `shaders/common.glsl` |
| Texture units | 0 env, 1 albedo, 2 HDR (tonemap) | same |
| Tonemapper | `shaders/tonemap.frag` | `tools/eval/flip_eval.py` |

Strand points are `vec4(xyz, t)`, root first, `segments+1` per strand. Anything that moves
strands (for example dynamics) writes this buffer, and the renderer and pbrt exporter keep
working unchanged.

## Who owns what (search the code for `TODO(P1)` … `TODO(P4)`)

| | Area | Starting points |
|---|---|---|
| P1 | engine, skinning, environment, camera paths, demo | `scene/model.cpp`, `main.cpp`, `scene/environment.*` |
| P2 | shells + fins, strands, LOD, **hybrid (A5)**, dynamics (stretch) | `shell.*`, `strand_gen.comp`, `strand.vert`, hybrid block in `main.cpp` |
| P3 | shading B1–B5, shadows (deep opacity maps), OIT | `hair_shading.glsl` (`shadeMarschnerKaris`, `shadePbrtHair`), `shadowFactor` in `common.glsl`, `strand.frag` |
| P4 | pbrt reference, FLIP / timing harness, plots, Manim | `eval/pbrt_export.cpp`, `tools/eval/flip_eval.py` |

## Evaluation workflow

1. Frame a shot. Press **Export pbrt scene**. This writes `results/pbrt/<time>/` with
   `scene.pbrt`, `fur.pbrt`, `body.pbrt` and the matching `realtime.png/.pfm`.
2. Render the reference: `pbrt scene.pbrt` writes `ref.pfm`. Use a teammate's PC or Kaggle
   (CPU build; ask before using Kaggle GPU time). Set `maxdepth 1` for a direct-lighting-only
   reference.
3. Compare: `python tools/eval/flip_eval.py results/pbrt/<time>/ref.pfm results/pbrt/<time>/realtime.pfm`
4. Timings: turn vsync off, set a fixed resolution, then use **Log timings to CSV** for each
   configuration. The output is `results/timings.csv`, one row per pass.

Known gaps for P4 to check:
- The pbrt scene uses a uniform sky instead of the HDRI; see the comment in `scene.pbrt`.
- FLIP is computed over the whole image; a fur mask is still TODO.
- Verify the `flip_evaluator` API on first use.

## Third-party code and assets (must also be listed in the report)

**Code:**
- GLFW (zlib)
- glm (MIT)
- Dear ImGui (MIT)
- cgltf (MIT)
- stb_image / stb_image_write (public domain / MIT)
- glad 2 (generated loader, in `third_party/`)

**Assets:**
- **Fox**: Khronos glTF-Sample-Assets. Model by PixelMannen (CC0). Rigging and animation by tomkranis (CC-BY 4.0). glTF conversion by AsoboStudio and scurest (CC-BY 4.0).
- **HDRIs**: Poly Haven (CC0): snowy_forest_path_01, rosendal_park_sunset, studio_small_09, abandoned_tank_farm_03.
- **Hair models** (benchmark): Cem Yuksel, www.cemyuksel.com/research/hairmodels. Free for personal and research use; public material made with them must link that page.
- **bunny-fur** (benchmark): pbrt-v4-scenes by Matt Pharr (Stanford bunny with fur). No licence is stated, so it is used locally only and never committed or redistributed.

AI assistance (Claude) was used for scaffolding and research. Disclose it in the report as the
brief requires.
