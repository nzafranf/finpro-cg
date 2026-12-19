"""Convert downloaded benchmark assets into formats fur_app loads (run by fetch_assets.py --bench).

pbrt-v4-scenes bunny-fur  ->  assets/bench/bunny-fur/bunny.glb   (static body mesh)
                               assets/bench/bunny-fur/bunny-fur.hair (fur, Cem Yuksel HAIR format)

Transforms are baked in so the scene matches bunny-fur.pbrt: the mesh's own `Translate 0 -0.033 0`,
then `Translate .15 -.03 0` and `Scale 7 7 7` from the scene file. pbrt is left-handed, our
OpenGL world is right-handed: x is negated (the same mirror our pbrt exporter undoes with
`Scale -1 1 1`), so a camera with eye/target x negated sees the same image as pbrt.

Each fur strand in the pbrt file is one cubic Bezier curve (4 control points, "flat" type,
width0 -> width1). We evaluate it at `--samples` points (default 5 = 4 segments) to get a polyline.

Usage: python tools/bench/convert_assets.py [--samples N] [--force]
"""
import gzip
import json
import pathlib
import re
import struct
import sys

import numpy as np

ROOT = pathlib.Path(__file__).resolve().parents[2]
BUNNY = ROOT / "assets/bench/bunny-fur"

SCALE = 7.0
OFFSET = np.array([0.15, -0.03, 0.0])
MESH_OFFSET = np.array([0.0, -0.033, 0.0])
FLIP = np.array([-1.0, 1.0, 1.0])  # pbrt (left-handed) -> ours (right-handed)


def to_world(p, mesh=False):
    if mesh:
        p = p + MESH_OFFSET
    return (p * SCALE + OFFSET) * FLIP


def numbers(text):
    return np.array(text.split(), dtype=np.float64)


def array_param(text, decl):
    m = re.search(r'"' + decl + r'"\s*\[([^\]]*)\]', text)
    return numbers(m.group(1)) if m else None


def write_glb(path, pos, idx, nrm=None, color=(0.35, 0.31, 0.3)):
    pos = pos.astype(np.float32)
    idx = idx.astype(np.uint32)
    chunks, views, accessors = [], [], []
    offset = 0

    def add(arr, target, comp, typ, count, minmax=False):
        nonlocal offset
        data = arr.tobytes()
        pad = (-len(data)) % 4
        chunks.append(data + b"\0" * pad)
        views.append({"buffer": 0, "byteOffset": offset, "byteLength": len(data), "target": target})
        acc = {"bufferView": len(views) - 1, "componentType": comp, "count": count, "type": typ}
        if minmax:
            acc["min"] = arr.min(0).tolist()
            acc["max"] = arr.max(0).tolist()
        accessors.append(acc)
        offset += len(data) + pad
        return len(accessors) - 1

    attrs = {"POSITION": add(pos, 34962, 5126, "VEC3", len(pos), True)}
    if nrm is not None:
        attrs["NORMAL"] = add(nrm.astype(np.float32), 34962, 5126, "VEC3", len(nrm))
    ind = add(idx, 34963, 5125, "SCALAR", len(idx))
    gltf = {
        "asset": {"version": "2.0", "generator": "fur-project convert_assets.py"},
        "scene": 0, "scenes": [{"nodes": [0]}], "nodes": [{"mesh": 0}],
        "materials": [{"pbrMetallicRoughness": {"baseColorFactor": [*color, 1.0], "metallicFactor": 0.0}}],
        "meshes": [{"primitives": [{"attributes": attrs, "indices": ind, "material": 0}]}],
        "accessors": accessors, "bufferViews": views, "buffers": [{"byteLength": offset}],
    }
    js = json.dumps(gltf).encode()
    js += b" " * ((-len(js)) % 4)
    binary = b"".join(chunks)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(binary)))
        f.write(struct.pack("<II", len(js), 0x4E4F534A) + js)
        f.write(struct.pack("<II", len(binary), 0x004E4942) + binary)


def write_hair(path, strands, thickness, color=(0.5, 0.5, 0.5), info=b""):
    """strands: (n, k, 3) float array, all with k points. Yuksel HAIR format, points only."""
    n, k, _ = strands.shape
    header = struct.pack("<4sIIII f f 3f", b"HAIR", n, n * k, 0x2, k - 1, thickness, 1.0, *color)
    header += info[:88].ljust(88, b"\0")
    assert len(header) == 128
    with open(path, "wb") as f:
        f.write(header)
        f.write(strands.astype("<f4").tobytes())


def convert_bunny(samples, force):
    mesh_src = BUNNY / "geometry/bunnymesh.pbrt"
    curves_src = BUNNY / "geometry/bunny-fur-curves.pbrt.gz"
    glb, hair = BUNNY / "bunny.glb", BUNNY / "bunny-fur.hair"
    if not mesh_src.exists() or not curves_src.exists():
        print("bunny-fur not downloaded; skipping")
        return

    if force or not glb.exists():
        text = mesh_src.read_text()
        idx = array_param(text, r"integer indices").astype(np.int64).reshape(-1, 3)
        pos = to_world(array_param(text, r"point3 P").reshape(-1, 3), mesh=True)
        n = array_param(text, r"normal N")
        nrm = n.reshape(-1, 3) * FLIP if n is not None else None
        idx = idx[:, ::-1]  # the x mirror flips orientation; keep triangles counter-clockwise
        write_glb(glb, pos, idx.reshape(-1), nrm)
        print(f"wrote {glb.relative_to(ROOT)}: {len(pos)} vertices, {len(idx)} triangles, "
              f"bounds {pos.min(0).round(3)} .. {pos.max(0).round(3)}")

    if force or not hair.exists():
        print("reading fur curves (large, takes a minute) ...", flush=True)
        text = gzip.open(curves_src, "rt").read()
        blocks = re.findall(r'"point3 P"\s*\[([^\]]*)\]', text)
        w0 = np.array(re.findall(r'"float width0"\s*\[\s*([-\d.eE+]+)', text), dtype=np.float64)
        w1 = np.array(re.findall(r'"float width1"\s*\[\s*([-\d.eE+]+)', text), dtype=np.float64)
        del text
        cps = numbers(" ".join(blocks))
        if cps.size != 12 * len(blocks):
            sys.exit(f"unexpected curve layout: {cps.size} numbers for {len(blocks)} curves (expected 4 points each)")
        cps = to_world(cps.reshape(-1, 4, 3))
        t = np.linspace(0.0, 1.0, samples)[None, :, None]
        b = [(1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t ** 2, t ** 3]  # cubic Bezier basis
        pts = sum(b[i] * cps[:, i:i + 1, :] for i in range(4))
        write_hair(hair, pts, float(w0.mean() * SCALE) if w0.size else 0.0005,
                   info=b"pbrt-v4-scenes bunny-fur (Pharr), converted")
        print(f"wrote {hair.relative_to(ROOT)}: {len(pts)} strands x {samples} points; "
              f"width0 {w0.min() * SCALE:.3g}..{w0.max() * SCALE:.3g}, width1 {w1.min() * SCALE:.3g}..{w1.max() * SCALE:.3g} "
              f"(world, after Scale 7)")


def main():
    samples = 5
    if "--samples" in sys.argv:
        samples = int(sys.argv[sys.argv.index("--samples") + 1])
    convert_bunny(samples, "--force" in sys.argv)


if __name__ == "__main__":
    main()
