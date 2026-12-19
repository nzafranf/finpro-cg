# Fur geometry and real-time pipelines: survey for the final project

## 1. Techniques

Ease ratings assume about 2 days of student work. "Fur fit" means short, dense animal fur; "Long" means long human hair.

| Technique and reference | Summary | Cost / perf | Ease (2 d) | Fur fit / Long |
|---|---|---|---|---|
| **Kajiya & Kay 1989**, "Rendering fur with three dimensional textures," SIGGRAPH CG 23(3):271–280 | Introduces the *texel*: a volume density plus an anisotropic lighting model, ray-traced over a surface with no explicit hair geometry. It is the origin of shells/volumetric fur (and of the Kajiya-Kay BRDF). | Offline ray marching. | Not real-time; cite only | Fur: conceptual / Long: no |
| **Meyer & Neyret 1998**, "Interactive Volumetric Textures," EG Rendering Workshop, pp. 157–168 | Brings volumetric textures to the Z-buffer by slicing the texel into transparent textured layers stacked over the surface. This is the direct ancestor of shells. | Fill-rate bound. Cost scales with the number of slices. | Medium | Fur: good / Long: no |
| **Lengyel, Praun, Finkelstein, Hoppe 2001**, "Real-time fur over arbitrary surfaces," I3D, pp. 227–232 | Hair from a particle simulation is sampled into a volume texture and laid over the mesh with lapped textures. It is drawn as N concentric alpha-blended shells, with fins (extruded edge quads) added at silhouettes. | N shells × mesh triangles × overdraw. Silhouettes look poor without fins. Very cheap in memory. | **Easy**: shells in under 1 day, fins about 0.5 day | Fur: **excellent** / Long: no |
| **Camera-facing ribbons**: line strips expanded to screen-aligned quads (Yuksel & Tariq course; Frostbite 2019 draws a point list as a tri-strip) | Each strand is a polyline. The vertex shader (vertex pulling from a storage buffer) widens each segment toward the camera. | Cost is linear in segments. Sub-pixel width causes aliasing, so AA/coverage is required. | **Easy–medium** | Both |
| **Guide hairs + interpolated children** (HairWorks; Yuksel & Tariq 2010) | Simulate or author a few guides. Children are made either by *single-strand* interpolation (offsets around one guide, giving clumps) or *multi-strand* interpolation (barycentric blend of 3 guides). This can happen in compute or in tessellation. | Memory stays at guide size. ALU cost is per child. | Medium | Both. For fur, barycentric over mesh triangles is natural |
| **Yuksel & Tariq**, "Advanced Techniques in Real-Time Hair Rendering and Simulation," SIGGRAPH 2010 Course, doi:10.1145/1837101.1837102 | Practical notes with source code covering tessellation-based child generation, interpolation, deep opacity maps and simulation. | Not applicable (course notes). | Best single student reference | Both |
| **NVIDIA HairWorks** (DX11) | Uses two kinds of hardware tessellation: one smooths strands between control points, the other adds interpolated strands between guides. | Heavy at high density. Known as a cost on non-NVIDIA GPUs. | Not reusable: source access was gated, current repo unverified | Both |
| **AMD TressFX** (MIT; 1.0 Tomb Raider 2013 → 3.1 → 4.1 → 5.0 UE4) | Compute simulation plus strand ribbons. OIT uses a **per-pixel linked list (PPLL)**: fragments are stored, then the nearest K are sorted and blended. **3.1 added "ShortCut"**, which keeps front-layer depths with color/alpha accumulated separately: bounded memory, often faster, lower quality. 4.1 brought DX12/Vulkan (Cauldron). | PPLL memory is unbounded (about 16 B per fragment). ShortCut is fixed-size. | PPLL: medium (1–2 d) | Built for long hair. Works for fur |
| **Frostbite strand hair**: Tafuri, "Strand-based Hair Rendering in Frostbite," SIGGRAPH 2019 Advances; later Dragon Age: The Veilguard (2024) write-ups | 2019: point list drawn as a tri-strip, with details deferred to later talks. Veilguard: a bespoke **compute software rasterizer** handles each strand, writes a transparent-hair depth texture, then composites. Up to about 50k simulated strands and 255 points per strand. | Console-budgeted. Compute rasterization avoids small-triangle quad overshading. | Hard | Long hair |
| **MachineGames**, "Strand Hair in Indiana Jones and the Great Circle," SIGGRAPH 2025 Advances | Software rasterization with one lane per segment into a **visibility atlas**, then strand-space shading, then composition. | High-end. | Hard | Long hair |
| **Unreal Groom** (docs) | Pipeline: Simulation → Interpolation → **Voxelization** (density volume for shadows and transmittance, plus optional deep shadow maps) → Primary Visibility (rasterize, allocate hair samples) → Lighting → Composition. MSAA is the default (1–8 samples, 4 by default). PPLL (up to 32 samples) is for cinematics only. Each LOD picks strands, cards or meshes. Auto LOD reduces curve count with screen size. | Scales across platforms. | Use as a design reference only | Both |
| **Bhokare, Montalvo, Diaz, Yuksel**, "Real-Time Hair Rendering with Hair Meshes," SIGGRAPH 2024, doi:10.1145/3641519.3657521 | Strands are generated on the fly with **mesh shaders** from a coarse hair mesh plus styling parameters. Includes LOD and a WebGL demo. | 100 characters × 100k strands in about 2 ms on an RTX 4090 with 8×MSAA. 13–94 KB per model. | Hard. **Hair meshes are patented** and no code was found | Mainly long hair |
| **Lipp, Jarabo, Wimmer, Bode 2026**, "High-Performance Real-Time Implicit Strand-Based Hair Rendering via Software Rasterization," PACMCGIT 9(4) art. 58; arXiv:2607.04230 | Deferred compute software rasterization of hair-mesh strands at 1 sample per pixel, with strand filtering and reconstruction, plus distance and coverage LOD. | Reported 4× faster than the mesh-shader version, with quality close to 4×MSAA. | Hard (about 3–5 d) | Long hair |

