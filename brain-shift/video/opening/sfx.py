"""Synthesised sound effects for the film (no samples, nothing licensed): every sound is made here from
sine waves and filtered noise. A part's cue list is a list of (time s, kind, options) and becomes a 48 kHz
stereo WAV:   python sfx.py part02 out.wav
Kinds: hum (theatre room tone), beep (patient monitor), whoosh, tock, ping (ultrasound), hiss, tick,
pop (a point appears), pad (soft chord bed), shimmer (rising, for a camera push), clink (metal), scan (MRI knock)."""
import sys, wave
import numpy as np

SR = 48000
rng = np.random.default_rng(7)


def env(n, a, r):                         # attack / release envelope, in samples
    e = np.ones(n)
    a, r = max(1, int(a * SR)), max(1, int(r * SR))
    e[:a] = np.linspace(0, 1, a) ** 2
    e[-r:] *= np.linspace(1, 0, r) ** 2
    return e


def lowpass(x, fc):                       # one-pole, run twice
    k = np.exp(-2 * np.pi * fc / SR)
    for _ in range(2):
        y = np.empty_like(x); acc = 0.0
        for i, v in enumerate(x):         # short sounds only, so a Python loop is fine
            acc = (1 - k) * v + k * acc; y[i] = acc
        x = y
    return x


def bandnoise(n, f0, f1):                 # noise swept through a band, via FFT masks per block
    out = np.zeros(n); blk = 2048
    for s in range(0, n, blk):
        m = min(blk, n - s); f = f0 + (f1 - f0) * (s / max(1, n))
        spec = np.fft.rfft(rng.standard_normal(blk)); fr = np.fft.rfftfreq(blk, 1 / SR)
        spec *= np.exp(-((np.log(fr + 1) - np.log(f)) ** 2) / .35)
        out[s:s + m] = np.fft.irfft(spec)[:m]
    return out / (np.abs(out).max() + 1e-9)


def t_(d): return np.arange(int(d * SR)) / SR


def hum(d, gain=.05, a=.8, **_):
    t = t_(d)
    x = .6 * np.sin(2 * np.pi * 50 * t) + .3 * np.sin(2 * np.pi * 100 * t) + .12 * np.sin(2 * np.pi * 150 * t)
    air = np.convolve(rng.standard_normal(len(t)), np.ones(60) / 60, 'same') * 3
    return gain * (x * .5 + air * .5) * env(len(t), a, .8)


def beep(d=.11, f=980, gain=.07, **_):
    t = t_(d); return gain * np.sin(2 * np.pi * f * t) * env(len(t), .004, .03)


def whoosh(d=1.2, f0=300, f1=2500, gain=.18, **_):
    n = int(d * SR); x = bandnoise(n, f0, f1)
    shape = np.sin(np.linspace(0, np.pi, n)) ** 1.6
    return gain * x * shape


def tock(d=.18, f=180, gain=.25, **_):
    t = t_(d); x = np.sin(2 * np.pi * f * t * (1 - .35 * t / d)) * np.exp(-t * 28)
    return gain * (x + .15 * lowpass(rng.standard_normal(len(t)), 1500) * np.exp(-t * 60))


def ping(d=.5, f=2300, gain=.05, **_):
    t = t_(d); return gain * (np.sin(2 * np.pi * f * t) + .3 * np.sin(2 * np.pi * f * 1.5 * t)) * np.exp(-t * 9) * env(len(t), .003, .05)


def hiss(d=3, gain=.025, **_):
    n = int(d * SR); x = bandnoise(n, 3500, 5000)
    return gain * x * env(n, .3, .5) * (.7 + .3 * np.sin(np.linspace(0, d * 2.6 * 2 * np.pi, n)))


def tick(d=.05, f=3200, gain=.1, **_):
    t = t_(d); return gain * np.sin(2 * np.pi * f * t) * np.exp(-t * 120)


def pop(d=.22, f=660, gain=.08, **_):
    t = t_(d); sweep = f * (1 + .5 * np.exp(-t * 30))
    return gain * np.sin(2 * np.pi * np.cumsum(sweep) / SR) * np.exp(-t * 16) * env(len(t), .002, .04)


def pad(d=12, root=110, gain=.06, r=2.5, **_):
    t = t_(d); x = np.zeros_like(t)
    for k, (m, a) in enumerate([(1, 1), (1.5, .6), (2, .5), (2.52, .35), (3, .25)]):
        x += a * np.sin(2 * np.pi * root * m * t + .3 * np.sin(2 * np.pi * (.13 + .05 * k) * t))
    return gain * x / 2.7 * env(len(t), 2.5, r)


