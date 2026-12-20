"""Kaggle job: path-traced pbrt-v4 references for every exported benchmark scene.

Inputs (attached to the kernel):
    /kaggle/input/cg-fur-pbrt-build/pbrt-bin/{pbrt,imgtool}   from the build kernel (its output)
    /kaggle/input/cg-fur-ref-scenes/                          dataset made by tools/bench/export_refs.py:
        envs/<hdri>.hdr
        scenes/<scene>/{scene.pbrt, body.pbrt, fur.pbrt.gz, realtime.pfm, mask.png, meta.json, ...}

For every scene:
  1. env.pfm: the HDRI resampled into pbrt's equal-area square (EqualAreaSquareToSphere, as in
     pbrt-v4 src/pbrt/util/math.cpp) using OUR renderer's lookup (shaders/common.glsl
     dirToEquirect), so world directions map to the same radiance in both renderers. The row /
     column convention of pbrt's PFM reader is calibrated once per HDRI: the environment alone is
     rendered in 4 orientations and compared with the real-time background (mask == 0).
  2. ref_direct.pfm  (maxdepth 1: what a rasterizer with no indirect light can match)
     ref.pfm         (maxdepth 64: full multiple scattering, the ground truth)
Outputs: /kaggle/working/refs/<scene>/{ref.pfm, ref_direct.pfm, render_log.txt}, summary.json
"""
import json
import os
import pathlib
import shutil
import subprocess
import time

import numpy as np

IN = pathlib.Path("/kaggle/input")
W = pathlib.Path("/kaggle/working")
TMP = pathlib.Path("/kaggle/tmp/refs")
ONLY_SCENES = None   # set by tools/kaggle_pbrt/push_refs.py: one Kaggle job per scene, run in parallel
SPP_DIRECT = 64      # direct lighting converges fast
SPP_MIN, SPP_MAX = 16, 1024
TIME_BUDGET_S = 11 * 3600  # Kaggle sessions stop at 12 h
ENV_RES = 1024
summary = {"scenes": {}, "calibration": {}}


def find(name):
    hits = list(IN.rglob(name))
    if not hits:
        raise FileNotFoundError(name)
    return hits[0]


# ----------------------------------------------------------------------------- image io
def read_pfm(path):
    with open(path, "rb") as f:
        kind = f.readline().strip()
        w, h = map(int, f.readline().split())
        scale = float(f.readline())
        data = np.frombuffer(f.read(), dtype="<f4" if scale < 0 else ">f4")
    c = 3 if kind == b"PF" else 1
    return data.reshape(h, w, c)[::-1].astype(np.float32)  # top row first


def write_pfm(path, img):
    img = np.ascontiguousarray(img[::-1], dtype="<f4")  # PFM stores the bottom row first
    with open(path, "wb") as f:
        f.write(b"PF\n%d %d\n-1.0\n" % (img.shape[1], img.shape[0]))
        f.write(img.tobytes())


def read_hdr(path):
    import cv2
    img = cv2.imread(str(path), cv2.IMREAD_ANYDEPTH | cv2.IMREAD_COLOR)
    if img is None:
        raise RuntimeError(f"cannot read {path}")
    return img[:, :, ::-1].astype(np.float32)  # BGR -> RGB, top row first


# ----------------------------------------------------------------------------- environment
def equal_area_square_to_sphere(px, py):
    """pbrt-v4 EqualAreaSquareToSphere, vectorised. px, py in [0,1]."""
    u, v = 2 * px - 1, 2 * py - 1
    up, vp = np.abs(u), np.abs(v)
    sd = 1 - (up + vp)
    d = np.abs(sd)
    r = 1 - d
    phi = np.where(r == 0, 1.0, (vp - up) / np.where(r == 0, 1, r) + 1) * np.pi / 4
    z = np.copysign(1 - r * r, sd)
    cphi = np.copysign(np.cos(phi), u)
    sphi = np.copysign(np.sin(phi), v)
    s = r * np.sqrt(np.maximum(0.0, 2 - r * r))
    return np.stack([cphi * s, sphi * s, z], -1)


