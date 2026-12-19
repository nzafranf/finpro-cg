"""Download test and benchmark assets into assets/ (see README "Asset credits").

Usage:
    python tools/fetch_assets.py           default scene (Fox + HDRIs), ~30 MB
    python tools/fetch_assets.py --bench   + benchmark suite (Yuksel hair, pbrt bunny-fur), ~150 MB,
                                           then converts them with tools/bench/convert_assets.py

Nothing under assets/ is committed (see .gitignore). Benchmark assets keep their own terms:
- Cem Yuksel hair models: free for personal/research use; any public material made with them
  must link www.cemyuksel.com/research/hairmodels
- pbrt-v4-scenes bunny-fur (Stanford bunny + fur by Matt Pharr): no licence stated in the repo,
  so use locally, cite it, and never redistribute the files
"""
import pathlib
import subprocess
import sys
import urllib.request
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets"

FILES = {
    # Khronos glTF sample Fox: model CC0 (PixelMannen), rig+anim CC-BY 4.0 (tomkranis),
    # glTF conversion CC-BY 4.0 (AsoboStudio, scurest)
    "Fox.glb": "https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/Fox/glTF-Binary/Fox.glb",
    # Poly Haven HDRIs, CC0
    "snowy_forest_path_01_2k.hdr": "https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/2k/snowy_forest_path_01_2k.hdr",
    "rosendal_park_sunset_2k.hdr": "https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/2k/rosendal_park_sunset_2k.hdr",
    "studio_small_09_2k.hdr": "https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/2k/studio_small_09_2k.hdr",
}

YUKSEL = "https://www.cemyuksel.com/research/hairmodels/"
PBRT_SCENES = "https://raw.githubusercontent.com/mmp/pbrt-v4-scenes/master/"
BENCH_FILES = {
    "bench/yuksel/wStraight.zip": YUKSEL + "wStraight.zip",
    "bench/yuksel/wWavy.zip": YUKSEL + "wWavy.zip",
    "bench/yuksel/wCurly.zip": YUKSEL + "wCurly.zip",
    # bunny-fur lights with abandoned_tank_farm_03 (Poly Haven, CC0); we use the 2k .hdr, not its 4k EXR
    "abandoned_tank_farm_03_2k.hdr": "https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/2k/abandoned_tank_farm_03_2k.hdr",
    "bench/bunny-fur/bunny-fur.pbrt": PBRT_SCENES + "bunny-fur/bunny-fur.pbrt",
    "bench/bunny-fur/geometry/bunnymesh.pbrt": PBRT_SCENES + "bunny-fur/geometry/bunnymesh.pbrt",
    "bench/bunny-fur/geometry/bunny-fur-curves.pbrt.gz": PBRT_SCENES + "bunny-fur/geometry/bunny-fur-curves.pbrt.gz",
}


def fetch(files):
    for name, url in files.items():
        dst = ASSETS / name
        if dst.exists():
            print(f"have  {name}")
            continue
        dst.parent.mkdir(parents=True, exist_ok=True)
        print(f"fetch {name} ...", flush=True)
        req = urllib.request.Request(url, headers={"User-Agent": "fur-course-project/1.0"})
        tmp = dst.with_suffix(dst.suffix + ".part")
        with urllib.request.urlopen(req) as r, open(tmp, "wb") as f:
            while chunk := r.read(1 << 20):
                f.write(chunk)
        tmp.replace(dst)
        print(f"      {dst.stat().st_size / 1e6:.1f} MB")


def unzip_hair():
    for z in sorted((ASSETS / "bench/yuksel").glob("*.zip")):
        with zipfile.ZipFile(z) as zf:
            for member in zf.namelist():
                name = pathlib.PurePosixPath(member).name
                if not name.lower().endswith(".hair"):
                    continue
                dst = z.parent / name
                if not dst.exists():
                    dst.write_bytes(zf.read(member))
                    print(f"unzip {dst.relative_to(ASSETS)}")


def main():
    ASSETS.mkdir(exist_ok=True)
    fetch(FILES)
    if "--bench" in sys.argv:
        fetch(BENCH_FILES)
        unzip_hair()
        subprocess.run([sys.executable, str(ROOT / "tools/bench/convert_assets.py")], check=True)


if __name__ == "__main__":
    main()
