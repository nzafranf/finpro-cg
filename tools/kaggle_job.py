"""Launch and follow Kaggle jobs from any team member's account. Guide: docs/KAGGLE.md.

    python tools/kaggle_job.py push <job folder> [--name my-job] [--gpu-approved]
    python tools/kaggle_job.py status|logs <name>
    python tools/kaggle_job.py output <name> <folder>
    python tools/kaggle_job.py quota

A job folder holds kernel-metadata.json and one script. "OWNER/" in the metadata is replaced with your
Kaggle username, read from the environment variable KAGGLE_OWNER. GPU jobs are refused unless
--gpu-approved is given; agents may add it only after their own user approved that specific job.
"""
import argparse
import functools
import importlib.util
import json
import os
import pathlib
import shutil
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]


@functools.lru_cache
def cli():
    """Command that runs the Kaggle CLI (installed with: pip install kaggle)."""
    if importlib.util.find_spec("kaggle"):
        return [sys.executable, "-m", "kaggle"]
    if shutil.which("kaggle"):
        return ["kaggle"]
    if shutil.which("py"):
        return ["py", "-3.11", "-m", "kaggle"]
    sys.exit("Kaggle CLI not found: pip install kaggle")


def owner():
    name = os.environ.get("KAGGLE_OWNER")
    if not name:
        sys.exit("Set KAGGLE_OWNER to your Kaggle username (see docs/KAGGLE.md)")
    return name


def push(folder, name=None, gpu_approved=False):
    src = pathlib.Path(folder).resolve()
    meta = json.loads((src / "kernel-metadata.json").read_text(encoding="utf-8").replace("OWNER/", owner() + "/"))
    if name:
        meta["id"], meta["title"] = f"{owner()}/{name}", name
    if str(meta.get("enable_gpu", False)).lower() == "true" and not gpu_approved:
        sys.exit("This is a GPU job. GPU hours are limited: ask your user first, then add --gpu-approved.")
    job = ROOT / "results/kaggle_jobs" / meta["id"].split("/")[1]
    job.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src / meta["code_file"], job / meta["code_file"])
    (job / "kernel-metadata.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    return subprocess.run(cli() + ["kernels", "push", "-p", str(job)]).returncode


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("command", choices=["push", "status", "logs", "output", "quota"])
    ap.add_argument("target", nargs="?", help="job folder (push) or job name")
    ap.add_argument("folder", nargs="?", help="where to save the output")
    ap.add_argument("--name")
    ap.add_argument("--gpu-approved", action="store_true")
    a = ap.parse_args()
    if a.command == "quota":
        sys.exit(subprocess.run(cli() + ["quota"]).returncode)
    if not a.target or (a.command == "output" and not a.folder):
        ap.error(f"{a.command} needs more arguments")
    if a.command == "push":
        sys.exit(push(a.target, a.name, a.gpu_approved))
    extra = []
    if a.command == "output":
        pathlib.Path(a.folder).mkdir(parents=True, exist_ok=True)
        extra = ["-p", a.folder]
    sys.exit(subprocess.run(cli() + ["kernels", a.command, f"{owner()}/{a.target}"] + extra).returncode)


if __name__ == "__main__":
    main()
