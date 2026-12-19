# Hair/fur dynamics: survey and plan

Verified means I checked it against the paper's PDF, the EG/ACM digital library, or official docs on 2026-12-19. Unverified items are marked ⚠. The cost, difficulty and "student-days" estimates are my own engineering judgement, not figures from the papers.

## 1. Methods

| Method | Summary | Cost | Stability / inextensibility | GPU | Student effort |
|---|---|---|---|---|---|
| **Mass-spring** [1][2] | Rosenblum et al. drove each strand with a mass/spring/hinge system. Selle et al. use stiff springs (edge, bending, torsion and "altitude" springs) with a semi-implicit discretization to simulate around 100k full hairs. | O(springs) per step | Explicit integration needs a tiny dt as k grows. Hair stretches unless k is huge. | Good (per vertex) | Explicit: 0.5 day. Semi-implicit: too long. |
| **PBD** [3] | Verlet-style prediction, then Gauss-Seidel projection of distance constraints, then v=(p−x)/dt. There is no velocity layer, so it doesn't overshoot. | O(iter × verts) | Unconditionally stable. Stiffness depends on iteration count and dt, and few iterations give visible stretch. | Good (per strand, or Jacobi per vertex) | 0.5 day |
| **XPBD** [4] | Adds a total Lagrange multiplier λ and compliance α̃=α/dt². Δλ=(−C−α̃λ)/(∑w|∇C|²+α̃). With α=0 it reduces to PBD. | About PBD + 1 float per constraint | Stiffness is independent of iteration count and time step (the paper's central claim). It also gives force estimates. | Same as PBD | +2 h on top of PBD |
| **Small Steps** [5] | n substeps × 1 XPBD iteration beats 1 step × n iterations: lower constraint error and less damping. | Same budget | Better stretch at equal cost | Good | Trivial |
| **DFTL** [6] | Move each particle onto a sphere of radius l₀ around its parent, root to tip, in one pass. Velocity fix (Eq. 9): vᵢ=(pᵢ−xᵢ)/dt + s_damp·(−dᵢ₊₁/dt), with s_damp≈0.9. | 1 pass, O(verts) | **Zero stretch by construction.** It adds numerical damping, which the paper says is acceptable for characters. Collision is handled inside the projection. | Serial within a strand, parallel across strands | **0.5 day, best value** |
| **TressFX / Han & Harada** [7][8] | Verlet + damping, global shape constraint (pull toward rest pose with S_G∈[0,1], usually weighted near the root), iterated local shape constraints in per-vertex frames (S_L), PBD edge-length constraints, then sphere collision. TressFX 4 adds bone-skinned roots, 3 dynamic SDFs (body and each hand), and "sudden shock" root-to-tip acceleration propagation. | <1 ms for 20k strands and 0.22M vertices (paper) | Robust, preserves styling, stretch bounded by length iterations. Wind is an external force (the Tomb Raider talk applies it after local shape). | Built for compute shaders | Global shape +2 h. Local shape (frame propagation) about 0.5 day. |
| **HairWorks** [9] | Simulates guide hairs at growth-mesh vertices and interpolates strands between them. Global and root stiffness (texturable) are springs toward the groomed pose, plus damping. Collision uses capsules, or a "backstop" that its docs say is more efficient for short fur. | n/a | ⚠ The solver internals are not public | Yes | Idea only |
| **PBD Cosserat rods** [10] | Adds a quaternion per segment and solves stretch/shear and bend/twist constraints in PBD. The paper says it is more than 10× faster than earlier position-based rods. | About 2× PBD | Stable. Handles torsion, which straight fur doesn't need. | Good | 1+ day, risky |
| **Discrete Elastic Rods** [11] | Discrete framed curves with parallel transport and holonomy. The reference model for bending and twist. | Implicit Newton, expensive | Accurate | Hard | Out of scope. Cite as the "ground truth" family. |
| **UE Groom/Niagara** [12] | GPU Niagara solver with XPBD iterations, a collision constraint inside the XPBD loop, collision against physics-asset primitives, and simulation guides that drive render strands. Solver options include "Groom Rods" and "Groom Springs". | n/a | n/a | Yes | Shows the industry consensus: XPBD on guides |
| **Recent work** | Daviet 2023: GPU ADMM local-global solver for DER with Coulomb friction, several thousand rods in real time [13]. Hsu et al. 2024: interpolates guide *forces* instead of positions, about 20% overhead over linear interpolation [14]. Herrera et al. (ICCV 2025): Augmented Mass-Spring, dense strand-level simulation on a consumer GPU in under 1 GB [15]. Frostbite: Eulerian/Lagrangian hybrid with style preservation, shipped in Dragon Age: The Veilguard with about 50k strands per character [16]. | | | | Related work only |

**Body collision.** Use analytic spheres, capsules or ellipsoids (DFTL used 8 ellipsoids; TressFX/Han used spheres) and push penetrating vertices to the closest surface point. An SDF (TressFX 4) only pays off for an animated mesh. DFTL notes that for short fur, hair–hair repulsion lets you skip body collision. A cheaper alternative is to clamp each segment to lie outside the skin along the root normal.

## 2. Dynamics ladder (guide hairs only; children follow by barycentric or offset interpolation)

0. **Static, skinned.** Roots follow the mesh transform. This is the baseline.
1. **Explicit (symplectic) Euler mass-spring.** Edge springs plus gravity. It shows stretching and blow-up, which is useful as a negative result.
2. **Verlet + PBD length constraints**, N iterations, roots pinned.
3. **(a) DFTL**: one pass, zero stretch. **(b) XPBD** with compliance and substeps. On both, add **global shape** (S_G falling off from root to tip), which is what keeps fur from collapsing. Local shape is optional.
4. **Collision + wind.** Sphere/capsule pushout, wind as F=k·(w(t)−v)·|t̂×ŵ| with a gust w(t)=w₀(1+sin·noise), and a TressFX-style shock propagation weight for fast moves.

Everything runs in one compute shader with one thread per guide strand. About 1–1.5 days takes you to step 3a or 3b plus spheres.

## 3. Quantitative evaluation

- **Stretch error:** mean and max of |‖xᵢ−xᵢ₋₁‖−l₀|/l₀ over time, for each method. DFTL should be about 0 to float precision.
- **Iteration and dt sweep (XPBD's claim):** a hanging strand under fixed compliance. Plot tip sag or oscillation period against iterations {1,2,5,10,20} and dt {1/30…1/240} for PBD (k fixed) and XPBD (α fixed). PBD drifts stiffer while XPBD stays constant. Also compare 1×N iterations against N×1 substeps, per [5].
- **Energy:** kinetic + potential after a release from horizontal, compared with damping. This quantifies DFTL's numerical damping against s_damp, and Euler's energy gain.
- **Performance:** ms per frame (GPU timestamp queries) against the number of guide strands (1k…50k) and vertices per strand, with and without child interpolation. Report the simulation share of the frame.
- **Stability limit:** the largest dt (or highest shake frequency) before blow-up, for each method. This reproduces the [6] Fig. 6 experiment: a 30-particle rope with dt=0.01 s, Euler needing k≤100 N/m, and PBD needing 25 iterations to match DFTL.
- **Shape preservation:** RMS distance to the rest groom after the shake settles, against S_G.

## 4. Demo scenarios

1. A furry sphere or ball shaken sinusoidally, then stopped: shows the settle and the damping.
2. Mouse-drag the object around: fast motion, with shock propagation turned on and off.
3. A wind-gust slider or timeline: shows fur ripple with noise.
4. A side-by-side split screen of Euler, PBD with 2 iterations, and DFTL/XPBD, with a live stretch-error overlay.
5. A sphere collider pushed through the fur ("hand stroking fur"), or a hair-blower point force (as in [6] Fig. 7).

## Flags

- The Frostbite blog page shows a date of 3 Nov 2026 with authors Valdes and Taillandier. That date is probably a republication date; the original series is older ⚠. I did not find a specific 2020–21 SEED or GDC simulation talk.
- HairWorks solver internals are unverified.
- UE docs confirm XPBD, but I could not confirm the "Cosserat" wording on the page I could fetch.
- The DOI for Daviet 2023 is not verified.

## References

1. Rosenblum, Carlson, Tripp. *Simulating the structure and dynamics of human hair.* J. Vis. Comput. Animation 2(4):141–148, 1991. https://doi.org/10.1002/vis.4340020410
2. Selle, Lentine, Fedkiw. *A mass spring model for hair simulation.* ACM TOG 27(3):64, 2008. https://doi.org/10.1145/1360612.1360663
3. Müller, Heidelberger, Hennix, Ratcliff. *Position based dynamics.* JVCIR 18(2), 2007. https://doi.org/10.1016/j.jvcir.2007.01.005 (VRIPHYS'06 version: https://diglib.eg.org/items/deb0a7a1-2ddf-496f-889a-fe0df1feeb73)
4. Macklin, Müller, Chentanez. *XPBD.* MIG 2016, 49–54. https://doi.org/10.1145/2994258.2994272 · https://matthias-research.github.io/pages/publications/XPBD.pdf
5. Macklin et al. *Small Steps in Physics Simulation.* SCA 2019. https://doi.org/10.1145/3309486.3340247
6. Müller, Kim, Chentanez. *Fast Simulation of Inextensible Hair and Fur.* VRIPHYS 2012, 39–44. https://matthias-research.github.io/pages/publications/FTLHairFur.pdf
7. Han, Harada. *Real-time Hair Simulation with Efficient Hair Style Preservation.* VRIPHYS 2012, 45–51. https://doi.org/10.2312/PE/vriphys/vriphys12/045-051
8. AMD. *TressFX 4 simulation changes.* https://gpuopen.com/tressfx-4-simulation-changes/ · repo https://github.com/GPUOpen-Effects/TressFX · Tomb Raider talk https://www.slideshare.net/slideshow/hair-intombraider-final/20208628
9. NVIDIA HairWorks docs. https://archive.docs.nvidia.com/gameworks/content/artisttools/hairworks/Using_HairWorks.html · https://developer.nvidia.com/content/hairworks-authoring-considerations
10. Kugelstadt, Schömer. *Position and Orientation Based Cosserat Rods.* SCA 2016, 169–178. https://doi.org/10.2312/sca.20161234
11. Bergou et al. *Discrete Elastic Rods.* ACM TOG 27(3):63, 2008. https://www.cs.columbia.edu/cg/rods/
12. Epic. *Enabling Physics Simulation on Grooms* / *Hair Physics Overview.* https://dev.epicgames.com/documentation/unreal-engine/enabling-physics-simulation-on-grooms-in-unreal-engine
13. Daviet. *Interactive Hair Simulation on the GPU using ADMM.* SIGGRAPH 2023. https://research.nvidia.com/labs/prl/admm_hair/
14. Hsu, Wang, Pan, Gao, Yuksel, Wu. *Real-Time Physically Guided Hair Interpolation.* SIGGRAPH 2024 (TOG). https://about.roblox.com/publications/real-time-physically-guided-hair-interpolation
15. Herrera et al. *Augmented Mass-Spring Model for Real-Time Dense Hair Simulation.* ICCV 2025. https://arxiv.org/abs/2412.17144
16. EA Frostbite. *Hair Rendering and Simulation* blog. https://www.ea.com/frostbite/news/frostbite-hair-rendering-and-simulation · Veilguard: https://www.ea.com/technology/news/strand-hair-dragon-age-the-veilguard
