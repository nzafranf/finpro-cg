"""Compare real-time frames with path-traced pbrt references of the same strands and camera.

Single pair:
    python tools/eval/flip_eval.py REF.pfm TEST.pfm [--exposure 1.0] [--mask mask.png] [--out prefix]
Every scene of a reference run (what the report tables come from):
    python tools/eval/flip_eval.py --batch results/refs/<run>

--batch expects <run>/<scene>/{ref.pfm, ref_direct.pfm} (downloaded from the Kaggle render job) and
reads realtime.pfm, mask.png and meta.json from results/refs_dataset/scenes/<scene>/ (or from the same
folder). It writes <run>/metrics.csv and <run>/metrics.md plus per-scene FLIP maps and side-by-sides.

Both images go through the SAME tonemapper as shaders/tonemap.frag (exposure from meta.json), then:
    FLIP (LDR, NVlabs flip-evaluator) over the whole frame and over the geometry mask
    (fur + body, dilated by 2 px so the soft fringe counts), PSNR and SSIM over the whole frame.
Requires: pip install numpy flip-evaluator scikit-image imageio
"""
import argparse
import csv
import json
import pathlib
import sys

import numpy as np

ROOT = pathlib.Path(__file__).resolve().parents[2]


def read_pfm(path):
    with open(path, "rb") as f:
        kind = f.readline().strip()
        if kind not in (b"PF", b"Pf"):
            raise ValueError(f"{path}: not a PFM file")
        w, h = map(int, f.readline().split())
        scale = float(f.readline())
        data = np.frombuffer(f.read(), dtype="<f4" if scale < 0 else ">f4")
    ch = 3 if kind == b"PF" else 1
    img = data[: w * h * ch].reshape(h, w, ch)
    if ch == 1:
        img = np.repeat(img, 3, axis=2)
    return np.flipud(img).astype(np.float32)  # PFM rows are bottom-to-top


def read_linear(path):
    p = str(path)
    if p.lower().endswith(".pfm"):
        return read_pfm(p)
    import imageio.v3 as iio  # .exr / .hdr
    return np.asarray(iio.imread(p), dtype=np.float32)[..., :3]


def tonemap(x, exposure):
    """Exposure + ACES fit (Narkowicz) + gamma 2.2: identical to shaders/tonemap.frag."""
    x = np.nan_to_num(np.maximum(x * exposure, 0.0), nan=0.0, posinf=1e4)
    y = np.clip((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0)
    return np.power(y, 1.0 / 2.2).astype(np.float32)


def read_mask(path, shape, dilate=2):
    import imageio.v3 as iio
    m = np.asarray(iio.imread(str(path)))
    if m.ndim == 3:
        m = m[..., 0]
    m = m > 127
    if m.shape != shape:
        raise ValueError(f"mask {m.shape} vs image {shape}")
    for _ in range(dilate):  # 4-neighbour dilation
        d = m.copy()
        d[1:] |= m[:-1]; d[:-1] |= m[1:]; d[:, 1:] |= m[:, :-1]; d[:, :-1] |= m[:, 1:]
        m = d
    return m


def compare(ref_path, test_path, exposure=1.0, mask_path=None, out=None):
    import flip_evaluator as flip
    import imageio.v3 as iio
    from skimage.metrics import peak_signal_noise_ratio, structural_similarity

    ref = tonemap(read_linear(ref_path), exposure)
    test = tonemap(read_linear(test_path), exposure)
    if ref.shape != test.shape:
        raise ValueError(f"size mismatch: {ref.shape} vs {test.shape}")
    err, mean_flip, _ = flip.evaluate(ref, test, "LDR", applyMagma=False)
    err = np.asarray(err, dtype=np.float32).reshape(ref.shape[:2])
    res = {"flip": float(mean_flip),
           "psnr": float(peak_signal_noise_ratio(ref, test, data_range=1.0)),
           "ssim": float(structural_similarity(ref, test, channel_axis=2, data_range=1.0))}
    if mask_path and pathlib.Path(mask_path).exists():
        m = read_mask(mask_path, ref.shape[:2])
        res["flip_masked"] = float(err[m].mean()) if m.any() else float("nan")
        res["mask_fraction"] = float(m.mean())
    if out:
        out = pathlib.Path(out)
        out.parent.mkdir(parents=True, exist_ok=True)
        magma, _, _ = flip.evaluate(ref, test, "LDR", applyMagma=True, computeMeanError=False)
        iio.imwrite(str(out) + "_flip.png", (np.clip(np.asarray(magma), 0, 1) * 255).astype(np.uint8))
        side = np.concatenate([test, ref], axis=1)  # left: real-time, right: reference
        iio.imwrite(str(out) + "_side.png", (side * 255 + 0.5).astype(np.uint8))
    return res


def batch(run_dir):
    run_dir = pathlib.Path(run_dir)
    rows = []
    for sdir in sorted(p for p in run_dir.iterdir() if p.is_dir()):
        src = sdir if (sdir / "realtime.pfm").exists() else ROOT / "results/refs_dataset/scenes" / sdir.name
        if not (src / "realtime.pfm").exists():
            print(f"skip {sdir.name}: no realtime.pfm")
            continue
        meta = json.loads((src / "meta.json").read_text()) if (src / "meta.json").exists() else {}
        for ref_name in ("ref_direct", "ref"):
            ref = sdir / f"{ref_name}.pfm"
            if not ref.exists():
                continue
            r = compare(ref, src / "realtime.pfm", meta.get("exposure", 1.0), src / "mask.png", sdir / f"cmp_{ref_name}")
            rows.append({"scene": sdir.name, "reference": ref_name, **{k: round(v, 4) for k, v in r.items()}})
            print(rows[-1])
    if not rows:
        sys.exit("no reference images found")
    keys = list(dict.fromkeys(k for r in rows for k in r))
    with open(run_dir / "metrics.csv", "w", newline="") as f:
        w = csv.DictWriter(f, keys)
        w.writeheader()
        w.writerows(rows)
    with open(run_dir / "metrics.md", "w") as f:
        f.write("| " + " | ".join(keys) + " |\n|" + "---|" * len(keys) + "\n")
        for r in rows:
            f.write("| " + " | ".join(str(r.get(k, "")) for k in keys) + " |\n")
    print(f"wrote {run_dir / 'metrics.csv'} and metrics.md")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("ref", nargs="?")
    ap.add_argument("test", nargs="?")
    ap.add_argument("--exposure", type=float, default=1.0)
    ap.add_argument("--mask")
    ap.add_argument("--out")
    ap.add_argument("--batch", help="reference run folder (one subfolder per scene)")
    a = ap.parse_args()
    if a.batch:
        batch(a.batch)
    elif a.ref and a.test:
        r = compare(a.ref, a.test, a.exposure, a.mask, a.out or pathlib.Path(a.test).with_suffix(""))
        print(" | ".join(f"{k} {v:.4f}" for k, v in r.items()))
    else:
        ap.error("give REF and TEST, or --batch DIR")


if __name__ == "__main__":
    main()
