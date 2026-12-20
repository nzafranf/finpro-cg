"""Template Kaggle job: copy this folder, rename the job in kernel-metadata.json, replace experiment()."""
import json
import os
import pathlib
import shutil
import time

INPUT = pathlib.Path("/kaggle/input")      # attached datasets and other jobs' outputs (read-only)
WORK = pathlib.Path("/kaggle/working")     # everything here becomes the downloadable output
TMP = pathlib.Path("/kaggle/tmp")          # scratch space, not kept
TIME_BUDGET_S = 10 * 60                    # stop starting new work after this (sessions end at 12 h)


def find(name):
    """Search for an input file: mount paths differ between datasets and job outputs."""
    hits = sorted(INPUT.rglob(name))
    if not hits:
        raise FileNotFoundError(f"{name} not found under {INPUT}")
    return hits[0]


def experiment(n):
    import numpy as np
    a = np.random.default_rng(0).random((n, n))
    t0 = time.perf_counter()
    a @ a
    return {"n": n, "seconds": round(time.perf_counter() - t0, 4)}


def main():
    start = time.time()
    TMP.mkdir(parents=True, exist_ok=True)
    summary = {"cpus": os.cpu_count(), "free_gb": round(shutil.disk_usage(WORK).free / 1e9, 1), "results": []}
    for n in (500, 1000, 2000):
        if time.time() - start > TIME_BUDGET_S:
            summary["stopped"] = "time budget"
            break
        summary["results"].append(experiment(n))
        # save after every step, so a crash or timeout keeps the finished work
        (WORK / "summary.json").write_text(json.dumps(summary, indent=2))
        print(summary["results"][-1], flush=True)


if __name__ == "__main__":
    main()
