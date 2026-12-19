# Prior work, open source, evaluation practice and tooling for real-time fur

Checked on 2026-12-19. Anything I could not confirm is marked **[unverified]**.

## 1. Open-source real-time fur and hair renderers

| Project | API / language | Techniques | License |
|---|---|---|---|
| [AMD TressFX 4.1](https://github.com/GPUOpen-Effects/TressFX) | HLSL, DX12 and Vulkan (Radeon Cauldron), plus a UE4.22 integration | Strand simulation (velocity shock propagation, local shape constraints, SDF collision built in compute), compute skinning, LOD, anti-aliased strands. The README does not mention its OIT schemes (PPLL or ShortCut) **[unverified]** | MIT |
| NVIDIA HairWorks 1.2 | DX11 | Tessellated guide-hair interpolation | Gated: you have to join the GameWorks org on GitHub, and the licence is revocable ([report](https://wccftech.com/nvidia-gameworks-hairworks-github-release/)). Not usable in practice |
| [Unity Demo Team Hair](https://github.com/Unity-Technologies/com.unity.demoteam.hair) ("Enemies") | Unity compute, all render pipelines | GPU strand and volume solver (density and pressure), line, strip and tube rendering, **seamless LOD chosen by screen coverage using hierarchical clustering**, Alembic import | LICENSE.md not read **[unverified]** |
| [Scthe/frostbitten-hair-webgpu](https://github.com/Scthe/frostbitten-hair-webgpu) ([demo](https://scthe.github.io/frostbitten-hair-webgpu), [blog](https://scthe-github-io.vercel.app/blog/hair-software-rasterize)) | WebGPU / WGSL | Tiled software rasterizer (coarse then fine pass), analytic AA, OIT, strand-space shading (Kajiya-Kay plus Marschner, faked multiple scattering), PBD physics with SDF and wind | MIT. Under 10 ms frame on an RTX 3060; the fine pass went from 30 ms down to 3.3 ms after optimization |
| [Scthe/WebFX](https://github.com/Scthe/WebFX) | WebGL | Online TressFX model viewer | not checked |
| [SiTronXD/WebHairSim](https://github.com/SiTronXD/WebHairSim) | WebGPU / TS | Verlet strands, ribbon quads | Not maintained since 2022 |
| [Acerola, GarrettGunnell/Shell-Texturing](https://github.com/GarrettGunnell/Shell-Texturing) | Unity built-in pipeline, HLSL | Annotated shell texturing for beginners, made for his video ([YouTube 9dr-tRQzij4](https://www.youtube.com/watch?v=9dr-tRQzij4)) | MIT |
| [noahc3/comp4490-project](https://awesome.ecosyste.ms/projects/github.com%2Fnoahc3%2Fcomp4490-project) | OpenGL | **Student course project** (COMP4490): shells for grass, fur, feathers and clouds | not checked |
| [piellardj/fur-threejs](https://github.com/piellardj/fur-threejs) ([demo](https://piellardj.github.io/fur-threejs/)) | three.js / WebGL | Shells plus fins, rewritten to work without geometry shaders | none stated |
| [Arnklit/ShellFurGodot](https://github.com/Arnklit/ShellFurGodot) | Godot 3.4, GLES2/3 | Shells, spring physics, 2-level LOD that blends to 25% of the layers | MIT |
| [Babylon.js Fur](https://www.babylonjs.com/Demos/Fur/source/), [dmaerzendorfer Unity URP](https://github.com/dmaerzendorfer/ShellTexturing) | — | Shells | not checked |
| [Cem Yuksel hair meshes (SIGGRAPH 2024)](https://www.cemyuksel.com/research/hairmesh_rendering) | Mesh shaders; WebGL demo | Strands generated on the GPU from hair meshes, plus LOD. 100 characters × 100K strands in **2 ms on a 4090 at 8×MSAA**, 1.7 MB total | **Patented, no code** |

For a classic shells-and-fins baseline, see the [NVIDIA SDK10 "Fur – Shells and Fins" whitepaper](https://developer.download.nvidia.com/SDK/10.5/direct3d/Source/Fur/doc/FurShellsAndFins.pdf) and [Lengyel et al. 2001](https://people.csail.mit.edu/ericchan/bib/pdf/p227-lengyel.pdf).

## 2. Explanatory videos and talks worth borrowing from

- **Acerola, "How Are Games Rendering Fur?"** ([video](https://www.youtube.com/watch?v=9dr-tRQzij4)). It builds shell texturing up one step at a time: a single shell, then a stack of N shells, per-strand height thresholds, then tapering, lighting and displacement. It also kicked off a community "#acerolafurrychallenge". I could not get a transcript, so the exact structure is **[unverified]**.
- **Frostbite, Advances in Real-Time Rendering 2019** ([slides](https://www.advances.realtimerendering.com/s2019/hair_presentation_final.pdf)). Single-scattering vs multiple-scattering image pairs, LUT approximation plots drawn over the reference integral (crosses), and a breakdown of the pipeline passes.
- **Indiana Jones and the Great Circle strand hair, Advances 2025** ([slides](https://www.advances.realtimerendering.com/s2025/content/Strand%20Hair%20in%20IJGC%20-%20Final%20Slides%20(Post-Conference).pdf)). "No LODs vs With LODs" crowd shots, a "where we started vs where we ended up" timing slide, and per-platform tables.
- **Unreal groom blog** ([2020](https://www.unrealengine.com/en-US/tech-blog/an-early-look-at-next-generation-real-time-hair-and-fur)). Camera-facing strips, deep opacity maps plus voxelization.
- The **Two Minute Papers** episode on hair meshes is linked from Yuksel's page.

I did not find any 3Blue1Brown-style explainer of hair BCSDFs, so that niche looks open.

Devices worth copying:
1. Split-screen wipe between real-time and path-traced renders, plus a FLIP heat-map overlay.
2. One fiber cross-section animated in 2D (Manim): R, TT and TRT paths, then the medulla.
3. A "growing" pipeline diagram that lights up each pass as the frame-time bar fills.
4. Toggling features on and off one at a time (ablation as video).
5. Pull the camera back continuously while LOD switches, with a strand-count HUD.

## 3. What real-time hair papers and talks report (concrete examples)

- **Frostbite 2019** (PS4, 900p, no MSAA, all strands): long hair has 10K strands and 240K points, physics 4.7 ms, render 4.5 ms. Short hair has 15K strands and 75K points, physics 0.4 ms, render 1.9 ms. Shading uses a Marschner model with an azimuthal LUT, dual scattering, and 4-layer deep opacity maps. A visibility pre-pass gave about 2× speedup, and simulating 1/10 of the strands gave about 5× **for physics**.
- **Indiana Jones 2025**, per-pass timings with async compute off, Series S 1080p / Series X 1800p / PS5 Pro 2160p:

  | Pass | Series S 1080p | Series X 1800p | PS5 Pro 2160p |
  |---|---|---|---|
  | Simulation | 0.49 | 0.36 | 0.29 |
  | Skinning | 0.17 | 0.14 | 0.14 |
  | Culling | 0.10 | 0.09 | 0.07 |
  | Raster | 0.61 | 0.55 | 0.45 |
  | Shading | 0.62 | 0.40 | 0.26 |
  | Composition | 0.40 | 0.40 | 0.43 |
  | **Total (ms)** | **2.39** | **1.94** | **1.64** |

  Other figures: a 2 ms budget; a 56 MB visibility buffer at 1080p; at most 65K or 32K strands per asset depending on platform; LOD by randomizing strand order and cutting off the tail. The first prototype took 8.4 ms just for raster. They also say that strands for **animal fur "wasn't a complete success"**: dogs still use cards, and the density volume can't follow bending animal bodies.
- **Huang et al., EGSR 2025, "Real-time LoD Strand-based Rendering"** ([arXiv](https://arxiv.org/html/2405.10565)). This is the model evaluation to copy. Ground truth is an Embree path tracer at 1024 spp and 70 bounces. They report **FLIP** on the hair bounding box, **PSNR between adjacent frames** to measure how smooth LOD transitions are (compared with cards), RTX 3090 at 1024², and 970K–1.9M segments. Speed: 10.2 vs 10.3 ms close up, 5.3 vs 0.4 ms (13×) far away. Memory overhead is +78%. Ablations cover the shadowing term and the multiple-scattering terms.
- **Lipp et al., 2026** ([arXiv](https://arxiv.org/html/2607.04230)). RTX 5080 at 1080p, 127K strands. Software rasterizer at 3.1 ms vs mesh shader at 13.6 ms. Per-pass numbers: strands 1.8, shading 0.6, filter 0.6 ms. Results are given at close, mid and far distances. The reference is 8×MSAA and **there are no numerical image metrics**, which is a gap.

## 4. Possible contributions, with an honest assessment

| Idea | Feasibility in 6 days | Novelty |
|---|---|---|
| **A. Systematic shells vs strands vs hybrid study against a path-traced reference (FLIP and ms, over distance and layer/strand count)** | High. It reuses the renderer you already have plus a Cycles or pbrt reference | Moderate. Nobody seems to publish shell-fur error against a path tracer, and Huang 2025 only covers strands vs cards. **Most defensible** |
| B. Seamless strand-to-shell LOD transition (strand subset fades out as shell alpha fades in, both from the same grooming data), scored by adjacent-frame PSNR | Medium. The risk is matching density and colour between the two representations | Unity, Godot and Indiana Jones do strand-subset or layer LOD *within* one representation. I found no published cross-representation strand-to-shell blend for fur **[absence unverified]** |
| C. Real-time medulla-aware fur shading (approximating Yan 2015/2017 with a diffuse-ish medulla lobe or LUT) | Medium-low. Validating it needs a reference with a fur BSDF. Cycles has none; pbrt-v4 only has the hair BSDF | The Yan papers list real-time as future work ([2015](https://sites.cs.ucsb.edu/~lingqi/publications/paper_fur.pdf), [BSSRDF](https://sites.cs.ucsb.edu/~lingqi/publications/paper_furbssrdf.pdf)). High novelty but hard to *prove* |
| D. Interactive grooming (brush on direction and length maps that drive both shells and strands) | High | Low on its own, but very good for the video and interactivity |

Recommendation: **A as the main evaluation, plus B as the technical contribution**, with D for the demo. Frame C as an "approximate medulla term, judged qualitatively" if time allows.

## 5. Tooling for the offline reference

- **Geometry exchange:** Use the Cem Yuksel [.hair format](https://cemyuksel.com/research/hairmodels/). It has a 128-byte header (magic "HAIR", strand and point counts, flags, defaults) followed by arrays of segments (uint16), points (float3), thickness, alpha and colour. A loader ships in cyCodeBase (`cyHairFile`). The models (wStraight, wCurly and others, 10K–50K strands) are free for research but require a link back. The simplest route is to **export your procedural fur from your own app as .hair or a pbrt `Shape "curve"` text file**. That way the real-time and offline renders share exactly the same strands.
- **pbrt-v4:** `Shape "curve"` comes in flat, cylinder and ribbon types ([book §6.7](https://pbr-book.org/4ed/Shapes/Curves.html)). Use it with `Material "hair"` (Chiang-style model, [§9.9](https://pbr-book.org/4ed/Reflection_Models/Scattering_from_Hair.html)). The scenes repo includes a ready-made **`bunny-fur/`** scene with the fur in `geometry/bunny-fur-curves.pbrt.gz` and `Material "hair" beta_m 0.5 beta_n 0.5` ([repo](https://github.com/mmp/pbrt-v4-scenes)). It is an excellent shared test asset: parse the curves into your renderer. It also has a `hair/` scene that uses Yuksel models.
- **Blender Cycles:** The Principled Hair BSDF is Cycles-only and offers the Chiang model or the Huang microfacet model, which supports an elliptical aspect ratio. Colour can be set as direct colour, melanin, or absorption ([manual source](https://sources.debian.org/src/blender-doc/4.3-1/manual/render/shader_nodes/shader/hair_principled.rst)). I found **no verified .hair importer**. Write a short bpy script that builds a Curves object, or use Alembic curves.
- **FLIP:** [NVlabs/flip](https://github.com/NVlabs/flip), installed with `pip install flip-evaluator` (v1.6+). It handles LDR and HDR, outputs an error map, and has a Python API. Report mean FLIP on a hair mask, as Huang et al. do.

Not verified: the HairWorks repo's current state, the Unity Hair licence, the exact structure of the Acerola video, and the TressFX OIT details.
