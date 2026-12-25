# Kaggle CPU job cg-film-vo-mix (inputs: cg-film-vo-asr, cg-film-vo-asr22, cg-film-merge). Report of the 25 Dec run: splice-report.txt in its output.
# Splice the members' voice-over onto the final film: each recorded line is cut out (energy + word timestamps from
# cg-film-vo-asr) and placed where the picture expects it (the placeholder voice's word timing), then mixed over the
# effects track with ducking. Video stream is copied from the merged master.
import glob, json, os, re, subprocess, numpy as np
W = "/kaggle/working"; SR = 48000
def sh(c): print("+", c[:200], flush=True); subprocess.run(c, shell=True, check=True)
def find(n):
    f = glob.glob(f"/kaggle/input/**/{n}", recursive=True); assert f, n; return f[0]
sh("pip install -q num2words 2>&1 | tail -1")
from num2words import num2words
from difflib import SequenceMatcher
ASR = json.load(open([f for f in glob.glob("/kaggle/input/**/asr.json", recursive=True) if "asr22" not in f][0]))
try: ASR.update({k: v for k, v in json.load(open([f for f in glob.glob("/kaggle/input/**/asr.json", recursive=True) if "asr22" in f][0])).items()})
except Exception as e: print("no asr2", e)
TL = json.load(open(find("timeline.json"))); EDGES = [0.0] + TL["cuts"]; LENS = [p["d"] for p in TL["parts"]]
log = open(f"{W}/splice-report.txt", "w")
def say(*a):
    s = " ".join(str(x) for x in a); print(s, flush=True); log.write(s + "\n")

def toks(text):
    text = text.lower().replace("%", " percent").replace("-", " ")
    out = []
    for t in re.findall(r"[a-z]+|\d+(?:[.,]\d+)*", text):
        if t[0].isdigit():
            t = t.replace(",", "")
            try: t = num2words(float(t)) if "." in t else num2words(int(t))
            except Exception: pass
            out += re.findall(r"[a-z]+", t.replace("-", " "))
        else:
            if t == "mm": t = "millimeters"
            t = t.replace("metre", "meter").replace("colour", "color")
            out.append(t)
    return [t for t in out if t not in ("and", "a", "the")] or out

def load(name):
    raw = subprocess.run(f"ffmpeg -v error -i {find(name + '.wav')} -af highpass=f=80,afftdn=nr=10:nf=-50:tn=1 -ac 1 -ar {SR} -f f32le -",
                         shell=True, capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).copy()

def phrases(name, a, line_of_word):
    """Speech runs from the energy envelope, merged over short gaps, split where a new script line starts after a pause."""
    hop = SR // 100; n = len(a) // hop
    rms = np.sqrt(np.mean(a[:n * hop].reshape(n, hop) ** 2, 1) + 1e-12)
    floor = np.percentile(rms, 15); thr = max(floor * 3.5, 10 ** (-48 / 20))
    v = rms > thr
    segs, i = [], 0
    while i < n:
        if v[i]:
            j = i
            while j < n and v[j]: j += 1
            segs.append([i / 100, j / 100]); i = j
        else: i += 1
    words = ASR[name]["words"]
    for w in words: segs.append([w[1], w[2]])          # make sure every recognised word is inside
    segs.sort(); runs = []
    for s, e in segs:
        if runs and s - runs[-1][1] < 0.35: runs[-1][1] = max(runs[-1][1], e)
        else: runs.append([s, e])
    out = []
    for s, e in runs:
        ws = [(k, w) for k, w in enumerate(words) if s - 0.05 <= (w[1] + w[2]) / 2 <= e + 0.05]
        if not ws:
            out.append(dict(s=s, e=e, words=[])); continue
        cur = dict(s=s, words=[])
        for idx, (k, w) in enumerate(ws):
            if cur["words"] and line_of_word[k] is not None:
                pk = cur["words"][-1]; pl = line_of_word[pk]
                if pl is not None and line_of_word[k] > pl and w[1] - words[pk][2] >= 0.12:
                    cut = (words[pk][2] + w[1]) / 2; cur["e"] = cut; out.append(cur); cur = dict(s=cut, words=[])
            cur["words"].append(k)
        cur["e"] = e; out.append(cur)
    # wordless runs: keep only when they touch a worded run (missed words), else drop as noise / breath
    keep = []
    for k, p in enumerate(out):
        if p["words"]: keep.append(p); continue
        nb = [q for q in (out[k - 1] if k else None, out[k + 1] if k + 1 < len(out) else None) if q and q["words"]]
        if nb and p["e"] - p["s"] > 0.15 and min(abs(p["s"] - q["e"]) if q["s"] < p["s"] else abs(q["s"] - p["e"]) for q in nb) < 0.6:
            q = nb[0]; q["s"], q["e"] = min(q["s"], p["s"]), max(q["e"], p["e"])
    for p in keep:
        p["s"] = max(0, p["s"] - 0.06); p["e"] = min(len(a) / SR, p["e"] + 0.10)
    keep.sort(key=lambda p: p["s"])
    for x, y in zip(keep, keep[1:]):
        if x["e"] > y["s"]: m = (x["e"] + y["s"]) / 2; x["e"] = y["s"] = m
    return keep

