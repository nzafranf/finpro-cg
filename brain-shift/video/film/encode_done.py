"""Encodes footage for every shot that capture_film.mjs has finished (listed in its log)."""
import re, sys
from pathlib import Path
from pathlib import Path
import prepare
done = [l.split()[0] for l in open(Path(__file__).parent / 'capture.log') if re.match(r'^\S+\s+\d+ frames', l)]
for shot in done:
    if shot.startswith('p2-planes') or shot.startswith('p6-count'):
        continue
    name = 'p8-pair-both' if shot == 'p8-pair' else shot
    out = prepare.OUT / 'footage' / f'{name}.mp4'
    if out.exists():
        continue
    prepare.encode(prepare.FILM / shot, name, crop='all' if shot == 'p8-pair' else 'last', size=1800 if shot == 'p8-pair' else None)