def shimmer(d=6, gain=.05, **_):
    t = t_(d); f = 600 * 2 ** (t / d * 1.5)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * (.5 + .5 * np.sin(2 * np.pi * 7 * t))
    return gain * (x * .4 + .6 * bandnoise(len(t), 1500, 6000)) * np.sin(np.linspace(0, np.pi, len(t))) ** 2


def clink(d=.6, f=2600, gain=.08, **_):
    t = t_(d); x = sum(a * np.sin(2 * np.pi * f * m * t) * np.exp(-t * (6 + 5 * m)) for m, a in [(1, 1), (2.76, .5), (5.4, .25)])
    return gain * x * env(len(t), .001, .05)


def scan(d=.25, f=420, gain=.08, **_):
    t = t_(d); return gain * np.sign(np.sin(2 * np.pi * f * t)) * np.exp(-t * 14) * env(len(t), .002, .05) * .6


KINDS = dict(hum=hum, beep=beep, whoosh=whoosh, tock=tock, ping=ping, hiss=hiss, tick=tick, pop=pop, pad=pad, shimmer=shimmer, clink=clink, scan=scan)


def render(cues, total):
    L = np.zeros(int(total * SR) + SR); R = L.copy()
    for t0, kind, o in cues:
        x = KINDS[kind](**o); pan = o.get('pan', 0); s = int(t0 * SR); e = min(len(L), s + len(x))
        L[s:e] += x[:e - s] * np.sqrt((1 - pan) / 2) * 1.414; R[s:e] += x[:e - s] * np.sqrt((1 + pan) / 2) * 1.414
    st = np.stack([L, R], 1)[:int(total * SR)]
    peak = np.abs(st).max()
    if peak > .5: st *= .5 / peak           # effects stay under the voice: peaks at about -6 dBFS
    return st


def write(path, st):
    with wave.open(path, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((np.clip(st, -1, 1) * 32767).astype('<i2').tobytes())


def part02():
    """Times on the final part 2 clip (37 s): probe 0-6.5, real panes 6-24, glass block with the pairs 23.5-37.
    Cues follow the narration's words (tts.py word times). Nothing fades at either end: parts are stitched later."""
    c = [(0, 'hum', dict(d=6.8, gain=.05, a=.05))]
    c += [(.25 + k, 'beep', dict(gain=.04)) for k in range(6)]
    c += [(.3, 'whoosh', dict(d=1.7, f0=200, f1=700, gain=.04, pan=.3)), (2.0, 'tock', dict(gain=.16))]
    c += [(3.67 + .62 * k, 'ping', dict(gain=.04, pan=.2 * np.sin(k))) for k in range(5)]     # the fan opens on "ultrasound"
    c += [(3.6, 'hiss', dict(d=3.0, gain=.02))]
    c += [(5.9, 'whoosh', dict(d=.9, f0=300, f1=1400, gain=.045)), (6.2, 'pad', dict(d=17.8, root=82, gain=.03))]
    # the blinks on the real panes, and soft swishes under the camera moves
    c += [(t, 'tick', dict(f=f, gain=.07)) for t, f in [(10.09, 2600), (10.2, 2900), (11.59, 2600), (13.05, 2900), (14.92, 2600),
                                                         (17.46, 2600), (17.5, 2900), (19.5, 2600), (21.73, 2600)]]
    c += [(t, 'whoosh', dict(d=.7, f0=250, f1=900, gain=.025)) for t in (11.3, 12.7, 14.3, 17.3, 18.8)]
    c += [(23.3, 'whoosh', dict(d=1.2, f0=900, f1=200, gain=.045)), (24.0, 'pad', dict(d=13.3, root=98, gain=.055, r=.05))]
    c += [(27.0, 'tick', dict(f=1800, gain=.05))]                                               # the slices brighten on "scan"
    c += [(27.5 + .1 * k, 'pop', dict(f=520 + 12 * k, gain=.055, pan=-.3)) for k in range(12)]   # amber on "before"
    c += [(29.25 + .1 * k, 'pop', dict(f=880 + 15 * k, gain=.045, pan=.3)) for k in range(12)]   # teal on "matched"
    c += [(28.6, 'shimmer', dict(d=6.0, gain=.03)), (34.0, 'tick', dict(f=2600)), (34.3, 'tick', dict(f=2900))]
    return c, 37.0


if __name__ == '__main__':
    cues, total = globals()[sys.argv[1]]()
    write(sys.argv[2], render(cues, total)); print('wrote', sys.argv[2], total, 's')