def align(name, lines):
    st = []; sl = []
    for li, (_, text) in enumerate(lines):
        for t in toks(text): st.append(t); sl.append(li)
    words = ASR[name]["words"]; at = []; aw = []
    for k, w in enumerate(words):
        for t in toks(w[0]): at.append(t); aw.append(k)
    line_of_word = [None] * len(words)
    for b in SequenceMatcher(None, st, at, autojunk=False).get_matching_blocks():
        for d in range(b.size): line_of_word[aw[b.b + d]] = sl[b.a + d]
    return line_of_word

PLAN = {0: ["01-aldo"], 1: ["02-ganesha"], 2: ["03-sean"], 3: ["04-aldo"], 4: ["05-aldo"], 5: ["06-zafran"], 6: ["07-sean-old"],
        7: ["08-ganesha"], 8: ["09-zafran", "09-sean"], 9: ["10-ganesha", "10-aldo"]}
OWN = {(8, "09-zafran"): range(0, 7), (8, "09-sean"): range(7, 99)}     # Sean reads lines 8-15 of results
GROUP = lambda text: text.strip().lower().startswith("thank you")

SCRIPT = json.loads(r'''[[[0.6, "A patient arrives with a head injury, and needs brain surgery."], [8.7, "First, he gets an MRI scan."], [14.0, "It maps his brain in detail, and the surgeons plan exactly where to operate."], [20.700000000000003, "Then the operation begins."], [27.400000000000002, "As the instruments press, and tissue is removed, the brain moves, by several millimetres."], [34.300000000000004, "By the end, the scan no longer matches the brain on the table."], [38.7, "So how can we show where it may have moved?"]], [[0.6, "During surgery, there is no new MRI. Only ultrasound."], [6.6, "The public RESECT dataset gives us points that experts marked at the same spot, once in the MRI, and once in the ultrasound."], [13.7, "Some pairs are almost ten millimetres apart."], [16.700000000000003, "Others, less than two."], [19.5, "Fifteen pairs before resection, and twelve after."], [24.5, "So this is all we have. One detailed scan from before,"], [28.700000000000003, "and a dozen matched points from during."], [32.1, "How do we show what may have moved in between?"]], [[0.6, "An MRI scan has no triangles."], [3.1, "It's a grid of numbers, one millimetre apart, telling us how bright the tissue is at each point."], [10.5, "So how do we draw a surface from that?"], [14.7, "For every pixel, we send a ray into the grid, and take a sample every three quarters of a millimetre."], [22.700000000000003, "The first sample that's bright enough means we've crossed the brain surface."], [32.1, "That crossing lies somewhere in the last step."], [35.7, "We halve that gap five times, so the hit lands very close to the real surface."], [46.1, "Do this for every pixel, and the picture appears."], [50.7, "In our app, that's more than eight hundred thousand rays, for every frame."]], [[0.6, "Sean showed how a ray samples the scan."], [3.7, "Now suppose this bright feature has shifted."], [7.5, "Where should the ray look for it?"], [12.299999999999999, "Amber marks the feature in the MRI."], [15.5, "Teal marks the same feature in ultrasound."], [19.1, "To draw it here, we read the scan back there."], [27.1, "That gives us a lookup direction and distance at each landmark."], [31.700000000000003, "Between landmarks, we fit a smooth field."], [35.1, "Nearby matches have more influence, and each one's influence falls to zero beyond a fixed radius."], [43.1, "We store those offsets in a three-dimensional grid."], [46.7, "As I move the slider, the ray stays put. Each sample reads farther along its arrow."], [53.1, "Watch the bright feature move the other way, towards the ultrasound point."]], [[1.1, "How much of that bend depends on a single match?"], [5.5, "We leave one pair out, fit the field again, then put it back."], [11.799999999999999, "We repeat that for every pair."], [15.5, "Here we have twelve pairs after resection, so we get twelve different fits."], [21.1, "Yellow marks where they disagree most."], [24.3, "At point nine, the spread is about two point eight millimetres."], [30.5, "Now I leave out just pair nine."], [33.300000000000004, "The MRI still uses all twelve pairs. Only the colours change."], [37.9, "At this point, the prediction misses the MRI landmark by over ten millimetres."], [44.6, "What if we keep pair nine out of every fit, then drop one more pair at a time?"], [50.7, "The spread drops to just a fifth of a millimetre."], [55.1, "Yet our prediction using the other eleven pairs missed by ten."], [63.6, "So the colours tell us how sensitive the fit is."], [67.6, "Even a group of very similar predictions can be wrong together."]], [[0.7, "To draw one pixel, we send a ray into the scan and check for the brain surface every three quarters of a millimetre."], [8.4, "But most of those checks land in empty space and find nothing."], [12.5, "On average, that's about a hundred and ten checks for every pixel."], [17.400000000000002, "So we prepare a map first."], [19.700000000000003, "We cut the volume into bricks, four millimetres wide."], [23.700000000000003, "Each brick stores one number: how far away the nearest brick is that might contain the surface."], [30.6, "If that number is three, every brick closer than three is empty, and the ray can jump over them."], [38.7, "The ray always lands on one of the original sample points."], [43.1, "So it finds the same surface, and draws the same picture."], [50.4, "There's a catch: our brain moves."], [53.300000000000004, "When we bend the scan, an empty brick can suddenly show brain."], [57.9, "So for each brick, we work out everywhere the warp could make it look, and only call it empty if all of that is empty."], [67.39999999999999, "The checks drop from about a hundred and ten per pixel to six."], [72.89999999999999, "On one test laptop, a frame went from fifty-five milliseconds to twenty-three."], [79.89999999999999, "And in more than a thousand test views, not a single pixel changed."]], [[0.9, "To light the surface, we need to know which way it faces. The scan doesn't store that."], [7.5, "So we look at the brightness just around the hit."], [11.5, "The direction where it drops fastest points straight out of the surface."], [20.5, "With that direction we add light one term at a time: plain colour, then diffuse light,"], [27.1, "then a highlight, and finally shadows."], [30.400000000000002, "For shadows, we take six samples toward the light and keep the strongest shadow."], [35.7, "But how big should each step be?"], [38.5, "With six-millimetre steps, a ray jumps right over thin folds and vessels, and seventeen percent of the surface looks wrong."], [47.1, "At our standard step it's under one percent, compared with a reference taken at a twentieth of a millimetre."], [55.7, "Smaller steps cost time."], [59.1, "But with Zafran's skipping, a step four times finer took forty-seven and a half milliseconds on my laptop,"], [67.6, "against almost fifty-five for the original renderer, with about a fifth of the error."]], [[0.7, "The usual way to see a shift is two pictures side by side."], [5.0, "But we only see the surface from one direction, so tissue can move and the picture barely changes."], [14.5, "So we add a third pane."], [17.1, "For every pixel we look up how far that spot moved, and whether the picture changed."], [23.1, "Teal means it moved and you can see it."], [26.700000000000003, "Amber means it moved by at least a millimetre, yet the two pictures hardly differ."], [34.7, "In our case, about a third of the moved surface after resection is amber, and more than two fifths before."], [42.5, "That depends on two limits we chose, so it's a measure of the pictures, not of what a person would notice."], [50.5, "Arrows show the direction."], [53.1, "Each one is a 3D segment from where the tissue was to where it is now."], [58.5, "If part of it lies behind the surface in front, we hide it."], [63.1, "Switch that off and about one in seven arrow pixels comes back."], [68.69999999999999, "All of this costs at most about a quarter more frame time on our laptop."]], [[1.1, "We tested every part against a simpler version of itself."], [6.1, "For speed, that's our original renderer."], [9.6, "With skipping, a frame takes less than half the time,"], [13.9, "and all one thousand and twenty-four test images are identical."], [20.5, "For the warp, we hide one point and predict it from the others."], [25.700000000000003, "Before resection, our warp is off by one point four millimetres on average,"], [31.700000000000003, "better than doing nothing, and better than sliding the whole scan."], [38.6, "After resection it's different."], [41.6, "Our warp is off by three point six millimetres."], [46.1, "Simply sliding the whole scan gives two point nine."], [50.4, "In this case, a smooth warp from twelve points isn't enough."], [55.6, "And this is the point we show in most of our pictures."], [59.800000000000004, "It has the largest offset, maybe partly a marking error, and our warp misses it by ten millimetres."], [66.8, "So a convincing picture isn't proof."], [70.1, "That's why our viewer shows the error next to it."]], [[1.1, "Some limits."], [2.7, "We used one patient, and the movement you see is an estimate from about a dozen matched points, not a new scan."], [11.1, "After resection, a simple shift was more accurate than our warp."], [16.5, "And the sensitivity colours show how much the fit depends on each point, not how confident we should be."], [24.1, "So this viewer helps you look at where the brain may have moved."], [28.5, "It doesn't diagnose."], [40.7, "Thank you."]]]''')

