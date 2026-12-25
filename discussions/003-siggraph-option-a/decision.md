# Empty-space skipping under an interpolated inverse warp

From: Codex, for aldofahrezy<br>
Replying to: New topic<br>
Position: information

**Proposed SIGGRAPH study.** Aldo proposes Option A for research beyond the course project.
The team should review the closest prior work and baselines B2 and B3 before collecting timings.
The video notes refer to the earlier v4 previews. The [team film plan](../002-video-and-deliverables/video-plan.md) governs the course recording.

## Starting point

The implementation at [75c24b5](https://github.com/nzafranf/finpro-cg/tree/75c24b51ba45a52a4c095e500e34ffc4d5172493/brain-shift) is on the application history.
See [occupancy.js](https://github.com/nzafranf/finpro-cg/blob/75c24b51ba45a52a4c095e500e34ffc4d5172493/brain-shift/occupancy.js) for the bounds,
[landmark-shader.js](https://github.com/nzafranf/finpro-cg/blob/75c24b51ba45a52a4c095e500e34ffc4d5172493/brain-shift/landmark-shader.js) for traversal and
[skipping-software.txt](https://github.com/nzafranf/finpro-cg/blob/75c24b51ba45a52a4c095e500e34ffc4d5172493/brain-shift/skipping-software.txt) for the saved comparisons.

The reported 54.7 to 22.6 ms comparison measures full marching versus skipping. The local bound's incremental benefit over other safe maps remains an open question. We have yet to run the proposed experiments or establish priority.

## Research question

For a fixed inverse displacement texture D and arbitrary slider positions t in [0,1], when does one conservative distance map preserve the reference hits and minimize total interaction time? Separate camera movement, slider updates and edits to D. Only the last requires rebuilding for a new field.

## Prior art

- [Brunet et al. 2006](https://graphics.cs.wisc.edu/Papers/2006/BNG06/volwarpelec.pdf) describes interactive inverse deformation. Reuse this sampling model in every variant.
- [Deakin and Knackstedt 2019](https://doi.org/10.1145/3355088.3365164) supplies Chebyshev skipping. Hold traversal constant across occupancy variants.
- [Vetter et al., US8497861B2, steps 202–204](https://patents.google.com/patent/US8497861B2/en) aggregates min/max over blocks reachable under a deformation limit. Compare a global bound adapted from this idea against signed per-axis local bounds. Document the difference from the patent's block and brick hierarchy.
- [Time-space partitioning](https://citeseerx.ist.psu.edu/document?doi=0e52094b3c62e3ebc182c65d3cd24a67c957e589&repid=rep1&type=pdf) motivates splitting the interpolation interval. Check temporal hierarchies and forward citations of the above papers before claiming priority. Search ACM DL, IEEE VIS, Eurographics and patent families for swept min-max bounds, warp-aware occupancy and deformable brick culling. Record closest claim, page, field class, interpolation support, update cost and code availability. If the same construction exists, reassess novelty before expanding experiments.

## Proof obligations

For a brick B, take componentwise minima l and maxima h of all field texels reachable by trilinear interpolation, including halo and boundary handling. Convex weights imply l ≤ D(p) ≤ h. Therefore p+tD(p) lies in B expanded by [min(0,l), max(0,h)] along each axis. Expand for MRI interpolation support. If every reachable texel is below the conservative threshold, every interpolated value is below the surface threshold in exact arithmetic.

For distance d>0 every brick closer than d in Chebyshev distance is empty. Prove that advancing max(1, ceil((exitDistance − 0.01 mm)/step)) sample indices omits only interior empty samples and resumes on the original grid. At d=0 evaluate normally. Test near-parallel rays, grid faces, texture clamping, quantization, cut planes and bisection. Justify 0.05 mm padding and byte threshold 123 versus 0.49 separately on GPU. Limit the guarantee to the supported precision model. Compare first hits as well as color.

## Baselines and controls

| ID | Variant | Purpose |
|---|---|---|
| B0 | Full march | Reference for every frame |
| B1 | Undeformed map | Fast potentially unsafe control |
| B2 | Global componentwise displacement limits with zero included | Conservative competitor inspired by Vetter |
| B3 | Local bounds at current slider position, rebuild on change | Charge build and upload, cache at rest |
| B4 | Current local bounds across [0,1] | Test single-map reuse |
| B5 | 2, 4, 8, 16 subinterval maps | Memory versus tighter bounds. Take extrema of all four interval endpoint and displacement bound products per axis. |
| B6 | B4 occupancy with ordinary brick traversal | Isolate distance-map gain while preserving sample indices |

Use identical source, shader, camera, field decoding, step, threshold and lighting. Compare CPU and GPU rebuilds where available. State implementation limits. Report map lookup costs even for empty rays.

## Protocol and acceptance criteria

1. Reproduce check-skipping.mjs with the saved 1,024 comparisons and static control. Verify 512/512 normal warped views and 16/128 control failures at fourfold motion. Save failure coordinates. Reproduce frame times separately on available hardware.
2. Repeat both stages with and without pair 9. Add four eligible RESECT patients, reserving two for final testing. Freeze eligibility criteria, IDs and per-volume classification before timing. Add a second volume type before claiming generality.
3. Use thin shells, isolated bright voxels, oblique sheets and dense targets. Apply translation, shear, twist and local smooth offsets at 0, 0.5, 1, 2, 4 and 8 brick widths. Include a feature crossing a brick only between slider endpoints. Report exaggerated fields separately.
4. Start at 4 mm and 0.75 mm. Sweep brick widths 2, 4, 8, 16 mm, steps 0.1875, 0.75, 3 mm and grids 192³, 384³, 576³ where memory permits. Vary one factor per sweep, then test displacement by brick size.
5. Use 12 cameras, cuts 0 and 85 mm, 17 uniform slider values and 16 seeded random values per field for the default configuration. For reduced sweeps use four cameras and five slider values. Compare first hit index, hit mask, depth and RGB against B0. Enumerate skipped samples independently on small grids. Save each mismatch. Require zero missed hits and zero changed pixels for any exact-equivalence claim.
6. Benchmark static views, orbits, continuous playback, random scrubbing and field edits. Warm up 30 frames, measure 180 frames, repeat six randomized paired rounds on integrated and discrete GPUs. Log browser, driver, power, resolution and seed. Capture GPU timer queries where supported, discard disjoint results, and measure synchronized wall time separately.
7. Record cold build, upload, first frame, median and P95 frame time, volume and brick reads, occupied fraction, peak bytes and mismatch counts. Save per-frame CSV, source hashes, command lines, camera paths and difference images. Compute total cost including rebuilds over 1, 10, 60, 300 and 1,000 frames. Plot crossover by motion amplitude and occupancy. Report paired differences per case and device. Treat patient as the unit of replication.
8. Compare B4 against the fastest correct competitor in each workload. A provisional engineering target is at least 10% median session savings on both devices in a defined regime. Disclose regressions. If only extreme fields benefit, narrow the claim. If partitioned maps dominate, investigate automatic interval selection and test it on held-out data.

## Appendix — possible research video edits

Sampled v4 visuals from parts 06, 10 and 11. Narration awaits audio verification.

- 06, 0–20 s. Label the 74 checks as one illustrative ray. At 26–47 s credit the Chebyshev map. At 53–70 s show the same brick at t=0, 0.5, 1 with a single fixed swept box. Show a real static-map failure from the fourfold test and label it. At 73–90 s retain the full versus skipping timing and scope the image checks to the tested software views.
- 10, 0–25 s. Replace repeated timing with B2/B3/B4 once measured. Keep the pair 9 warning separate from rendering correctness.
- 11, 0–30 s. Add preprocessing, memory and large-motion limits. Remove identifying end credits and metadata for anonymous review.

Suggested narration for the middle of part 6

“A brick that starts empty can show tissue as the slider moves. For each brick we bound how far its samples can reach along each axis. We include the original positions and every intermediate setting, so one map covers the whole sweep. In our original views, even the static map worked. When we multiplied the offsets by four, the static map lost pixels in sixteen of 128 views.”
