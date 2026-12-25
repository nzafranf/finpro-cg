"""Build the ZIP we hand in: the committed files of this folder, the report and the video.

    python -B make_zip.py "GROUP NAME" --report report.pdf --video video.mp4

Only committed files are packed, so local test output never slips in.
The fur project in the same repository is left out.
"""
import argparse
import io
from pathlib import Path
import subprocess
import sys
import zipfile

ROOT = Path(__file__).resolve().parent
parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
parser.add_argument('group', help='group name, used in the file name')
parser.add_argument('--report', type=Path, help='final report as a PDF')
parser.add_argument('--video', type=Path, help='final video, or a text file with its link')
parser.add_argument('--draft', action='store_true', help='allow a missing report or video')
parser.add_argument('--out', type=Path, default=Path.cwd(), help='folder for the ZIP')
args = parser.parse_args()

def git(*command):
    return subprocess.run(['git', *command], cwd=ROOT, check=True, capture_output=True).stdout

missing = [name for name in ('report', 'video') if not getattr(args, name)]
if missing and not args.draft:
    sys.exit('Missing: ' + ', '.join(missing) + '. Add --draft for a test ZIP.')
for path in (args.report, args.video):
    if path and not path.is_file():
        sys.exit(f'Not found: {path}')
if git('status', '--porcelain', '--', '.').strip():
    sys.exit('This folder has uncommitted changes. Commit them first, so the ZIP matches the repository.')

target = args.out / f'{args.group}-FinalProject.zip'
# Inside a subfolder, git archive packs that folder only. Keep line endings as committed, also on Windows.
committed = zipfile.ZipFile(io.BytesIO(git('-c', 'core.autocrlf=false', 'archive', '--format=zip', 'HEAD')))
with zipfile.ZipFile(target, 'w', zipfile.ZIP_DEFLATED) as out:
    for name in committed.namelist():
        if not name.endswith('/'):
            out.writestr('brain-shift/' + name, committed.read(name))
    for path, name in ((args.report, 'report'), (args.video, 'video')):
        if path:
            out.write(path, name + path.suffix.lower())
with zipfile.ZipFile(target) as check:
    names = check.namelist()
    if check.testzip() or 'brain-shift/index.html' not in names:
        sys.exit('The ZIP is damaged or incomplete')
print(f'{target}: {len(names)} files, {target.stat().st_size / 1e6:.1f} MB, commit {git("rev-parse", "--short", "HEAD").decode().strip()}')
if missing:
    print('DRAFT, still missing:', ', '.join(missing))