def our_lookup(equirect, dirs):
    """shaders/common.glsl: u = atan(z, x)/2pi + 0.5, v = acos(y)/pi; bilinear, wrap in u."""
    H, Wd, _ = equirect.shape
    u = np.arctan2(dirs[..., 2], dirs[..., 0]) / (2 * np.pi) + 0.5
    v = np.arccos(np.clip(dirs[..., 1], -1, 1)) / np.pi
    x = u * Wd - 0.5
    y = np.clip(v * H - 0.5, 0, H - 1)
    x0 = np.floor(x).astype(int)
    y0 = np.floor(y).astype(int)
    fx, fy = (x - x0)[..., None], (y - y0)[..., None]
    x0m, x1m = x0 % Wd, (x0 + 1) % Wd
    y1 = np.minimum(y0 + 1, H - 1)
    a = equirect[y0, x0m] * (1 - fx) + equirect[y0, x1m] * fx
    b = equirect[y1, x0m] * (1 - fx) + equirect[y1, x1m] * fx
    return a * (1 - fy) + b * fy


def make_env_variants(hdr_path, out_dir):
    eq = read_hdr(hdr_path)
    g = (np.arange(ENV_RES) + 0.5) / ENV_RES
    px, py = np.meshgrid(g, g)  # py: row index from the top
    img = our_lookup(eq, equal_area_square_to_sphere(px, py)).astype(np.float32)
    variants = {"none": img, "vflip": img[::-1], "hflip": img[:, ::-1], "both": img[::-1, ::-1]}
    paths = {}
    for k, v in variants.items():
        p = out_dir / f"env_{k}.pfm"
        write_pfm(p, v)
        paths[k] = p
    return paths


# ----------------------------------------------------------------------------- pbrt
def pbrt(exe, gpu, scene_file, outfile, spp, log, cwd):
    cmd = [str(exe), *(["--gpu"] if gpu else []), "--spp", str(spp), "--outfile", str(outfile), str(scene_file)]
    t0 = time.time()
    with open(log, "a") as f:
        f.write("$ " + " ".join(cmd) + "\n")
        f.flush()
        r = subprocess.run(cmd, cwd=cwd, stdout=f, stderr=subprocess.STDOUT)
    return r.returncode, round(time.time() - t0, 1)


def scene_variant(text, maxdepth=None, env_file=None, geometry=True, res=None):
    out = []
    for line in text.splitlines():
        if maxdepth is not None and line.startswith("Integrator"):
            line = f'Integrator "volpath" "integer maxdepth" {maxdepth}'
        if env_file is not None and '"string filename" "env.pfm"' in line:
            line = line.replace('"env.pfm"', f'"{env_file}"')
        if not geometry and (line.startswith("Include") or line.startswith('LightSource "distant"')):
            continue
        if res is not None and line.startswith("Film"):
            line = (f'Film "rgb" "integer xresolution" {res[0]} "integer yresolution" {res[1]} '
                    f'"string filename" "ref.pfm"')
        out.append(line)
    return "\n".join(out) + "\n"


