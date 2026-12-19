# Hair/Fur Shading Models: Literature Survey (slice 01)

Ratings: **RT** = can it run per-fragment on a GPU; **Diff** = how hard it is for students in about 2 days (L/M/H); **Scope** = fur-specific or human hair.

## Models

**1. Kajiya & Kay 1989** [1]. Built on the "texel" volume primitive. Lighting is a tangent-based diffuse term (sin(T,L)) plus a specular term (cos^p around the reflection cone). *Lobes:* one white specular highlight and a diffuse term. It has no colored secondary highlight, no shift, and no energy conservation. RT: trivial. Diff: L. Scope: introduced for fur, now used as the generic hair baseline.

**2. Scheuermann 2004 (ATI)** [2]. Kajiya-Kay plus two specular lobes, each shifted along the tangent (a shift texture jitters the tangent). The secondary lobe is tinted and masked by noise to fake the TRT "sparkle". Diffuse = max(0, 0.75·N·L+0.25). Designed for polygon hair cards. *Lobes:* shifted primary and secondary highlights, fake glints. RT: trivial. Diff: L. Scope: human hair, works for fur.

**3. Marschner et al. 2003** [3]. Fiber = dielectric (elliptical) cylinder with an absorbing interior and tilted cuticle scales. S = Σ_p M_p(θ) · N_p(φ) for p = R, TT, TRT. M is a Gaussian shifted by the cuticle tilt α (−α, α/2, 3α/2). TRT caustics/glints come from root-finding. *Lobes:* specular shift, colored secondary highlight, TT back-lighting, glints. Single scattering only. RT: feasible with approximations. Diff: M–H (the full N_p with caustics is fiddly). Scope: human hair.

**4. Zinke et al. 2008, Dual Scattering** [4]. Splits multiple scattering into a *global* forward-scattering transmittance along the shadow path and a *local* back-scattering term near the shading point. Both use precomputed tables and per-light hair density from deep opacity maps. GPU version reached about 14 fps on an 8800 GTX. *Effects:* multiple scattering, saturation and softness for light hair. RT: yes. Diff: H in 2 days (needs deep opacity maps plus LUTs); a constant-density Beer-Lambert fallback is M. Scope: human hair.

**5. d'Eon et al. 2011 (Weta)** [5]. Energy-conserving rough-cylinder model. The new longitudinal M is non-Gaussian (Bessel I0) with an off-specular peak. Azimuthal roughness is integrated over h by Gaussian quadrature, and arbitrarily many orders p are supported. RT: M_p alone is cheap; the quadrature N_p is too expensive per fragment. Diff: M (M term only). Scope: human hair.

**6. Yan et al. 2015, Physically-accurate fur reflectance** [6]. *Double-cylinder* fiber: cuticle/cortex plus an inner scattering **medulla**, with a multi-layer cuticle. Uses precomputed 2D medulla scattering profiles and factored analytic lobes (R, TT, TRT plus medulla-scattered TTs and TRTs). Ships a measured database of 9 fur samples. *Effects:* the diffuse, saturated look of fur that neither Marschner nor Kajiya-Kay captures. RT: offline (path tracing); the precomputed tables are large (620 MB uncompressed). Diff: H. Scope: **fur-specific**.

**7. Yan, Jensen, Ramamoorthi 2017, near/far-field fur** [7]. Optimized and generalized version of [6] with analytic integration that moves smoothly between near-field and far-field. 6–8× faster than [6]. RT: no (offline). Diff: H. Scope: **fur**. (Don't confuse it with Yan et al. 2017's separate *fur BSSRDF* paper.)

**8. Chiang et al. 2016 (Disney)** [8]. Near-field: the true offset h comes from the ray hit, and the renderer integrates over h by Monte Carlo. Azimuthal distribution is a logistic. A single residual lobe gathers p ≥ 3 for energy conservation. Artist controls (color/melanin, roughness) map to σ_a and β via fits. *Effects:* R/TT/TRT, energy-conserving multiple orders, works for fur via roughness. RT: per-fiber evaluation is about 4 lobes of closed-form math, which is fine in a fragment shader (near-field needs h across the strand width). Diff: M (you can port pbrt-v4 `HairBxDF::f`). Scope: "hair and fur".

