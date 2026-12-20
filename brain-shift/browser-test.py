"""Run installed Chrome in an isolated temporary profile and capture test frames."""
import base64
from pathlib import Path
import re
import subprocess
import tempfile
import sys

loop = "--loop" in sys.argv

tissue = "--tissue" in sys.argv
motion = "--motion" in sys.argv or tissue
measured = "--landmarks" in sys.argv or motion
root = Path(__file__).resolve().parent
names = ['baseline','union','slice','axis-x','axis-y','axis-z','far',
         'mri-volume','mri-volume-off','mri-slice','mri-overlay','mri-shifted',
         'mri-pair','mri-slices','mri-cut','mri-map']
if measured:
    names = ['resect-before-bands','resect-after-bands','resect-before','resect-after','resect-before-3d','resect-after-3d','resect-before-surface','resect-after-surface']
    if tissue: names=['resect-before-tissue','resect-after-tissue']
    loop = False
with tempfile.TemporaryDirectory(dir=root) as profile:
    page = subprocess.run([
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        '--headless=new', '--no-first-run', '--disable-background-networking',
        '--user-data-dir='+profile, '--dump-dom',
        (root/'index.html').as_uri()+('?loop' if loop else '?tissue' if tissue else '?motion' if motion else '') + ('#landmark-test' if measured else '#test')
    ], capture_output=True, text=True, timeout=120)
    status = re.search(r'id="status"[^>]*>(.*?)</figcaption>', page.stdout, re.S)
    if measured:
        status = re.search(r'id="lmLoading"[^>]*>(.*?)</div>', page.stdout, re.S)
    print(status[1] if status else page.stderr[-800:])
    if not status or not status[1].startswith('PASS'):
        print(page.stderr[-700:])
        raise SystemExit(1)
    for name in names:
        image = re.search('download="'+name+r'\.png" href="data:image/png;base64,([^"]+)',page.stdout)
        (root/(name+'.png')).write_bytes(base64.b64decode(image[1]))
    if motion:
        cmd=['webpmux']
        for i in range(41):
            match=re.search(f'download="step-{i}.webp" href="data:image/webp;base64,([^"]+)',page.stdout)
            (Path(profile)/f'{i}.webp').write_bytes(base64.b64decode(match[1]))
        for i in [*range(41),*range(39,0,-1)]:
            cmd.extend(['-frame',f'{profile}/{i}.webp','+70+0+0'])
        subprocess.run([*cmd,'-loop','0','-o',str(root/('resect-tissue.webp' if tissue else 'resect-motion.webp'))],check=True)
    if measured and not tissue:
        for name,fragment in [('resect-view','#slices'),('resect-cutaway','#cutaway')]:
            subprocess.run([
                '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
                '--headless=new','--no-first-run','--disable-background-networking',
                '--user-data-dir='+profile,'--force-device-scale-factor=1',
                '--window-size=1280,'+('1110' if fragment=='#cutaway' else '970'),
                '--hide-scrollbars','--virtual-time-budget=6000',
                '--screenshot='+str(root/(name+'.png')),(root/'index.html').as_uri()+fragment
            ],check=True,capture_output=True,timeout=90)
    if loop:
        # Left stays at the source. Only the right half updates each frame.
        cmd = ['webpmux', '-frame', f'{profile}/42.webp', '+50+0+0']
        for i in range(43):
            match = re.search(f'download="motion-{i}.webp" href="data:image/webp;base64,([^"]+)', page.stdout)
            (Path(profile)/f'{i}.webp').write_bytes(base64.b64decode(match[1]))
        for i in [*range(41,-1,-1), *range(1,42)]:
            cmd.extend(['-frame', f'{profile}/{i}.webp', '+50+640+0'])
        subprocess.run([*cmd, '-loop','0','-o',str(root/'mri-motion.webp')],check=True)