def main():
    t_start = time.time()
    bin_dir = TMP / "bin"
    bin_dir.mkdir(parents=True, exist_ok=True)
    for exe in ("pbrt", "imgtool"):
        shutil.copy2(find(exe), bin_dir / exe)
        os.chmod(bin_dir / exe, 0o755)
    build = json.loads(find("build_summary.json").read_text())
    gpu = build.get("built") == "gpu"
    summary.update({"renderer": "gpu" if gpu else "cpu", "pbrt_commit": build.get("pbrt_commit"),
                    "cpus": os.cpu_count(), "only": ONLY_SCENES})
    print(f"pbrt build: {summary['renderer']}", flush=True)

    data = find("scenes").parent
    env_cache = {}
    for sdir in sorted((data / "scenes").iterdir()):
        name = sdir.name
        if ONLY_SCENES and name not in ONLY_SCENES:
            continue
        if time.time() - t_start > TIME_BUDGET_S:
            summary["scenes"][name] = {"skipped": "time budget"}
            continue
        work = TMP / name
        shutil.copytree(sdir, work, dirs_exist_ok=True)
        out = W / "refs" / name
        out.mkdir(parents=True, exist_ok=True)
        log = out / "render_log.txt"
        meta = json.loads((work / "meta.json").read_text())
        info = {"meta": meta}
        text = (work / "scene.pbrt").read_text()
        if not (work / "fur.pbrt.gz").exists() and (work / "fur.pbrt").exists():
            text = text.replace('Include "fur.pbrt.gz"', 'Include "fur.pbrt"')  # Kaggle unpacks .gz uploads

        # bunny-fur: the original curves, fetched from GitHub (not redistributed in our dataset)
        if (work / "NEEDS_BUNNY_CURVES").exists():
            url = "https://raw.githubusercontent.com/mmp/pbrt-v4-scenes/master/bunny-fur/geometry/bunny-fur-curves.pbrt.gz"
            subprocess.run(["wget", "-q", "-O", str(work / "bunny-fur-curves.pbrt.gz"), url], check=True)

        env = meta.get("env")
        if env:
            if env not in env_cache:
                edir = TMP / "envs" / env
                edir.mkdir(parents=True, exist_ok=True)
                env_cache[env] = {"paths": make_env_variants(data / "envs" / env, edir), "best": None}
            ec = env_cache[env]
            for k, p in ec["paths"].items():
                shutil.copy2(p, work / p.name)
            if ec["best"] is None:  # calibrate against this scene's real-time background
                rt = read_pfm(work / "realtime.pfm")
                import cv2
                mask = cv2.imread(str(work / "mask.png"), cv2.IMREAD_GRAYSCALE)
                bg = mask < 128 if mask is not None else np.ones(rt.shape[:2], bool)
                errs = {}
                for k in ec["paths"]:
                    f = work / f"calib_{k}.pbrt"
                    f.write_text(scene_variant(text, maxdepth=1, env_file=f"env_{k}.pfm", geometry=False))
                    rc, _ = pbrt(bin_dir / "pbrt", gpu, f, work / f"calib_{k}.pfm", 16, log, work)
                    if rc == 0:
                        img = read_pfm(work / f"calib_{k}.pfm")
                        a = np.log1p(np.maximum(img[bg], 0) * meta.get("exposure", 1))
                        b = np.log1p(np.maximum(rt[bg], 0) * meta.get("exposure", 1))
                        errs[k] = float(np.mean(np.abs(a - b)))
                ec["best"] = min(errs, key=errs.get) if errs else "none"
                summary["calibration"][env] = {"errors": errs, "best": ec["best"], "calibrated_on": name}
                print(f"env {env}: orientation errors {errs} -> {ec['best']}", flush=True)
            shutil.copy2(work / f"env_{ec['best']}.pfm", work / "env.pfm")

        # Direct lighting first; its time per sample sets the sample count of the full render so it fits
        # the session (full paths assumed 4x the cost per sample of direct-only, rounded down to 2^k).
        f = work / "ref_direct.pbrt"
        f.write_text(scene_variant(text, maxdepth=1))
        rc, secs = pbrt(bin_dir / "pbrt", gpu, f, out / "ref_direct.pfm", SPP_DIRECT, log, work)
        info["ref_direct"] = {"rc": rc, "seconds": secs, "spp": SPP_DIRECT, "maxdepth": 1}
        print(f"{name} ref_direct: rc={rc} {secs}s", flush=True)
        remaining = TIME_BUDGET_S - (time.time() - t_start)
        per_spp = max(secs, 1.0) / SPP_DIRECT * 4.0
        spp = SPP_MIN
        while spp * 2 <= SPP_MAX and spp * 2 * per_spp < 0.85 * remaining:
            spp *= 2
        f = work / "ref.pbrt"
        f.write_text(scene_variant(text, maxdepth=64))
        rc, secs = pbrt(bin_dir / "pbrt", gpu, f, out / "ref.pfm", spp, log, work)
        info["ref"] = {"rc": rc, "seconds": secs, "spp": spp, "maxdepth": 64}
        print(f"{name} ref: rc={rc} {secs}s at {spp} spp", flush=True)
        if rc != 0:  # run1: the fox crashed (SIGSEGV) at maxdepth 64; retry once with fewer bounces
            remaining = TIME_BUDGET_S - (time.time() - t_start)
            spp2 = SPP_MIN
            while spp2 * 2 <= SPP_MAX and spp2 * 2 * per_spp < 0.85 * remaining:
                spp2 *= 2
            f.write_text(scene_variant(text, maxdepth=24))
            rc, secs = pbrt(bin_dir / "pbrt", gpu, f, out / "ref.pfm", spp2, log, work)
            info["ref_retry"] = {"rc": rc, "seconds": secs, "spp": spp2, "maxdepth": 24}
            print(f"{name} ref retry: rc={rc} {secs}s at {spp2} spp, maxdepth 24", flush=True)
        summary["scenes"][name] = info
        (W / "summary.json").write_text(json.dumps(summary, indent=2))

    summary["total_seconds"] = round(time.time() - t_start, 1)
    (W / "summary.json").write_text(json.dumps(summary, indent=2))
    print(json.dumps(summary, indent=1))


if __name__ == "__main__":
    main()