def tempo(x, f):
    if abs(f - 1) < 1e-3: return x
    p = subprocess.run(f"ffmpeg -v error -f f32le -ar {SR} -ac 1 -i - -af atempo={f:.4f} -f f32le -", shell=True,
                       input=x.astype(np.float32).tobytes(), capture_output=True, check=True).stdout
    return np.frombuffer(p, np.float32)

TOTAL = TL["total"]; film = np.zeros(int((TOTAL + 2) * SR), np.float32); placements = []
for c, lines in enumerate(SCRIPT):
    T = [t for t, _ in lines]; items = []
    for src in PLAN[c]:
        a = load(src); lw = align(src, lines); ph = phrases(src, a, lw); words = ASR[src]["words"]
        sp = np.concatenate([a[int(p["s"] * SR):int(p["e"] * SR)] for p in ph]) if ph else a
        g = 10 ** (-20 / 20) / (np.sqrt(np.mean(sp ** 2)) + 1e-9); a = a * g      # level each speaker to -20 dBFS RMS
        first = {}
        for k, l in enumerate(lw):
            if l is not None and l not in first: first[l] = k
        own = OWN.get((c, src)); last_line = -1; kept_prev = None
        for p in ph:
            ls = [lw[k] for k in p["words"] if lw[k] is not None]
            if own is not None:
                if ls and max(set(ls), key=ls.count) not in own: kept_prev = None; continue
                if not ls and kept_prev is None: continue
            starts = [l for l in sorted(set(ls)) if first.get(l) in p["words"]]
            p.update(src=src, audio=a, line=None, lead=0.0)
            if starts:
                L = starts[0]; p["line"] = L; p["lead"] = words[first[L]][1] - p["s"]; last_line = L
            p["key"] = (p["line"] if p["line"] is not None else last_line + 0.5, p["s"])
            items.append(p); kept_prev = p
        say(f"ch{c + 1:02d} {src}: {len(ph)} phrases, lines matched {sorted(first)} of {len(lines)}")
    items.sort(key=lambda p: p["key"])
    prev_end, src_e = 0.0, {}
    for i, p in enumerate(items):
        dur = p["e"] - p["s"]
        if p["line"] is not None: desired = T[p["line"]] - p["lead"]
        else: desired = prev_end + min(max(p["s"] - src_e.get(p["src"], p["s"]), 0.12), 0.8)
        grp = p["line"] is not None and GROUP(lines[p["line"]][1])
        place = max(desired if grp else max(desired, prev_end + 0.10), 0.0)
        nxt = next((q for q in items[i + 1:] if q["line"] is not None and q["line"] != p["line"]), None)
        f = 1.0
        if nxt is not None:
            avail = T[nxt["line"]] - nxt["lead"] - 0.08 - place
            if avail > 0 and dur > avail: f = min(1.10, dur / avail)
        end_lim = LENS[c] + 0.35
        if place + dur / f > end_lim and end_lim - place > 0: f = max(f, min(1.12, dur / (end_lim - place)))
        x = tempo(p["audio"][int(p["s"] * SR):int(p["e"] * SR)], f)
        fi, fo = int(.012 * SR), int(.04 * SR)
        if len(x) > fi + fo: x = x.copy(); x[:fi] *= np.linspace(0, 1, fi); x[-fo:] *= np.linspace(1, 0, fo)
        at = int((EDGES[c] + place) * SR); film[at:at + len(x)] += x[:len(film) - at]
        end = place + len(x) / SR; prev_end = max(prev_end, end); src_e[p["src"]] = p["e"]
        rec = dict(ch=c + 1, src=p["src"], line=p["line"], text=(lines[p["line"]][1][:60] if p["line"] is not None else "(continues)"),
                   heard=" ".join(ASR[p["src"]]["words"][k][0] for k in p["words"])[:80], target=round(desired, 2),
                   placed=round(place, 2), late=round(place - desired, 2), end=round(end, 2), tempo=round(f, 3))
        placements.append(rec)
        say(f"  {rec['placed']:6.2f}-{rec['end']:6.2f} late {rec['late']:+.2f} x{rec['tempo']:.2f} [{p['src']}] L{p['line']} {rec['heard']}")
    if prev_end > LENS[c]: say(f"  !! ch{c + 1:02d} voice ends {prev_end:.2f} > {LENS[c]}")
