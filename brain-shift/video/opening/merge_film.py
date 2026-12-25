"""Join the film parts into one master (Kaggle CPU). Effects only on the master, so the team can record their own voice.
Between parts: the last frame holds 0.5 s and dips to black, the next part's first frame holds 0.5 s and comes up;
no part content is cut. Outputs: the 1080p master, the effects and placeholder-voice tracks for the whole film, a
voice-guide preview, and 720p chapter files under 7 MB (cut in the black of each transition)."""
import glob, json, os, subprocess, time
t0 = time.time(); log = lambda *a: print(f"[{time.time() - t0:6.0f}s]", *a, flush=True)
sh = lambda c: subprocess.run(c, shell=True, check=True)
sh("(apt-get update -qq; apt-get install -y -qq ffmpeg) > /tmp/apt.log 2>&1")
W = "/kaggle/working"
def find(name):
    f = glob.glob(f"/kaggle/input/**/{name}", recursive=True); assert f, name; return f[0]
names = ["opening"] + [f"part{n:02d}" for n in (2, 3, 4, 5, 6, 7, 8, 10, 11)]
P, D = 0.5, 1.0                                    # hold at each side of a join, dip length (= 2 P: nothing is lost)
dur = lambda f: float(subprocess.run(f"ffprobe -v error -show_entries format=duration -of csv=p=0 {f}", shell=True, capture_output=True, text=True).stdout)
parts = [dict(n=n, v=find(f"{n}-fx.mp4"), fx=find(f"{n}-fx.flac"), vo=find(f"{n}-voice-tts.flac")) for n in names]
for p in parts: p["d"] = dur(p["v"]); log(p["n"], p["d"])
N = len(parts); ins, g = [], []
for i, p in enumerate(parts):
    ins += ["-i", p["v"], "-i", p["fx"], "-i", p["vo"]]
    a, b = (P if i else 0), (P if i < N - 1 else 0)
    g.append(f"[{3*i}:v]fps=30,scale=1920:1080,setsar=1,format=yuv420p,tpad=start_mode=clone:start_duration={a}:stop_mode=clone:stop_duration={b}[v{i}]")
    for k, tag in ((1, "f"), (2, "o")):
        g.append(f"[{3*i+k}:a]aresample=48000,aformat=channel_layouts=stereo,afade=t=in:d=0.12,afade=t=out:st={p['d']-0.3:.3f}:d=0.3,"
                 f"adelay={int(a*1000)}:all=1,apad=pad_dur={b},atrim=0:{p['d']+a+b:.3f}[{tag}{i}]")
    p["L"] = p["d"] + a + b
acc, pv, pf, po, cuts = parts[0]["L"], "v0", "f0", "o0", []
for i in range(1, N):
    off = acc - D; cuts.append(off + D / 2)
    g.append(f"[{pv}][v{i}]xfade=transition=fadeblack:duration={D}:offset={off:.3f}[xv{i}]")
    g.append(f"[{pf}][f{i}]acrossfade=d={D}:c1=tri:c2=tri[xf{i}]")
    g.append(f"[{po}][o{i}]acrossfade=d={D}:c1=tri:c2=tri[xo{i}]")
    acc += parts[i]["L"] - D; pv, pf, po = f"xv{i}", f"xf{i}", f"xo{i}"
g.append(f"[{pf}]asplit=2[fxa][fxb]"); g.append(f"[{po}]anull[vob]")
total = acc; log("total", total, "cuts", cuts)
open("/tmp/g.txt", "w").write(";".join(g))
cmd = ["ffmpeg", "-v", "error", "-y", *ins, "-filter_complex_script", "/tmp/g.txt",
       "-map", f"[{pv}]", "-map", "[fxa]", "-c:v", "libx264", "-crf", "19", "-preset", "slow", "-pix_fmt", "yuv420p",
       "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", f"{W}/brain-shift-final-1080p.mp4",
       "-map", "[fxb]", f"{W}/brain-shift-final-effects-only.flac", "-map", "[vob]", f"{W}/brain-shift-placeholder-voice.flac"]
subprocess.run(cmd, check=True); log("master done")
# voice guide: mix, small, for timing a voiceover (never the master)
sh(f"ffmpeg -v error -y -i {W}/brain-shift-final-1080p.mp4 -i {W}/brain-shift-placeholder-voice.flac -filter_complex "
   f"\"[0:a][1:a]amix=inputs=2:normalize=0[a]\" -map 0:v -map \"[a]\" -vf scale=640:360 -c:v libx264 -crf 34 -preset slow -c:a aac -b:a 64k {W}/voice-guide-360p.mp4")
sh(f"ffmpeg -v error -y -i {W}/brain-shift-placeholder-voice.flac -c:a libmp3lame -b:a 48k {W}/brain-shift-placeholder-voice.mp3")
# 720p chapters under 7 MB, cut in the black of each transition
edges = [0] + cuts + [total]
for k in range(N):
    s, e = edges[k], edges[k + 1]; L = e - s
    vb = int(6.5e6 * 8 / L * .96 - 128e3)
    c = f"-ss {s:.3f} -t {L:.3f} -i {W}/brain-shift-final-1080p.mp4 -map 0:v -map 0:a -vf scale=1280:720 -c:v libx264 -preset slow -b:v {vb} -pix_fmt yuv420p"
    out = f"{W}/final-720p-{k + 1:02d}of{N:02d}-{parts[k]['n']}.mp4"
    sh(f"ffmpeg -v error -y {c} -pass 1 -passlogfile /tmp/c{k} -an -f mp4 /dev/null")
    sh(f"ffmpeg -v error -y {c} -pass 2 -passlogfile /tmp/c{k} -c:a aac -b:a 128k -movflags +faststart {out}")
    log(out, os.path.getsize(out))
json.dump({"total": total, "cuts": cuts, "parts": [{k: p[k] for k in ("n", "d")} for p in parts]}, open(f"{W}/timeline.json", "w"), indent=1)
for k in range(12):
    t = total * (k + .5) / 12; sh(f"ffmpeg -v error -y -ss {t:.2f} -i {W}/brain-shift-final-1080p.mp4 -frames:v 1 -vf scale=480:270 /tmp/s{k:02d}.png")
for i, c in enumerate(cuts[:3]):
    for j, dt in enumerate((-.45, -.2, 0, .2, .45)):
        sh(f"ffmpeg -v error -y -ss {c + dt:.2f} -i {W}/brain-shift-final-1080p.mp4 -frames:v 1 -vf scale=384:216 /tmp/j{i}{j}.png")
sh(f"ffmpeg -v error -y -i /tmp/s%02d.png -vf tile=4x3 {W}/final-sheet.png")
sh(f"ffmpeg -v error -y -i /tmp/j%02d.png -vf tile=5x3 {W}/joins-sheet.png")
log("done")
