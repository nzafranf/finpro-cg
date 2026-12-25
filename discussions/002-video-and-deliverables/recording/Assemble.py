"""Mix full-length takes against the unchanged film and create the course ZIP locally."""
import json,math,os,subprocess,sys,zipfile,wave,statistics,array,tempfile,re
from pathlib import Path
here=Path(__file__).resolve().parent
os.chdir(here)
jobs=json.loads(Path('takes.json').read_text())
missing=[k for k in jobs if not Path('Voices',k+'.wav').exists()]
if missing: sys.exit('Still needed in Voices:\n'+'\n'.join(k+'.wav' for k in missing))
def validate(key,job):
    path=Path('Voices',key+'.wav')
    with wave.open(str(path)) as w:
        if (w.getnchannels(),w.getframerate(),w.getsampwidth())!=(1,48000,2) or abs(w.getnframes()/48000-job['duration'])>.12:
            sys.exit('Check WAV length or format for '+key)
        pcm=array.array('h',w.readframes(w.getnframes()))
    if sys.byteorder!='little':pcm.byteswap()
    levels=[]
    for a,b,txt in job['lines']:
        part=pcm[int(a*48000):int(b*48000)]
        rms=math.sqrt(sum(x*x for x in part)/max(1,len(part)))
        if rms<38:sys.exit(f'{key} sounds silent at {a:.1f} seconds. Check the take.')
        levels.append(rms)
    gain=min(6,2600/statistics.median(levels))
    if key.endswith('-10') and key!='Ganesha-10':gain*=.38
    return gain

gains={k:validate(k,v) for k,v in jobs.items()}
import imageio_ffmpeg
ff=imageio_ffmpeg.get_ffmpeg_exe()
group=Path('Group.txt').read_text().strip()
if not re.fullmatch(r'[^/\\:]+',group):sys.exit('Use a plain group name in Group.txt')
args=[ff,'-v','error','-xerror','-y','-i','Film-SFX.mp4']
filters=['[0:a]volume=0.60[fx]']
for i,(name,job) in enumerate(jobs.items(),1):
    args+=['-i',f'Voices/{name}.wav']
    a,b=job['lines'][0][0],job['lines'][-1][1]
    start=max(0,a-.4)
    end=min(job['duration'],b+.4)
    if name=='Zafran-09':endgap=",volume=0:enable='between(t,53.8,58.5)'"
    else:endgap=''
    filters.append(f'[{i}:a]highpass=f=75,volume={gains[name]:.5f},afade=t=in:st={start}:d=0.06,afade=t=out:st={end-.06}:d=0.06{endgap},adelay={round(job["at"]*1000)}:all=1[v{i}]')
filters.append('[fx]'+''.join(f'[v{i}]' for i in range(1,len(jobs)+1))+f'amix=inputs={len(jobs)+1}:duration=first:normalize=0,alimiter=limit=0.90:level=0:latency=1[mix]')
with tempfile.TemporaryDirectory(dir=here) as tmp:
    movie=Path(tmp)/'video.mp4'
    subprocess.run(args+['-filter_complex',';'.join(filters),'-map','0:v:0','-map','[mix]','-map','0:s:0','-map_chapters','0','-map_metadata','0','-c:v','copy','-c:a','aac','-b:a','192k','-c:s','copy','-movflags','+faststart','-t','754',str(movie)],check=True)
    report=Path('report.pdf')
    target=Path(tmp)/(group+'-FinalProject.zip')
    with zipfile.ZipFile('Implementation.zip') as src,zipfile.ZipFile(target,'w',zipfile.ZIP_DEFLATED) as z:
        for item in src.namelist():
            if not item.endswith('/'):z.writestr(item,src.read(item))
        z.write(report,'report.pdf')
        z.write(movie,'video.mp4',compress_type=zipfile.ZIP_STORED)
    with zipfile.ZipFile(target) as z:
        assert z.testzip() is None and 'brain-shift/index.html' in z.namelist()
        assert z.read('brain-shift/report.pdf')==z.read('report.pdf')
    dest=here/target.name
    if dest.exists():
        import time
        dest=here/(str(int(time.time()))+'-'+dest.name)
    target.rename(dest)
    print('Ready to review:',dest)
