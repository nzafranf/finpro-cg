#!/usr/bin/env bash
# Renders brag-output/composition in parts and joins them into brag-output/brag.mp4.
# One 11-minute render extracts every source clip at once, which stalled ffmpeg on a laptop;
# parts of one to three scenes each keep the extraction small. Needs ffmpeg and ffprobe on PATH.
set -euo pipefail
cd "$(dirname "$0")/../brag-output/composition"
export HYPERFRAMES_NO_TELEMETRY=1
CLI="node $HOME/.claude/skills/hyperframes/scripts/plugin-cli.mjs"
# Scene boundaries in seconds (brag-plan.md): title+opening, 02, 03+04, 05, 06, 07, 08, 09, 10+11.
CUTS=(0 42 102 222 297 387 462 537 597 660)
mkdir -p ../parts
: > ../parts/list.txt
for ((i = 0; i < ${#CUTS[@]} - 1; i++)); do
  out="../parts/part-$i.mp4"
  if [ ! -s "$out" ]; then
    $CLI render --quality looks --start "${CUTS[i]}" --end "${CUTS[i+1]}" -o "$out" > "../parts/part-$i.log" 2>&1
  fi
  echo "file 'part-$i.mp4'" >> ../parts/list.txt
  echo "part $i: ${CUTS[i]}-${CUTS[i+1]} s done"
done
ffmpeg -v error -y -f concat -safe 0 -i ../parts/list.txt -c copy -movflags +faststart ../brag.mp4
ffprobe -v error -show_entries format=duration -of csv=p=0 ../brag.mp4