**9. Karis 2016 (Unreal Engine)** [9]. Real-time Marschner. Gaussian M_p (rather than d'Eon). N_R = ¼·cos(φ/2)·Fresnel. TT is approximated with an analytic h(φ), a fitted η′ (fixed at IOR 1.55) and a Gaussian in cos φ with s = 0.35. TRT is "brutal": a single lobe with constant h. Multiple scattering is an admitted non-physical hack (wrapped Lambert, absorption from the shadow-derived path length, fake normal); filtered exponential shadow maps are "vital". RT: yes (shipped in Paragon). Diff: L–M. Scope: human hair.

**10. Tafuri 2019 (Frostbite strand hair)** [10]. Far-field Marschner. M uses the same Gaussians as Karis. N_R comes from Karis. N_TT's distribution comes from a **2D LUT**: a 3D (roughness, φ, θ) table reparameterized by Gaussian fits. N_TRT is Karis's approximation plus a scale factor s_r. Validated against Chiang 2016. Multiple scattering is **dual scattering** with 4-layer deep opacity maps, with a Beer-Lambert fallback. Strand rendering goes through a visibility buffer with MSAA. Full strand rendering takes about 4.5 ms on a PS4 at 900p. RT: yes. Diff: M (single scattering), H (with DOM). Scope: human hair.

**11. Huang, Hullin, Hanika 2022** [11]. First microfacet hair model. Rough GGX cylinder with tilted cuticles, elliptical cross-sections, analytic R lobe. Non-separable far-field, but it still importance-samples well. Explains glint-like forward-scattering features in R. RT: R is analytic and cheap, but TT/TRT need numerical integration (offline). Diff: H. Scope: human hair (aspect-ratio presets per ethnicity).

**12. Recent work, 2022–2026**
- Zhu et al. 2022, *LoD Aggregation of Fur Appearance* [12] (TOG 41(4)): a thick-cylinder aggregate BCSDF for fur bundles, with a small network fitting parameters offline. Offline; fur-specific.
- Huang et al. 2025, *Real-time LoD Strand-based Rendering* [13] (CGF 44(4), EGSR): an aggregated elliptical BCSDF with single plus multiple (dual-scattering-style) scattering inside clusters, up to 13× speedup. **Real-time**; the most relevant recent paper.
- Wei & Song 2025, *Real-Time Far-Field BCSDF Filtering* [14]: vMF mixtures convolved with a tangent distribution, 0.9–3.3 ms on an RTX 2070. No multiple scattering.
- Gerard 2023 [15] (arXiv only, unreviewed): environment-light hair shading without deep opacity maps.
- Lipp et al. 2026 (I3D / PACMCGIT 9(4)) [16]: software-rasterized strands with deferred shading. Shading model not stated on the abstract page.
- **I found no real-time medulla/fur-specific shading paper and no neural per-fragment hair BSDF.** Neural work so far is offline fitting ([12]) or reconstruction (arXiv 2605.17557).

## (a) Recommended shading ladder (cheap → accurate)

1. **Kajiya-Kay** (diffuse + one specular). This is the baseline.
2. **Scheuermann**: two tangent-shifted lobes, the secondary tinted by the base color, plus a noise mask.
3. **Karis 2016 Marschner approximation** (R + TT + TRT, Gaussian M, analytic N) with absorption σ_a from melanin. This is the main "physically based" rung.
4. **Rung 3 + d'Eon M_p and Chiang logistic N_p evaluated in closed form at a per-fragment h** (h = signed offset across the strand ribbon), plus the p ≥ 3 residual lobe. Effectively a port of pbrt-v4 `HairBxDF::f` to GLSL, which makes it the closest to the reference. Optional Frostbite-style TT LUT.
5. *(stretch)* **Multiple scattering**: dual-scattering global term with a constant-density Beer-Lambert approximation (or deep opacity maps if the shadow team builds them), and/or a cheap medulla hack (an extra diffuse-like lobe weighted by medulla ratio, inspired by [6]; this is not a published RT method).

The same inputs drive every rung (base color → σ_a, roughness, α = 2°, η = 1.55), so per-rung comparisons are fair.

## (b) Offline reference

- **pbrt-v4 `hair` material** (verified [17][18]). Longitudinal M is d'Eon's Bessel form; azimuthal N is a trimmed logistic; lobes R, TT, TRT plus a residual (pMax = 3); near-field h from the curve hit. pbrt's hair write-up says the implementation follows **Chiang et al. 2016** [19]. Parameters: `sigma_a | reflectance | eumelanin, pheomelanin`, `eta = 1.55`, `beta_m = 0.3`, `beta_n = 0.3`, `alpha = 2`. Use `Shape "curve"` with `"cylinder"` or `"flat"` type and a width.
- **Blender Cycles Principled Hair BSDF** (Cycles only, not EEVEE) offers **Chiang** (= Chiang 2016) and **Huang** (= Huang 2022, microfacet, elliptical) [20].
- **Recommendation: pbrt-v4.** It is scriptable, its code is the model rung 4 ports, and the parameters map 1:1.

**Apples-to-apples setup:**
- Same curve geometry (export strands as pbrt `curve` Béziers), camera, FOV and resolution.
- One point or directional light, plus an optional constant environment.
- Identical σ_a (compute it with pbrt's `SigmaAFromConcentration` and reuse the RGB value in the shader), β_m, β_n, α, η.
- Two reference renders. **Direct only** (`maxdepth` = 1) isolates single scattering plus shadows: compare it to rungs 1–4 using your shadow method. **Full path tracing** (high maxdepth, ~1024+ spp) is the target for rung 5.
- Also render a sparse-fiber close-up where shadows barely matter, to compare pure BCSDF error.
- Output linear EXR from both renderers, then apply the same exposure and tonemap before LDR metrics (or use HDR-FLIP directly).
- Report fragment-shader ms per rung (GPU timer queries) alongside the error metrics.

## (c) Metrics

- **NVIDIA ꟻLIP** [21] is the current rendering-community standard. Use the LDR and HDR variants, report the **mean** (the authors now recommend it over the weighted median), and include the error map. Code at github.com/NVlabs/flip (`pip install flip-evaluator`; the package name is my unverified recollection).
- **PSNR / SSIM**: `skimage.metrics.peak_signal_noise_ratio` / `structural_similarity`.
- **relMSE** is common in hair papers ([12] uses it).

## Unverified / flags
- pbrt-v4 book text (§9.9) credits d'Eon only in a figure caption. The Chiang attribution comes from pbrt's v3-era hair note. That the v4 code is unchanged is my inference.
- The Blender manual (4.3) does not state which model is the default. It also describes Chiang as "Gaussian", even though the paper uses a logistic azimuthal term.
- I could not read Scheuermann's full PDF; the details come from the abstract and GDC slides.
- I could not confirm UE5's current hair shader formulas.
- No real-time fur/medulla shading paper was found (searched, not exhaustive).

## References
1. Kajiya, Kay. Rendering Fur with Three Dimensional Textures. SIGGRAPH '89, Computer Graphics 23(3):271–280. https://history.siggraph.org/learning/rendering-fur-with-three-dimensional-textures-by-kajiya-and-kay
2. Scheuermann. Practical Real-Time Hair Rendering and Shading. SIGGRAPH 2004 Sketch. https://history.siggraph.org/wp-content/uploads/2022/12/2004-Talks-Scheuermann_Practical-Real-Time-Hair-Rendering-and-Shading.pdf
3. Marschner, Jensen, Cammarano, Worley, Hanrahan. Light Scattering from Human Hair Fibers. ACM TOG 22(3):780–791, 2003. https://graphics.stanford.edu/papers/hair/
4. Zinke, Yuksel, Weber, Keyser. Dual Scattering Approximation for Fast Multiple Scattering in Hair. ACM TOG 27(3):32 (SIGGRAPH 2008). https://cemyuksel.com/research/dualscattering/
5. d'Eon, Francois, Hill, Letteri, Aubry. An Energy-Conserving Hair Reflectance Model. CGF 30(4):1181–1187 (EGSR 2011). https://diglib.eg.org/items/a62ba8bb-e415-4395-9be6-9c9186ededfa
6. Yan, Tseng, Jensen, Ramamoorthi. Physically-Accurate Fur Reflectance: Modeling, Measurement and Rendering. ACM TOG 34(6) (SIGGRAPH Asia 2015). https://cseweb.ucsd.edu/~viscomp/projects/fur/
7. Yan, Jensen, Ramamoorthi. An Efficient and Practical Near and Far Field Fur Reflectance Model. ACM TOG 36(4) (SIGGRAPH 2017). https://sites.cs.ucsb.edu/~lingqi/project_page/fur2/index.html
8. Chiang, Bitterli, Tappan, Burley. A Practical and Controllable Hair and Fur Model for Production Path Tracing. CGF 35(2):275–283, 2016 (Eurographics). https://disneyanimation.com/publications/a-practical-and-controllable-hair-and-fur-model-for-production-path-tracing
9. Karis. Physically Based Hair Shading in Unreal. SIGGRAPH 2016 Course: Physically Based Shading in Theory and Practice. https://blog.selfshadow.com/publications/s2016-shading-course/karis/s2016_pbs_epic_hair.pdf
10. Tafuri. Strand-based Hair Rendering in Frostbite. SIGGRAPH 2019 Advances in Real-Time Rendering in Games. https://advances.realtimerendering.com/s2019/hair_presentation_final.pdf
11. Huang, Hullin, Hanika. A Microfacet-based Hair Scattering Model. CGF 41(4) (EGSR 2022). https://cg.ivd.kit.edu/microfacet-hair.php
12. Zhu, Zhao, Wang, Xu, Yan. Practical Level-of-Detail Aggregation of Fur Appearance. ACM TOG 41(4), 2022. https://sites.cs.ucsb.edu/~lingqi/publications/paper_fur_aggregation.pdf
13. Huang, Zhou, Lin, Zhu, Yan, Wu. Real-time Level-of-detail Strand-based Rendering. CGF 44(4) (EGSR 2025). https://sites.cs.ucsb.edu/~lingqi/publications/paper_egsr25_hairlod.pdf (preprint: https://arxiv.org/abs/2405.10565)
14. Wei, Song. Real-Time Far-Field BCSDF Filtering. J. Imaging 11(5):158, 2025. https://pmc.ncbi.nlm.nih.gov/articles/PMC12112949/
15. Gerard. Fast Real-Time Shading for Polygonal Hair. arXiv:2302.06468, 2023. https://arxiv.org/abs/2302.06468
16. Lipp, Jarabo, Wimmer, Bode. High-Performance Real-Time Implicit Strand-Based Hair Rendering via Software Rasterization. PACMCGIT 9(4), I3D 2026. https://arxiv.org/abs/2607.04230
17. Pharr, Jakob, Humphreys. PBR 4th ed., §9.9 Scattering from Hair. https://pbr-book.org/4ed/Reflection_Models/Scattering_from_Hair
18. pbrt-v4 file format (hair material, curve shape). https://pbrt.org/fileformat-v4
19. Pharr. The Implementation of a Hair Scattering Model (2016). https://pbrt.org/hair.pdf
20. Blender Manual: Principled Hair BSDF. https://docs.blender.org/manual/en/latest/render/shader_nodes/shader/hair_principled.html ; Cycles PR #105600 https://projects.blender.org/blender/blender/pulls/105600
21. Andersson et al. ꟻLIP: A Difference Evaluator for Alternating Images. PACMCGIT 3(2), 2020. https://research.nvidia.com/publication/flip ; https://github.com/NVlabs/flip
