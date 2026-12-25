#!/usr/bin/env bash
# Invoke from brain-shift after applying the accompanying benchmark patch.
set -eu
export STUDY_DIR="${1:?Pass a directory outside the repository for the data and outputs}"
mkdir -p "$STUDY_DIR"
base=https://huggingface.co/datasets/MedOtter/RESECT-SEG/resolve/e86fb37dd93f7a9c64e48952f71410af59b04b9b
for c in Case2 Case3; do
  for file in dataset/$c/$c-T1.nii.gz landmarks/$c/$c-MRI-beforeUS.tag landmarks/$c/$c-MRI-afterUS.tag; do
    dest=$STUDY_DIR/${file##*/}
    if [ ! -f "$dest" ]; then curl --fail --retry 2 -L "$base/$file" -o "$dest"; fi
  done
done
python3 prepare_validation.py "$STUDY_DIR"
python3 validate_blocks.py "$STUDY_DIR"
for pair in 24 34 14 38 12 28 18 32 22; do
  SUBJECT=${pair:0:1} BRICK=${pair:1:1} node check-bounds.mjs
done
python3 summarize_validation.py "$STUDY_DIR"
python3 capture_example.py "$STUDY_DIR"
if [ "$(uname -s)" = Darwin ]; then python3 memory_validation.py "$STUDY_DIR"; fi
# Repeat the 4 mm conditions in two cyclic orders to expose timing variation.
for run in 2 3; do
  mkdir -p "$STUDY_DIR/run$run"
  cp "$STUDY_DIR"/case{2,3}.json "$STUDY_DIR/run$run/"
  order="3 1 2"
  if [ "$run" = 3 ]; then order="1 2 3"; fi
  for c in $order; do
    STUDY_DIR="$STUDY_DIR/run$run" SUBJECT=$c BRICK=4 node check-bounds.mjs
  done
done
python3 repeated_runs.py "$STUDY_DIR"
