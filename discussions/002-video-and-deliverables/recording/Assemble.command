#!/bin/zsh
cd "${0:A:h}" || exit 1
export PYTHONPATH="$PWD/.tools:${PYTHONPATH:-}"
if ! python3 -c "import imageio_ffmpeg; assert imageio_ffmpeg.__version__=='0.6.0'" 2>/dev/null; then
  python3 -m pip install --target "$PWD/.tools" imageio-ffmpeg==0.6.0 || exit 1
  export PYTHONPATH="$PWD/.tools:$PYTHONPATH"
fi
python3 Assemble.py