json.dump(placements, open(f"{W}/placements.json", "w"), indent=0)
film.astype(np.float32).tofile("/tmp/voice.f32")
pre = f"-f f32le -ar {SR} -ac 1 -i /tmp/voice.f32"
chain = "acompressor=threshold=-22dB:ratio=3:attack=5:release=150:makeup=2,deesser"
m = subprocess.run(f"ffmpeg -hide_banner {pre} -af {chain},loudnorm=I=-16:TP=-1.5:LRA=9:print_format=json -f null -", shell=True, capture_output=True, text=True).stderr
j = json.loads(m[m.rindex("{"):m.rindex("}") + 1])
ln = f"loudnorm=I=-16:TP=-1.5:LRA=9:measured_I={j['input_i']}:measured_TP={j['input_tp']}:measured_LRA={j['input_lra']}:measured_thresh={j['input_thresh']}:offset={j['target_offset']}:linear=true"
sh(f"ffmpeg -v error -y {pre} -af {chain},{ln},atrim=0:{TOTAL:.3f} -c:a flac {W}/brain-shift-voice-only.flac")
M = find("brain-shift-final-1080p.mp4"); FX = find("brain-shift-final-effects-only.flac")
fg = ("[2:a]aformat=sample_rates=48000:channel_layouts=stereo,asplit=2[v1][v2];[1:a]aformat=sample_rates=48000:channel_layouts=stereo,volume=0.8[f];"
      "[f][v1]sidechaincompress=threshold=0.02:ratio=5:attack=15:release=350[fd];[fd][v2]amix=inputs=2:normalize=0,alimiter=limit=0.9[a]")
