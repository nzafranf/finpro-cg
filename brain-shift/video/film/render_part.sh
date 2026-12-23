#!/bin/bash
# render_part.sh p07 ... -> renders/p07.mp4, each from its own one-part project in parts/
for p in "$@"; do
  cd "$(dirname "$0")"/parts/$p
  HYPERFRAMES_RENDER_DETACHED=1 npx --yes hyperframes@0.10.63 render --crf 18 --include-outside-files --output "$(dirname "$0")"/renders/$p.mp4 --quiet > "$(dirname "$0")"/renders/$p.log 2>&1
  echo "$p done $(date +%H:%M:%S) $(ffprobe -v error -show_entries format=duration -of csv=p=0 "$(dirname "$0")"/renders/$p.mp4 2>/dev/null)"
done
