"""Compare a real-time frame with the path-traced pbrt reference of the same strands/camera.

Usage:
    python tools/eval/flip_eval.py REF.pfm TEST.pfm [--exposure 1.0] [--out results/eval/name]

Both inputs are LINEAR images (fur_app writes realtime.pfm next to the exported pbrt scene;
pbrt writes ref.pfm). Both go through the SAME tonemapper as shaders/tonemap.frag, then we
report mean LDR-FLIP, PSNR and SSIM and save the FLIP error map.

Requires: pip install numpy flip-evaluator scikit-image imageio
Owner: P4. TODO(P4): fur-only mask (FLIP on the fur pixels, as in Huang et al. 2025), HDR-FLIP.
"""
import argparse
import pathlib
import sys

import numpy as np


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
    x = np.maximum(x * exposure, 0.0)
    y = np.clip((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0)
    return np.power(y, 1.0 / 2.2).astype(np.float32)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("ref")
    ap.add_argument("test")
    ap.add_argument("--exposure", type=float, default=1.0)
    ap.add_argument("--out", default=None, help="output prefix for the error map")
    a = ap.parse_args()

    ref = tonemap(read_linear(a.ref), a.exposure)
    test = tonemap(read_linear(a.test), a.exposure)
    if ref.shape != test.shape:
        sys.exit(f"size mismatch: {ref.shape} vs {test.shape}")

    from skimage.metrics import peak_signal_noise_ratio, structural_similarity

    psnr = peak_signal_noise_ratio(ref, test, data_range=1.0)
    ssim = structural_similarity(ref, test, channel_axis=2, data_range=1.0)

    import flip_evaluator as flip  # NVlabs/flip; check the API if this call fails

    err_map, mean_flip, _ = flip.evaluate(ref, test, "LDR")
    print(f"mean FLIP {mean_flip:.4f} | PSNR {psnr:.2f} dB | SSIM {ssim:.4f}")

    out = pathlib.Path(a.out) if a.out else pathlib.Path(a.test).with_suffix("")
    out.parent.mkdir(parents=True, exist_ok=True)
    import imageio.v3 as iio

    em = np.asarray(err_map)
    if em.ndim == 2:
        em = np.repeat(em[..., None], 3, axis=2)
    iio.imwrite(str(out) + "_flip.png", (np.clip(em, 0, 1) * 255).astype(np.uint8))
    with open(str(out) + "_metrics.csv", "w") as f:
        f.write("ref,test,exposure,mean_flip,psnr,ssim\n")
        f.write(f"{a.ref},{a.test},{a.exposure},{mean_flip},{psnr},{ssim}\n")


if __name__ == "__main__":
    main()