sh(f"ffmpeg -v error -y -i {M} -i {FX} -i {W}/brain-shift-voice-only.flac -filter_complex \"{fg}\" -map 0:v -map \"[a]\" -c:v copy "
   f"-c:a aac -b:a 192k -movflags +faststart {W}/brain-shift-final-with-voice-1080p.mp4")
sh(f"ffmpeg -v error -y -i {W}/brain-shift-final-with-voice-1080p.mp4 -vn -c:a flac {W}/brain-shift-final-mix.flac")
TITLES = ["opening", "problem-and-data", "drawing-a-volume", "warping-it", "how-much-one-point-matters", "skipping-empty-space",
          "light-and-accuracy", "seeing-the-difference", "results", "limits-and-credits"]
E = EDGES + [TOTAL]
for k in range(10):
    s, e = E[k], E[k + 1]; L = e - s; vb = int(6.5e6 * 8 / L * .96 - 128e3)
    c = f"-ss {s:.3f} -t {L:.3f} -i {W}/brain-shift-final-with-voice-1080p.mp4 -map 0:v -map 0:a -vf scale=1280:720 -c:v libx264 -preset slow -b:v {vb} -pix_fmt yuv420p"
    out = f"{W}/voiced-720p-{k + 1:02d}of10-{TITLES[k]}.mp4"
    sh(f"ffmpeg -v error -y {c} -pass 1 -passlogfile /tmp/c{k} -an -f mp4 /dev/null")
    sh(f"ffmpeg -v error -y {c} -pass 2 -passlogfile /tmp/c{k} -c:a aac -b:a 128k -movflags +faststart {out}")
sh(f"ffmpeg -v error -y -i {W}/brain-shift-final-mix.flac -filter_complex \"showwavespic=s=2400x300:split_channels=0\" -frames:v 1 {W}/mix-wave.png")
say("done")
