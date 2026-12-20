# Project rules for coding agents

Real-time fur renderer (OpenGL 4.6 core, C++17, CMake + Ninja via MSVC) for a university
computer-graphics final project. Plan: PLAN.md. Who owns what and the task list: TEAM.md.

## Build and verify

- Build: `build.bat` (finds VS2022, configures, builds `build\fur_app.exe`). Assets once: `python tools\fetch_assets.py`.
- Headless check after every change:
  `build\fur_app.exe --mode strands --size 960x540 --frames 30 --shot results\smoke_<task>\strands.png`
  (modes: mesh, shells, strands, hybrid). Look at the image; check stderr for `[gl]` errors.
- A task is not done until it builds, renders without GL errors, and you have looked at the result.
  Say what you could not verify.

## Shared contracts: do not change without the user's explicit OK

These are mirrored between C++ and GLSL and used by all four team members:
- `shaders/common.glsl`: `Frame` UBO (binding 0), `FurParams` UBO (binding 1), SSBO bindings 0–5, sampler bindings.
- `src/fur/fur_params.hpp` (`FurParamsGPU` mirrors `FurParams`), `FrameUBO` in `src/main.cpp`.
- `src/fur/groom.hpp` (strand buffer layout).
If a change is approved, change the C++ struct and its GLSL twin in the same commit, keep std140
rules (vec4/ivec4/mat4 members only), and note it in the PR description.

## Conventions

- Stay inside the files of the task's owner area (table in TEAM.md); ask before touching others.
- Shaders: `#include "x.glsl"` is resolved by `src/core/shader.cpp`. `shadow.glsl` uses
  `gl_FragCoord` and may only be included from fragment shaders. Shader stage comes from the
  file extension (.vert/.frag/.comp).
- Files are UTF-8 **without BOM** (a BOM breaks shader includes). On Windows PowerShell 5.1 do not
  use `Set-Content -Encoding utf8`; use the editor/Write tool.
- Every new render pass gets a GPU timer: `timers.begin("name"); ... timers.end();`.
- New parameters go in `FurSettings` with a UI control and a comment with units.
- Keep the shading ladder selectable (B1..B4) and every new technique toggleable, so the
  report can compare rungs.
- Cite the paper (author, year) in a comment next to any implemented technique.
- Do not commit build output, downloaded assets, or `results/` renders (see .gitignore).
- Do not run anything on Kaggle GPUs without the user's explicit OK. CPU jobs and setup: docs/KAGGLE.md.
- Commit and push only when the user asks.
