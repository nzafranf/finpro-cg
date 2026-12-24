"""Cut one part of the film together: our 3D pieces, the real footage from the per-part clips, and the
synthesised effects track (sfx.py).   python assemble.py part02 <3d.mp4> <real.mp4> <sfx.wav> <out.mp4>
Real footage keeps its pictures; we only cover its speaker name and chapter tag, as in the opening."""
import subprocess, sys

FPS = 30
COVER = "drawbox=x=56:y=992:w=320:h=58:color=0x04080e:t=fill,drawbox=x=56:y=38:w=350:h=62:color=0x04080e:t=fill"


def part02(d3, real):
    """0-6.5 probe (3D) | pair 9 panes, real 22-30 s | pair 6 panes, real 38-46 s, held 2.4 s | 13.5 s glass block (3D)."""
    n = lambda: f"fps={FPS},settb=AVTB,format=yuv420p"
    g = [f"[0:v]trim=0:6.5,setpts=PTS-STARTPTS,{n()}[a]",
         f"[1:v]trim=22:30,setpts=PTS-STARTPTS,{COVER},{n()}[r1]",
         f"[1:v]trim=38:46,setpts=PTS-STARTPTS,tpad=stop_mode=clone:stop_duration=2.4,{COVER},{n()}[r2]",
         f"[0:v]trim=6.5:20,setpts=PTS-STARTPTS,{n()}[b]",
         "[a][r1]xfade=transition=fade:duration=0.5:offset=6.0[x1]",
         "[x1][r2]xfade=transition=fade:duration=0.4:offset=13.6[x2]",
         "[x2][b]xfade=transition=fade:duration=0.5:offset=23.5[v]"]
    return ";".join(g), 37.0


if __name__ == '__main__':
    name, d3, real, sfx, out = sys.argv[1:6]
    graph, total = globals()[name](d3, real)
    graph += ";[2:a]volume=1.6,aformat=sample_rates=48000:channel_layouts=stereo[aud]"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", d3, "-i", real, "-i", sfx, "-filter_complex", graph,
                    "-map", "[v]", "-map", "[aud]", "-t", str(total), "-c:v", "libx264", "-crf", "18", "-preset", "medium",
                    "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", out], check=True)
    print("wrote", out)
