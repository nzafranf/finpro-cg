"""Export every benchmark scene for pbrt and package them as the Kaggle dataset `cg-fur-ref-scenes`.

For each scene this runs fur_app headlessly (few frames, ground catcher off) with --export-pbrt,
which writes the pbrt scene for exactly the strands on screen plus the matching real-time frame
(realtime.pfm/.png), a geometry mask and meta.json. Then:
  - fur.pbrt is gzipped (pbrt reads .gz includes)
  - bunny_fur: our fur.pbrt is replaced by the ORIGINAL pbrt-v4-scenes curves (fetched on Kaggle,
    never uploaded: the scene has no stated licence), placed with the same transforms
  - the HDRIs used are copied to envs/

Usage:
    python tools/bench/export_refs.py                # export + package into results/refs_dataset/
    python tools/bench/export_refs.py --upload       # ... and create/update the Kaggle dataset
                                                     # (uses KAGGLE_CONFIG_DIR / ~/.kaggle)
GPU load is small: a few frames per scene (the bunny's 1.5M strands take ~0.4 s per frame on an iGPU).
"""
import gzip
import json
import pathlib
import re
import shutil
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
EXE = ROOT / "build" / "fur_app.exe"
OUT = ROOT / "results" / "refs_dataset"
SCENES = {  # scene -> (size, frames)
    "fox": ("960x540", 30),
    "bunny_fur": ("960x720", 3),
    "yuksel_straight": ("960x540", 3),
    "yuksel_wavy": ("960x540", 3),
    "yuksel_curly": ("960x540", 3),
}
sys.path.insert(0, str(ROOT / "tools"))
import kaggle_job  # noqa: E402

BUNNY_FUR = """# Original pbrt-v4-scenes bunny-fur curves (fetched on Kaggle by render_refs.py), placed exactly as
# tools/bench/convert_assets.py placed them in our world: x mirror * Translate(.15,-.03,0) * Scale 7.
AttributeBegin
Scale -1 1 1
Translate .15 -.03 0
Scale 7 7 7
# sigma_a = -ln(0.5)/2: the central TT path transmits albedo 0.5 (see src/eval/pbrt_export.cpp)
Material "hair" "rgb sigma_a" [ 0.346574 0.346574 0.346574 ] "float beta_m" 0.3 "float beta_n" 0.3 "float alpha" 2 "float eta" 1.55
Include "bunny-fur-curves.pbrt.gz"
AttributeEnd
"""


def main():
    if OUT.exists():
        shutil.rmtree(OUT)
    (OUT / "scenes").mkdir(parents=True)
    (OUT / "envs").mkdir()
    for scene, (size, frames) in SCENES.items():
        d = OUT / "scenes" / scene
        cmd = [str(EXE), "--scene", scene, "--mode", "strands", "--size", size, "--frames", str(frames),
               "--no-ground", "--export-pbrt", str(d)]
        print("export", scene, flush=True)
        r = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True)
        if r.returncode != 0 or not (d / "scene.pbrt").exists():
            print(f"  FAILED: {r.stderr.strip()[-400:]}")
            shutil.rmtree(d, ignore_errors=True)
            continue
        for f in ("shot.png", "shot.pfm"):
            (d / f).unlink(missing_ok=True)
        scene_txt = (d / "scene.pbrt").read_text()
        if scene == "bunny_fur":
            (d / "fur.pbrt").unlink()
            (d / "fur.pbrt").write_text(BUNNY_FUR)
            (d / "NEEDS_BUNNY_CURVES").write_text("render_refs.py downloads bunny-fur-curves.pbrt.gz here\n")
        else:
            with open(d / "fur.pbrt", "rb") as src, gzip.open(d / "fur.pbrt.gz", "wb", compresslevel=6) as dst:
                shutil.copyfileobj(src, dst)
            (d / "fur.pbrt").unlink()
            scene_txt = scene_txt.replace('Include "fur.pbrt"', 'Include "fur.pbrt.gz"')
        (d / "scene.pbrt").write_text(scene_txt)
        env = json.loads((d / "meta.json").read_text())["env"]
        scene_file = (ROOT / "scenes" / f"{scene}.scene").read_text()
        m = re.search(r"^env\s+(\S+)", scene_file, re.M)
        src_env = ROOT / (m.group(1) if m else f"assets/{env}")
        if not (OUT / "envs" / env).exists():
            shutil.copy2(src_env, OUT / "envs" / env)
        size_mb = sum(f.stat().st_size for f in d.iterdir()) / 1e6
        print(f"  {size_mb:.1f} MB")

    dataset_id = f"{kaggle_job.owner() if '--upload' in sys.argv else 'OWNER'}/cg-fur-ref-scenes"
    (OUT / "dataset-metadata.json").write_text(json.dumps({
        "title": "cg-fur-ref-scenes", "id": dataset_id, "licenses": [{"name": "other"}]}, indent=2))
    (OUT / "README.md").write_text(
        "Benchmark scenes exported by fur_app for pbrt-v4 reference renders (course project).\n"
        "Hair models: Cem Yuksel, www.cemyuksel.com/research/hairmodels (research use).\n"
        "Fox: Khronos glTF-Sample-Assets (CC0 / CC-BY 4.0). HDRIs: Poly Haven (CC0).\n"
        "bunny-fur curves are NOT included; the render job fetches them from pbrt-v4-scenes.\n")
    total = sum(f.stat().st_size for f in OUT.rglob("*") if f.is_file()) / 1e6
    print(f"dataset: {OUT.relative_to(ROOT)} ({total:.0f} MB)")

    if "--upload" in sys.argv:
        kaggle = kaggle_job.cli()
        exists = subprocess.run(kaggle + ["datasets", "status", dataset_id], capture_output=True, text=True)
        if exists.returncode == 0 and "ready" in exists.stdout.lower():
            cmd = kaggle + ["datasets", "version", "-p", str(OUT), "-m", "re-export", "-r", "zip"]
        else:
            cmd = kaggle + ["datasets", "create", "-p", str(OUT), "-r", "zip"]
        print(" ".join(cmd), flush=True)
        subprocess.run(cmd, check=True)


if __name__ == "__main__":
    main()
