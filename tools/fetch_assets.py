"""Download the default test assets into assets/ (all CC0 / CC-BY; see README "Asset credits").

Usage: python tools/fetch_assets.py
"""
import pathlib
import urllib.request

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


def main():
    ASSETS.mkdir(exist_ok=True)
    for name, url in FILES.items():
        dst = ASSETS / name
        if dst.exists():
            print(f"have  {name}")
            continue
        print(f"fetch {name} ...", flush=True)
        req = urllib.request.Request(url, headers={"User-Agent": "fur-course-project/1.0"})
        with urllib.request.urlopen(req) as r, open(dst, "wb") as f:
            f.write(r.read())
        print(f"      {dst.stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
