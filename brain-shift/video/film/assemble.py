"""Joins the eleven rendered parts into the final video and lays each part's voice-over on it.

Voice files go in voice/, named by part number, e.g. 03-drawing-a-volume-sean.wav or 03.m4a;
any audio format ffmpeg reads works. A part without a voice file stays silent. Voice longer
than its part is reported, never cut silently.
Run: python3 assemble.py  ->  final/Brain-Shift-Final-Project.mp4
"""
import json
import subprocess
from pathlib import Path

HERE = Path(__file__).parent
PARTS = ['p01', 'p02', 'p03', 'p04', 'p05', 'p06', 'p07', 'p08', 'p09', 'p10', 'p11']
OUT = HERE / 'final'


def duration(path):
    r = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'json', str(path)],
                       capture_output=True, text=True, check=True)
    return float(json.loads(r.stdout)['format']['duration'])


def voice_for(k):
    num = k[1:]
    hits = sorted(p for p in (HERE / 'voice').glob(f'{num}*') if p.is_file())
    return hits


def main():
    OUT.mkdir(exist_ok=True)
    clips, report = [], []
    for k in PARTS:
        video = HERE / 'renders' / f'{k}.mp4'
        if not video.exists():
            raise SystemExit(f'{video} is missing: render it with render_part.sh {k}')
        d = duration(video)
        voices = voice_for(k)
        part = OUT / f'{k}-with-voice.mp4'
        if voices:
            # several files for one part (part 9, part 10) play one after another
            inputs, filt, labels, t = [], [], [], 0.0
            for j, v in enumerate(voices):
                inputs += ['-i', str(v)]
                vd = duration(v)
                filt.append(f'[{j + 1}:a]aresample=48000,adelay={int(t * 1000)}:all=1[a{j}]')
                labels.append(f'[a{j}]')
                t += vd
            if t > d + .05:
                report.append(f'{k}: voice is {t:.1f} s, picture {d:.1f} s, voice runs over')
            filt.append(f'{"".join(labels)}amix=inputs={len(labels)}:normalize=0,apad,atrim=0:{d:.3f}[aout]')
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(video), *inputs, '-filter_complex', ';'.join(filt),
                            '-map', '0:v', '-map', '[aout]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
                            str(part)], check=True)
            report.append(f'{k}: {", ".join(v.name for v in voices)} ({t:.1f} s of {d:.1f} s)')
        else:
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(video), '-f', 'lavfi', '-i',
                            'anullsrc=r=48000:cl=stereo', '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac',
                            '-b:a', '192k', '-shortest', str(part)], check=True)
            report.append(f'{k}: no voice yet')
        clips.append(part)
    lst = OUT / 'list.txt'
    lst.write_text(''.join(f"file '{c}'\n" for c in clips))
    final = OUT / 'Brain-Shift-Final-Project.mp4'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', str(lst), '-c', 'copy',
                    '-movflags', '+faststart', str(final)], check=True)
    print('\n'.join(report))
    print(final, f'{duration(final):.1f} s')


if __name__ == '__main__':
    main()
