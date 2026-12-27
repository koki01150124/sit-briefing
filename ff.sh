#!/usr/bin/env bash
# ff.sh ffmpeg|ffprobe args... : the binaries bundled with Remotion
D="$(cd "$(dirname "$0")" && pwd)/node_modules/@remotion/compositor-linux-x64-gnu"
b=$1; shift; LD_LIBRARY_PATH="$D" exec "$D/$b" "$@"