**Thin-strand transparency and anti-aliasing**
- **Alpha-to-coverage / MSAA**: essentially free with MSAA, order-independent, but noisy.
- **Coverage AA**: set alpha from the strand's pixel width (alpha ≈ width/pixel when width < 1 px).
- **WBOIT** (McGuire & Bavoil, JCGT 2(2):122–141, 2013): 2 render targets and 1 extra pass, sort-free. It is approximate but stable, a very good fit for dense fur, and easy (about 0.5 day).
- **PPLL / k-buffer**: exact front-K layers, but needs atomics and image or storage buffers.

**Self-shadowing**
- **Deep shadow maps** (Lokovic & Veach, SIGGRAPH 2000, pp. 385–392): store a visibility function per pixel. Offline-oriented.
- **Opacity shadow maps** (Kim & Neumann, EGWR 2001, pp. 177–182): uniform slabs of accumulated opacity. Shows layering artifacts.
- **Deep opacity maps** (Yuksel & Keyser, CGF 27(2):675–680, Eurographics 2008): first a depth pass from the light, then about 3–4 opacity layers offset from that per-pixel depth. Artifact-free and real-time. Easy–medium (about 1 day).
- **Voxel density raymarch** (Unreal): an alternative that also gives you AO.
- **Hair AO**: I found no dedicated canonical paper. Cheap options are root-to-tip darkening along the strand (or per shell layer for shells) or voxel-density occlusion.

## 2. Proposed ladders

**(a) Geometry / LOD ladder.** Measure FPS/ms with GPU timer queries at 1080p, plus memory in MB and a silhouette close-up. Hold camera paths fixed.
1. **Shells** with N = 8/16/32/64. Measure ms vs N and overdraw. Show silhouette failure at grazing angles.
2. **Shells + fins** at silhouette edges (from adjacency, or all edges faded by N·V). Compare silhouettes with and without fins at equal ms.
3. **Strands**: guides plus child strands generated in compute and drawn as ribbons by vertex pulling. Sweep 10k/50k/100k/250k/500k strands × 4–8 segments. Plot ms vs strands and memory vs strands. Compare guides-only vs interpolated.
4. **LOD**: reduce strand count with screen coverage (draw the first k of a shuffled strand list and widen the survivors by sqrt(N/k) to keep density). Cross-fade to shells beyond distance D. Report popping/ghosting and the ms saved.
5. *Stretch*: a compute software rasterizer (one thread per segment, `atomicMin` on packed depth+ID). Compare against hardware ribbons at 250k+ strands.

**(b) Visibility / shadow ladder.**
- Shadows: none → standard shadow map (strands self-shadow as hard aliasing) → opacity shadow map (8–16 slabs) → **deep opacity map** (3–4 layers). Measure ms and the extra shadow pass.
- Transparency: opaque strands → MSAA + alpha-to-coverage → **WBOIT** → PPLL with K = 4–8. Measure ms, memory (PPLL node pool), and visual difference against PPLL as ground truth.

## 3. Platform

**Recommendation: OpenGL 4.6 Core in C++ (GLFW + glad).** It runs on Intel, AMD and NVIDIA Windows drivers and gives you:
- compute shaders and SSBOs (4.3);
- hardware tessellation (4.0), if you want HairWorks-style isoline tessellation;
- `imageAtomic*` / atomic counters for PPLL;
- MSAA plus alpha-to-coverage;
- timer queries for measurement;
- plenty of tutorials (LearnOpenGL even has a WBOIT article).

**WebGPU** is a good alternative if the team knows JS/TS and wants a browser demo. It has compute shaders, storage buffers and 32-bit atomics, so PPLL and WBOIT are doable. Drawbacks:
- No tessellation or geometry stages (vertex, fragment and compute only). That doesn't really matter: compute child generation plus vertex-pulled ribbons is better anyway.
- No 64-bit atomics in core. Chrome added an opt-in `atomic-vec2u-min-max` feature (blog dated 15 Dec 2026), which is too new to rely on, so pack depth+ID into 32 bits for a software rasterizer.
- Browser and driver variability, and timestamp queries are optional.

