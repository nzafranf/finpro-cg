"""Kaggle job: build pbrt-v4 (GPU/OptiX if possible, else CPU) and smoke-test it on bunny-fur.

Outputs in /kaggle/working (kept as the kernel's output, reused by the render kernel):
    pbrt-bin/pbrt, pbrt-bin/imgtool   built binaries (+ any shared libs they need)
    build_summary.json                 what was built (gpu or cpu), versions, timings
    smoke/bunny-fur.png|.exr           low-sample render of the official bunny-fur scene
    build_log.txt                      full log
"""
import json
import os
import pathlib
import shutil
import subprocess
import time

W = pathlib.Path("/kaggle/working")
SRC = pathlib.Path("/kaggle/tmp/pbrt-v4")
LOG = W / "build_log.txt"
summary = {"steps": []}


def run(cmd, cwd=None, check=True, timeout=None):
    t0 = time.time()
    with open(LOG, "a") as log:
        log.write(f"\n$ {cmd}\n")
        log.flush()
        r = subprocess.run(cmd, shell=True, cwd=cwd, stdout=log, stderr=subprocess.STDOUT, timeout=timeout)
    dt = time.time() - t0
    summary["steps"].append({"cmd": cmd[:200], "rc": r.returncode, "seconds": round(dt, 1)})
    print(f"[{r.returncode}] {dt:7.1f}s  {cmd[:120]}", flush=True)
    if check and r.returncode != 0:
        raise RuntimeError(f"failed: {cmd}")
    return r.returncode


def capture(cmd):
    return subprocess.run(cmd, shell=True, capture_output=True, text=True).stdout.strip()


def main():
    W.mkdir(exist_ok=True)
    LOG.write_text("")
    summary["nvidia_smi"] = capture("nvidia-smi --query-gpu=name,driver_version --format=csv,noheader")
    summary["nvcc"] = capture("nvcc --version | tail -n 2")
    summary["optix_runtime"] = capture("ldconfig -p | grep -i optix; ls /usr/lib/x86_64-linux-gnu | grep -i optix")
    summary["cpus"] = os.cpu_count()
    print(json.dumps(summary, indent=1), flush=True)

    # pbrt-v4's CMake always looks for OpenGL/X11 (its optional interactive viewer uses GLFW)
    run("apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -q libgl1-mesa-dev libglu1-mesa-dev "
        "libxrandr-dev libxinerama-dev libxcursor-dev libxi-dev libx11-dev", check=False)
    SRC.parent.mkdir(parents=True, exist_ok=True)
    run(f"git clone --recursive --depth 1 --shallow-submodules https://github.com/mmp/pbrt-v4.git {SRC}")
    summary["pbrt_commit"] = capture(f"git -C {SRC} rev-parse --short HEAD")

    built = None
    # ---- GPU build (needs OptiX headers + the driver's OptiX runtime inside the container)
    if summary["optix_runtime"]:
        rc = run("git clone --depth 1 https://github.com/NVIDIA/optix-dev.git /kaggle/tmp/optix", check=False)
        if rc == 0:
            b = SRC / "build-gpu"
            rc = run(f"cmake -S {SRC} -B {b} -DCMAKE_BUILD_TYPE=Release -DGLFW_BUILD_WAYLAND=OFF -DPBRT_OPTIX_PATH=/kaggle/tmp/optix "
                     f"-DPBRT_OPTIX7_PATH=/kaggle/tmp/optix -DPBRT_GPU_SHADER_MODEL=sm_75", check=False)
            if rc == 0:
                rc = run(f"cmake --build {b} -j {os.cpu_count()} --target pbrt_exe imgtool", check=False, timeout=5400)
            if rc == 0 and (b / "pbrt").exists():
                built = ("gpu", b)
    else:
        print("no OptiX runtime in the container: GPU build skipped", flush=True)

    # ---- CPU fallback
    if built is None:
        b = SRC / "build-cpu"
        run(f"cmake -S {SRC} -B {b} -DCMAKE_BUILD_TYPE=Release -DGLFW_BUILD_WAYLAND=OFF -DPBRT_OPTIX7_PATH= -DPBRT_BUILD_GPU_RENDERER=OFF")
        run(f"cmake --build {b} -j {os.cpu_count()} --target pbrt_exe imgtool", timeout=5400)
        built = ("cpu", b)

    kind, b = built
    summary["built"] = kind
    out = W / "pbrt-bin"
    out.mkdir(exist_ok=True)
    for exe in ("pbrt", "imgtool"):
        shutil.copy2(b / exe, out / exe)
    summary["ldd_pbrt"] = capture(f"ldd {out / 'pbrt'}")

    # ---- smoke test: official bunny-fur at low spp
    scene = pathlib.Path("/kaggle/tmp/scenes")
    run(f"git clone --depth 1 --filter=blob:none --sparse https://github.com/mmp/pbrt-v4-scenes.git {scene}")
    run("git sparse-checkout set bunny-fur", cwd=scene)
    smoke = W / "smoke"
    smoke.mkdir(exist_ok=True)
    gpu = "--gpu" if kind == "gpu" else ""
    t0 = time.time()
    rc = run(f"{out / 'pbrt'} {gpu} --spp 16 --outfile {smoke / 'bunny-fur.exr'} bunny-fur.pbrt",
             cwd=scene / "bunny-fur", check=False, timeout=3600)
    summary["smoke"] = {"rc": rc, "seconds": round(time.time() - t0, 1), "spp": 16}
    if rc == 0:
        run(f"{out / 'imgtool'} convert --outfile {smoke / 'bunny-fur.png'} {smoke / 'bunny-fur.exr'}", check=False)

    (W / "build_summary.json").write_text(json.dumps(summary, indent=2))
    print(json.dumps({k: summary[k] for k in ("built", "smoke", "pbrt_commit")}, indent=1))


if __name__ == "__main__":
    try:
        main()
    finally:
        (W / "build_summary.json").write_text(json.dumps(summary, indent=2))
