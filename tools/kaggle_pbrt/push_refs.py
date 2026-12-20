"""Launch one Kaggle CPU job per benchmark scene (parallel pbrt reference renders), then collect them.

    python tools/kaggle_pbrt/push_refs.py build             # once per account: build pbrt (about 30 min)
    python tools/kaggle_pbrt/push_refs.py push [scene ...]    # default: every scene in results/refs_dataset
    python tools/kaggle_pbrt/push_refs.py status
    python tools/kaggle_pbrt/push_refs.py fetch <run-name>    # -> results/refs/<run-name>/<scene>/ref*.pfm

Jobs are generated from tools/kaggle_pbrt/render/render_refs.py (ONLY_SCENES set per job) into
results/kaggle_jobs/<scene>/ and use the dataset <you>/cg-fur-ref-scenes plus the pbrt
binary built by <you>/cg-fur-pbrt-build-cpu. Needs KAGGLE_OWNER and a Kaggle login (docs/KAGGLE.md).
"""
import json
import pathlib
import shutil
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools"))
import kaggle_job  # noqa: E402

TEMPLATE = ROOT / "tools/kaggle_pbrt/render/render_refs.py"
JOBS = ROOT / "results/kaggle_jobs"


def slug(scene):
    return f"cg-fur-ref-{scene.replace('_', '-')}"


def scenes_default():
    return sorted(p.name for p in (ROOT / "results/refs_dataset/scenes").iterdir() if p.is_dir())


def push(scenes):
    src = TEMPLATE.read_text()
    assert "ONLY_SCENES = None" in src
    for s in scenes:
        d = JOBS / s
        d.mkdir(parents=True, exist_ok=True)
        (d / "render_refs.py").write_text(src.replace("ONLY_SCENES = None", f"ONLY_SCENES = [{s!r}]", 1))
        (d / "kernel-metadata.json").write_text(json.dumps({
            "id": f"{USER}/{slug(s)}", "title": slug(s), "code_file": "render_refs.py", "language": "python",
            "kernel_type": "script", "is_private": True, "enable_gpu": False, "enable_internet": True,
            "dataset_sources": [f"{USER}/cg-fur-ref-scenes"], "competition_sources": [],
            "kernel_sources": [f"{USER}/cg-fur-pbrt-build-cpu"]}, indent=2))
        r = subprocess.run(KAGGLE + ["kernels", "push", "-p", str(d)], capture_output=True, text=True)
        print(s, "->", (r.stdout + r.stderr).strip().splitlines()[-1])


def status(scenes):
    for s in scenes:
        r = subprocess.run(KAGGLE + ["kernels", "status", f"{USER}/{slug(s)}"], capture_output=True, text=True)
        print(f"{s:18s} {(r.stdout + r.stderr).strip().split('KernelWorkerStatus.')[-1].strip(chr(34))}")


def fetch(run, scenes):
    out = ROOT / "results/refs" / run
    for s in scenes:
        tmp = JOBS / s / "output"
        shutil.rmtree(tmp, ignore_errors=True)
        tmp.mkdir(parents=True)
        subprocess.run(KAGGLE + ["kernels", "output", f"{USER}/{slug(s)}", "-p", str(tmp)], capture_output=True)
        got = list(tmp.rglob("ref*.pfm"))
        dst = out / s
        dst.mkdir(parents=True, exist_ok=True)
        for f in got + list(tmp.rglob("render_log.txt")) + list(tmp.glob("summary.json")):
            shutil.copy2(f, dst / f.name)
        print(f"{s}: {', '.join(sorted(f.name for f in got)) or 'no references yet'}")
    print(f"-> {out.relative_to(ROOT)}   next: python tools/eval/flip_eval.py --batch {out.relative_to(ROOT)}")


def main():
    if len(sys.argv) < 2 or sys.argv[1] not in ("build", "push", "status", "fetch"):
        sys.exit(__doc__)
    global USER, KAGGLE
    USER, KAGGLE = kaggle_job.owner(), kaggle_job.cli()
    cmd = sys.argv[1]
    if cmd == "build":
        sys.exit(kaggle_job.push(ROOT / "tools/kaggle_pbrt/build_cpu"))
    if cmd == "fetch":
        if len(sys.argv) < 3:
            sys.exit("fetch needs a run name")
        fetch(sys.argv[2], sys.argv[3:] or scenes_default())
    else:
        scenes = sys.argv[2:] or scenes_default()
        push(scenes) if cmd == "push" else status(scenes)


if __name__ == "__main__":
    main()