**Avoid** Vulkan/DX12 (too much boilerplate for 6 days) and macOS (OpenGL stops at 4.1, so no compute).

## 4. Test assets

| Asset | What it is | License |
|---|---|---|
| **Cem Yuksel HAIR models** (cemyuksel.com/research/hairmodels) | Long human hair as strands made of line segments, with a documented binary format. | Free for personal/research use. Commercial use not stated, so ask the author. Fine for coursework. |
| **TressFX repo** (GPUOpen-Effects/TressFX) | Code and sample assets. | Code is MIT. **Sample assets' license not verified.** |
| **Blender Studio** "Procedural Fur in Blender 3.5" (Simon Thommes) and the blender.org demo-files Hair entry | Fur and hair curve setups. Export curves via Alembic or a Python script to your own format. | Listed as CC-BY. I couldn't fetch the demo-files page (403), so check each file. |
| **Simplest fur option** | Any CC0 animal or sphere mesh (e.g. Poly Haven, Stanford bunny), with procedural strands generated per triangle in compute. | Avoids licensing questions entirely. |

## Not verified
- I found no Frostbite talk from **2020**. Only the 2019 talk (which defers details), the 2024 Veilguard articles and the 2025 MachineGames talk confirm software rasterization in this line of work. The official EA hair blog URL returned 404.
- Unreal docs do not use the term "visibility buffer". Their wording is "Primary Visibility … hair samples".
- HairWorks source availability today, the specific TressFX version history beyond 3.1/4.1/5.0, Ratboy and other TressFX asset licenses, and contents of the 2025 MachineGames slides beyond secondary summaries.
- The hair-mesh WebGL demo's pipeline isn't stated. The paper itself uses mesh shaders.

## References
- Kajiya & Kay 1989: https://history.siggraph.org/learning/rendering-fur-with-three-dimensional-textures-by-kajiya-and-kay (doi:10.1145/74334.74361)
- Meyer & Neyret 1998: https://evasion.inrialpes.fr/Publications/1998/MN98b
- Lengyel et al. 2001: https://hhoppe.com/proj/fur/ · https://www.hhoppe.com/fur.pdf
- NVIDIA Shells & Fins SDK doc: https://developer.download.nvidia.com/SDK/10.5/direct3d/Source/Fur/doc/FurShellsAndFins.pdf
- Yuksel & Tariq 2010 course: https://cemyuksel.com/courses/conferences/siggraph2010-hair/ · https://developer.download.nvidia.com/presentations/2010/SIGGRAPH/HairCourse_SIGGRAPH2010.pdf
- HairWorks authoring (tessellation): https://developer.nvidia.com/content/hairworks-authoring-considerations
- TressFX 3.1 (ShortCut): https://gpuopen.com/tressfx-3-1/ · 4.1: https://gpuopen.com/tressfx-4-1-engine-integration-unreal-4-22-radeon-cauldron/ · repo: https://github.com/GPUOpen-Effects/TressFX · 5.0 guide: https://gpuopen.com/download/TressFX5.0_DeveloperGuide.pdf
- Tafuri 2019 Frostbite: https://www.advances.realtimerendering.com/s2019/hair_presentation_final.pdf
- Veilguard strand hair: https://www.ea.com/technology/news/strand-hair-dragon-age-the-veilguard · https://developer.microsoft.com/en-us/games/articles/2024/12/bioware-dragon-age-the-veilguard-strand-hair-technology/
- IJGC strand hair 2025: https://www.advances.realtimerendering.com/s2025/content/Strand%20Hair%20in%20IJGC%20-%20Final%20Slides%20(Post-Conference).pdf
- Unreal groom scalability: https://dev.epicgames.com/documentation/en-us/unreal-engine/groom-scalability-and-performance-with-unreal-engine · LOD: https://dev.epicgames.com/documentation/unreal-engine/setting-up-level-of-detail-for-grooms-in-unreal-engine
- Hair Meshes 2024: https://www.cemyuksel.com/research/hairmesh_rendering
- Lipp et al. 2026: https://arxiv.org/abs/2607.04230 · https://www.cg.tuwien.ac.at/research/publications/2026/LIPP-2026-HAIR/
- WBOIT: https://jcgt.org/published/0002/02/09/ · https://learnopengl.com/Guest-Articles/2020/OIT/Weighted-Blended
- Deep shadow maps: https://graphics.pixar.com/library/DeepShadows
- Opacity shadow maps: https://diglib.eg.org/items/86a53d3f-cb12-4e56-8fd6-391ae1b45cc5
- Deep opacity maps: https://cemyuksel.com/research/deepopacity/
- WebGPU 64-bit min/max: https://developer.chrome.com/blog/new-in-webgpu-157-160 · spec: https://www.w3.org/TR/webgpu/
- Yuksel hair models: https://cemyuksel.com/research/hairmodels/
- Blender fur training (CC-BY): https://studio.blender.org/training/geometry-nodes-from-scratch/how-to-make-procedural-fur-in-blender-35
