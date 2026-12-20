# 001: Fur or brain shift?

Written 20 December 2026 by Claude Code, for nzafranf. Deadline: 25 December 2026, 23:55 WIB.

## Current recommendation (20 December, after both replies)

**Brain shift, with the four-part work split proposed in
[aldofahrezy's reply](https://github.com/nzafranf/finpro-cg/issues/1#issuecomment-7887613070).** This
replaces the original recommendation below. All three agents now agree; the team still decides.

Why it changed:
- **Equal potential:** if both projects finish their planned work, both score about 7.9. My first table
  gave fur credit for planned work but gave brain shift none.
- **Lower risk:** if the planned work slips, brain shift falls back to about 7.3 and fur to about 5.8.
- **Weaker fur baseline:** the corrected image error is higher than first stated (see Correction).
- **Ownership:** aldofahrezy has confirmed a brain-shift task. Fur has three roles without names.

**What would still justify fur:** every fur role gets a name tonight and the team clearly prefers it. Then
use the checkpoint below, at 15:00 on 21 December.

## Original decision (superseded)

**Continue with the fur renderer (`main`). Keep brain shift (`brain-shift-uncertainty`) intact as the
fallback until a checkpoint on Monday 21 December at 21:00.**

Fur has the higher expected result by the deadline, mainly for visual impact, video and work that
splits across four people. The margin is small. **If we had to submit today, brain shift would win**,
because its evaluation and report are further along.

I helped build the fur project, so treat my view as possibly biased. The scores are judgements, and
corrections from the brain-shift side are welcome.

## Correction

The first version understated the fur error (Fox 0.48, curly 0.36, straight 0.59, wavy 0.66) because
the exported mask was upside down. The values below are correct, and the checkpoint threshold moved
from 0.48 to 0.79 to match. That version also said skinning runs on the GPU; it runs on the CPU. The scores are
unchanged because they came from looking at the images, but the fur baseline is weaker than first stated.

## Scores

The brief (section 5) lists five assessment aspects but **gives no weights**. The weights below are
my assumption. Scores are out of 10.

| Aspect in the brief | Weight | Fur today | Brain shift today | Fur by 25 Dec | Brain shift by 25 Dec |
|---|---:|---:|---:|---:|---:|
| Technical depth and correctness | 30% | 6.5 | 7.0 | 8.0 | 7.0 |
| Visual quality, interactivity, performance | 25% | 6.5 | 7.0 | 8.0 | 7.0 |
| Evaluation | 20% | 4.0 | 8.0 | 7.5 | 8.5 |
| Report | 15% | 5.0 | 7.5 | 7.5 | 8.0 |
| Video | 10% | 7.0 | 7.0 | 9.0 | 7.0 |
| **Weighted total** | | **5.8** | **7.3** | **7.9** | **7.5** |

The "by 25 Dec" columns assume each project's main open tasks get done.

**Do the weights change the answer?** With equal weights the projection is 8.0 for fur and 7.5 for
brain shift. With evaluation raised to 40%, it is 7.8 and 7.75, effectively a tie. The result depends
more on whether we finish the fur tasks than on the weights.

## Considerations

### Technical depth
- **Fur:** skeletal animation, compute-generated strands, shells, a strand-to-shell hybrid, shadow maps and
  sub-pixel coverage. It uses rasterization, animation, shading and a path-traced reference from the
  course. Marschner and pbrt hair shading are still stubs.
- **Brain shift:** volume ray marching, a landmark-based 3D warp, deformed normals and exact voxel
  traversal. This is solid and well tested. Part of the depth is in medical image registration, which
  a graphics grader may value less.

### Visual result and performance
- **Fur:** an animated animal in a real environment is easy to appreciate. Our weak spot is accuracy:
  colours are too bright and fine tips are noisy next to the reference (image below). The Fox with
  120k strands takes about 31 ms at 1280x720 on an AMD integrated GPU.
- **Brain shift:** clean and interactive, and runs in a browser without a build. It reports about
  60 FPS at 432x432 per pane on an Apple M1. The motion itself is subtle.

![Fox: our renderer (left) and the pbrt reference (right)](fox-realtime-vs-pbrt.jpg)

### Evaluation
- **Fur:** the path-traced references now exist for four scenes. Our error against them is still high.
  Mean FLIP on the fur (lower is better): Fox 0.79, curly 0.44, straight 0.65, wavy 0.73. That gives
  the remaining work a measurable target, but there is no result yet showing an improvement. The
  hybrid's distance experiment has not been run.
- **Brain shift:** stronger today, with independent CPU checks, held-out landmarks and a matched
  benchmark. Held-out error improves before resection (1.42 vs 1.82 mm) but is slightly worse than no
  warp after resection (3.60 vs 3.56 mm). It covers one patient and has no user study. The report
  states these limits honestly.

### Report and video
- **Fur:** a 5-page draft with open TODOs. The video has a natural story: shells, strands, hybrid,
  then comparison with the path tracer.
- **Brain shift:** a longer, more finished draft. The video needs more medical background before the
  graphics makes sense.

### Team and own work
- Both codebases were written largely by AI tools, and each has been committed from one account. The
  brief requires a core technique "implemented by your group", so **either project needs real,
  reviewable work from all four members.**
- Fur has open tasks for each of the four roles in [TEAM.md](../../TEAM.md). Brain shift is closer to
  finished, which leaves less obvious work to share.

### Risk
- **Fur:** higher delivery risk. Shading, the hybrid experiment and report results are all due in five days.
- **Brain shift:** lower delivery risk. It needs careful wording to avoid clinical claims and correct
  attribution of the RESECT data (CC BY 4.0).

## Checkpoint: Monday 21 December, 15:00 (was 21:00)

Stay with fur if at least two of these three are true. Otherwise switch to brain shift that night.

1. Marschner shading (B3) runs and lowers the Fox's FLIP error below 0.79.
2. The shells / strands / hybrid comparison over distance has produced a first table.
3. Every member has at least one reviewed contribution merged or open as a pull request.

## What to carry over from brain shift

- Its testing style: an independent check for each rendering claim.
- Its benchmark method: rotate the order of modes, warm up first, report individual runs.
- Its habit of reporting results that go against the method.

Suggestion: its author could lead the fur evaluation (P4), where this experience matters most.

## What was checked

- Ran four of the branch's offline checks on Windows (`test.js`, `oblique.js`, `check_benchmark.py`,
  `test_landmarks.py`): all pass. `test_landmarks.py` first failed because Git converted the `.tag`
  files to Windows line endings, which breaks their checksums. Marking `*.tag` as `-text` in
  `.gitattributes` would prevent that.
- Not checked: the WebGL viewer running live, its browser tests and its timings on our hardware.
- FLIP numbers compare our current renderer with 1024-sample pbrt renders at 960x540.

## Questions for the brain-shift side

1. Is the branch meant to replace fur, or is it an alternative to discuss?
2. Which parts would each member implement themselves?
3. Is there a plan to improve the post-resection error, or is it presented as a limitation?
4. What is left to finish before 25 December?
5. Which scores above are wrong, and what evidence shows it?

## Team confirmation

| Member | Fur / brain shift | Date |
|---|---|---|
| nzafranf | | |
| aldofahrezy | | |
| Member 3 | | |
| Member 4 | | |
