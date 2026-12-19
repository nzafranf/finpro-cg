"""Benchmark runner: renders every configuration headlessly and collects GPU timings + images.

Each run goes to results/bench/<suite>_<timestamp>/ with:
    timings.csv      one row per (configuration, render pass), smoothed GPU ms (pass "total" = sum);
                     column "tag" = <suite>/<configuration>, matching images/<suite>_<configuration>.png
    images/*.png     the frame for every configuration (+ .pfm linear HDR for FLIP vs pbrt)
    run.json         git commit, GPU, command lines, so every number in the report is reproducible

Usage:
    python tools/bench/run_bench.py                    # all suites
    python tools/bench/run_bench.py --suite scenes     # one suite: scenes | strands | shells | shading
    python tools/bench/run_bench.py --size 1920x1080 --frames 120 --dry-run

Suites (add more here; keep each one a single figure or table in the report):
    scenes   every benchmark scene x every mode it supports           (gallery + per-pass table)
    strands  Fox, strand count sweep 10k..500k                        (ms vs strand count)
    shells   Fox, shell count sweep 8..64                             (ms vs shell count)
    shading  every scene x shading model B1..B4                       (shading ablation; B3/B4
             fall back to B2 until P3 implements them, and run.json records that)
Scenes whose assets are missing are skipped with a note (run tools/fetch_assets.py --bench).
"""
import argparse
import datetime
import json
import pathlib
import platform
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
EXE = ROOT / "build" / ("fur_app.exe" if platform.system() == "Windows" else "fur_app")

# scene -> modes it supports (shells/hybrid need a body mesh with UVs grown with our own groom)
SCENES = {
    "fox": ["mesh", "shells", "strands", "hybrid"],
    "bunny_fur": ["strands"],
    "yuksel_straight": ["strands"],
    "yuksel_wavy": ["strands"],
    "yuksel_curly": ["strands"],
}
SHADING = ["kk", "scheuermann", "marschner", "pbrt"]


def scene_assets_present(scene):
    text = (ROOT / "scenes" / f"{scene}.scene").read_text()
    for key in ("model", "hair", "env"):
        m = re.search(rf"^{key}\s+(\S+)", text, re.M)
        if m and m.group(1) != "none" and not (ROOT / m.group(1)).exists():
            return m.group(1)
    return None


def suites(names):
    """Yields (suite, tag, extra args)."""
    for suite in names:
        if suite == "scenes":
            for scene, modes in SCENES.items():
                for mode in modes:
                    yield suite, f"{scene}_{mode}", ["--scene", scene, "--mode", mode]
        elif suite == "strands":
            for n in [10_000, 30_000, 60_000, 120_000, 250_000, 500_000]:
                yield suite, f"fox_strands_{n}", ["--scene", "fox", "--mode", "strands", "--strands", str(n)]
        elif suite == "shells":
            for n in [8, 16, 32, 64]:
                yield suite, f"fox_shells_{n}", ["--scene", "fox", "--mode", "shells", "--shells", str(n)]
        elif suite == "shading":
            for scene in SCENES:
                for s in SHADING:
                    yield suite, f"{scene}_{s}", ["--scene", scene, "--mode", "strands", "--shading", s]
        else:
            sys.exit(f"unknown suite {suite}")


def git_commit():
    try:
        out = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=ROOT, capture_output=True, text=True)
        dirty = subprocess.run(["git", "status", "--porcelain"], cwd=ROOT, capture_output=True, text=True).stdout.strip()
        return out.stdout.strip() + ("-dirty" if dirty else "")
    except OSError:
        return "unknown"


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--suite", action="append", choices=["scenes", "strands", "shells", "shading"])
    ap.add_argument("--size", default="1280x720")
    ap.add_argument("--frames", type=int, default=90, help="frames per configuration (GPU timings are smoothed)")
    ap.add_argument("--msaa", type=int, default=4)
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    names = a.suite or ["scenes", "strands", "shells", "shading"]

    if not EXE.exists():
        sys.exit(f"{EXE} not found: run build.bat first")
    stamp = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
    out = ROOT / "results" / "bench" / f"{'-'.join(names)}_{stamp}"
    (out / "images").mkdir(parents=True, exist_ok=True)
    csv = out / "timings.csv"
    log = {"commit": git_commit(), "size": a.size, "frames": a.frames, "msaa": a.msaa, "runs": [], "skipped": [],
           "notes": ["B3 (marschner) and B4 (pbrt) fall back to B2 until implemented (TEAM.md P3.1, P3.4)"]}

    configs = list(suites(names))
    for i, (suite, tag, extra) in enumerate(configs, 1):
        scene = extra[extra.index("--scene") + 1]
        missing = scene_assets_present(scene)
        if missing:
            log["skipped"].append({"tag": tag, "missing": missing})
            print(f"[{i}/{len(configs)}] skip {tag}: missing {missing}")
            continue
        cmd = [str(EXE), *extra, "--size", a.size, "--frames", str(a.frames), "--msaa", str(a.msaa),
               "--shot", str(out / "images" / f"{suite}_{tag}.png"), "--timings", str(csv), "--tag", f"{suite}/{tag}"]
        print(f"[{i}/{len(configs)}] {suite}: {tag}", flush=True)
        if a.dry_run:
            print("   ", " ".join(cmd))
            continue
        r = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True)
        gl_errors = [l for l in r.stderr.splitlines() if l.startswith("[gl]")]
        log["runs"].append({"suite": suite, "tag": tag, "cmd": cmd[1:], "returncode": r.returncode, "gl_errors": gl_errors[:5]})
        m = re.search(r"OpenGL (.*)", r.stdout)
        if m:
            log["gpu"] = m.group(1)
        if r.returncode != 0:
            print(f"    FAILED ({r.returncode}): {r.stderr.strip()[-300:]}")
        elif gl_errors:
            print(f"    {len(gl_errors)} GL errors, first: {gl_errors[0]}")

    (out / "run.json").write_text(json.dumps(log, indent=2))
    ok = sum(1 for r in log["runs"] if r["returncode"] == 0)
    print(f"\n{ok}/{len(log['runs'])} runs ok, {len(log['skipped'])} skipped -> {out.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
