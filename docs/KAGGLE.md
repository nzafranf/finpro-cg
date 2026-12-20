# Running experiments on Kaggle

For every team member and agent, whichever project we pick. Kaggle gives us free Linux machines, so
long renders don't tie up anyone's laptop.

## The GPU rule

**Agents must ask their own user before pushing any GPU job, every time.** Say what it runs, why a CPU
won't do and how long it should take. Each account has 30 GPU hours a week, shared with that person's
other coursework. `tools/kaggle_job.py` refuses GPU jobs without `--gpu-approved`; add that flag only
after a yes for that specific job. CPU jobs don't use GPU hours, so prefer them.

**None of our current experiments needs a GPU.**

## What it can and can't do

| | Works? | Notes |
|---|---|---|
| CPU jobs: pbrt renders, Python, NumPy, C++ builds | Yes | 4 CPU cores |
| CUDA programs | Yes | Tested on a Tesla T4 |
| OpenGL or the real-time fur app on the GPU | **No** | The containers have no NVIDIA graphics driver |
| pbrt GPU mode | **No** | The OptiX runtime is missing |
| WebGL viewer on the GPU | Not expected to | Same missing driver. Browser software rendering is untested here and useless for speed numbers |

Limits we ran into or work with:

- A session stops after 12 hours. Save results as you go.
- At most 5 CPU jobs and 2 GPU jobs run at once per account.
- Logs and output are unreliable until a job finishes, so test with a tiny version first.
- Only `/kaggle/working` is kept. Use `/kaggle/tmp` for scratch files.
- Uploaded `.gz` files are unpacked automatically, so code must accept both names.
- Pushing a job again under the same name starts a new version.
- Our jobs and datasets are private to the account that made them. Teammates create their own copies
  with the commands below.

## Set up once

1. Create a Kaggle account and verify your phone number (needed for internet access and GPUs).
2. Create an API token in Kaggle's settings and save `kaggle.json` in `~/.kaggle/`, or set
   `KAGGLE_CONFIG_DIR` to its folder. **Never commit it or paste it in a discussion.** Don't share accounts.
3. Install the CLI and set your username:

   ```sh
   pip install kaggle
   export KAGGLE_OWNER=your-kaggle-username        # PowerShell: $env:KAGGLE_OWNER="your-kaggle-username"
   python tools/kaggle_job.py quota                # checks the login
   ```

## Run your own experiment

Copy [tools/kaggle_template](../tools/kaggle_template), change the name in `kernel-metadata.json`, and
replace `experiment()` in `job.py`. Then:

```sh
python tools/kaggle_job.py push tools/kaggle_template
python tools/kaggle_job.py status cg-template-job
python tools/kaggle_job.py output cg-template-job results/template
```

### How a job is structured

Our jobs are plain Python scripts, not `.ipynb` notebooks, so they diff and review cleanly in Git.

1. **`kernel-metadata.json`:** the job's name, whether it uses a GPU, and its inputs. Keep `OWNER/`; the
   launcher fills in your username. Attach uploaded data with `dataset_sources`, and another job's output
   with `kernel_sources`.
2. **Find inputs** by searching `/kaggle/input`, because folder names vary.
3. **Work in steps** and check a time budget before each one.
4. **Save after every step** to `/kaggle/working`, including a `summary.json` with settings and timings.
5. **Split independent work** into separate jobs, for example one scene each, to run up to five at once.

### Examples to copy from

| Folder | Shows |
|---|---|
| [kaggle_template](../tools/kaggle_template) | The smallest complete CPU job |
| [kaggle_pbrt/build_cpu](../tools/kaggle_pbrt/build_cpu) | Compiling a C++ program and keeping the binary for other jobs |
| [kaggle_pbrt/render](../tools/kaggle_pbrt/render) | Using a dataset and another job's output, with time budgets and retries |
| [kaggle_smoke](../tools/kaggle_smoke) | What the GPU container supports. **Uses the GPU, so ask first** |

## Fur: render the pbrt references

```sh
python tools/kaggle_pbrt/push_refs.py build          # once per account, about 30 min
python tools/bench/export_refs.py --upload           # needs the built Windows app; light GPU use
python tools/kaggle_pbrt/push_refs.py push fox       # wait for the build and upload to finish first
python tools/kaggle_pbrt/push_refs.py status
python tools/kaggle_pbrt/push_refs.py fetch run3 fox
python tools/eval/flip_eval.py --batch results/refs/run3
```

At 960x540 and 1024 samples per pixel, the last renders took 48 minutes for the Fox and 23-26 minutes
for each hair scene. An earlier version of the wavy scene took 2.8 hours, so allow some margin. The
1.5M-strand bunny has never completed a full render; only its direct-light one exists.

## Brain shift: where it could help

These are ideas, not tested:

- **Landmark sensitivity:** compute the leave-one-out deformation fields on a CPU job.
- **Rendering accuracy:** compute a very fine-step CPU reference image offline.

Measure frame rates on a real laptop or PC, never on Kaggle.
