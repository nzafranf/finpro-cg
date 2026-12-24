"""Cut one part of the film together: our 3D pieces, the real footage from the per-part clips, and the
synthesised effects track (sfx.py).   python assemble.py part02 <3d.mp4> <real.mp4> <sfx.wav> <out> [words.json]
Real footage comes in through emphasis.py, which also covers its speaker name and chapter tag."""
import json, subprocess, sys

FPS = 30


def from_edl(name):
    """edl/<name>.json: {"total": s, "clips": [{"src": "3d" | "real", "in": s, "out": s}, ...], "xfade": [s between clips]}.
    "3d" reads input 0 (the 3D render), "real" input 1 (the emphasis render). Durations add up minus the cross-fades."""
    import os
    j = json.load(open(os.path.join(os.path.dirname(__file__), 'edl', name + '.json'), encoding='utf8'))
    n = f"fps={FPS},settb=AVTB,format=yuv420p"; g = []
    for k, c in enumerate(j["clips"]):
        g.append(f"[{0 if c['src'] == '3d' else 1}:v]trim={c['in']}:{c['out']},setpts=PTS-STARTPTS,{n}[c{k}]")
    if len(j["clips"]) == 1: g.append("[c0]null[v]")
    acc, prev = j["clips"][0]["out"] - j["clips"][0]["in"], "c0"
    for k in range(1, len(j["clips"])):
        d = j["xfade"][k - 1]; out = "v" if k == len(j["clips"]) - 1 else f"x{k}"
        g.append(f"[{prev}][c{k}]xfade=transition=fade:duration={d}:offset={acc - d:.3f}[{out}]")
        acc += j["clips"][k]["out"] - j["clips"][k]["in"] - d; prev = out
    return ";".join(g), j["total"]


def opening(d3, real):
    """The opening is all 3D; the second input is unused."""
    return f"[0:v]setpts=PTS-STARTPTS,fps={FPS},settb=AVTB,format=yuv420p[v]", 42.0


def part02(d3, real):
    """0-6.5 probe (3D) | the real panes with emphasis (emphasis.py), 6-24 | 13.5 s glass block (3D).
    Hard edges at both ends: parts are stitched together later."""
    n = f"fps={FPS},settb=AVTB,format=yuv420p"
    g = [f"[0:v]trim=0:6.5,setpts=PTS-STARTPTS,{n}[a]",
         f"[1:v]setpts=PTS-STARTPTS,{n}[r]",
         f"[0:v]trim=6.5:20,setpts=PTS-STARTPTS,{n}[b]",
         "[a][r]xfade=transition=fade:duration=0.5:offset=6.0[x1]",
         "[x1][b]xfade=transition=fade:duration=0.5:offset=23.5[v]"]
    return ";".join(g), 37.0


if __name__ == '__main__':
    # The placeholder voice never gets baked in. From one run (out = a name without extension):
    #   <out>-fx.mp4         video + effects only: the master, for recording our own voiceover over it
    #   <out>-fx.wav         the effects alone          <out>-voice-tts.wav   the placeholder voice alone, timed to the part
    #   <out>-preview.mp4    for watching: track 1 = voice + effects, track 2 = effects, track 3 = voice
    # optional 6th argument: words.json from tts.py; without it there is no voice and no preview.
    name, d3, real, sfx, out = sys.argv[1:6]
    voice = json.load(open(sys.argv[6])) if len(sys.argv) > 6 else []
    graph, total = globals()[name](d3, real) if name in globals() else from_edl(name)
    ins = ["-i", d3, "-i", real, "-i", sfx]
    graph += ";[2:a]volume=1.6,aformat=sample_rates=48000:channel_layouts=stereo,asplit=3[fx1][fx2][fx3]"
    for k, line in enumerate(voice):
        ins += ["-i", line["file"]]
        graph += f";[{3 + k}:a]aresample=48000,aformat=channel_layouts=stereo,adelay={int(line['start'] * 1000)}:all=1,volume=1.5[v{k}]"
    if voice:
        graph += ";" + "".join(f"[v{k}]" for k in range(len(voice))) + f"amix=inputs={len(voice)}:normalize=0,apad,atrim=0:{total},asplit=3[vo1][vo2][vo3]"
        graph += ";[fx1][vo1]amix=inputs=2:normalize=0:duration=first[mix]"
    enc = ["-c:v", "libx264", "-crf", "18", "-preset", "medium", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart"]
    cmd = ["ffmpeg", "-v", "error", "-y", *ins, "-filter_complex", graph, "-t", str(total)]
    if voice:
        cmd += ["-map", "[v]", "-map", "[mix]", "-map", "[fx2]", "-map", "[vo2]", *enc,
                "-metadata:s:a:0", "title=voice + effects", "-metadata:s:a:1", "title=effects only", "-metadata:s:a:2", "title=placeholder voice (TTS)",
                "-disposition:a:0", "default", "-disposition:a:1", "0", "-disposition:a:2", "0", out + "-preview.mp4",
                "-map", "[fx3]", "-t", str(total), out + "-fx.wav", "-map", "[vo3]", "-t", str(total), out + "-voice-tts.wav"]
    else:
        cmd += ["-map", "[v]", "-map", "[fx2]", *enc, out + "-fx.mp4", "-map", "[fx3]", "-t", str(total), out + "-fx.wav"]
        graph = graph.replace("asplit=3[fx1][fx2][fx3]", "asplit=2[fx2][fx3]"); cmd[cmd.index("-filter_complex") + 1] = graph
    subprocess.run(cmd, check=True)
    if voice:                                  # the master: same pictures, effects track only, no re-encode
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", out + "-preview.mp4", "-map", "0:v", "-map", "0:a:1", "-c", "copy",
                        "-disposition:a:0", "default", "-movflags", "+faststart", out + "-fx.mp4"], check=True)
    print("wrote", out + "-*")
