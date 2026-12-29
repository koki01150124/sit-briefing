#!/usr/bin/env bash
# Usage: ./render.sh render out/x.mp4 [flags] | ./render.sh still out/x.png --frame=90
# WSL2: Chrome's missing libraries live in .chrome-libs; WebGL runs on the GPU through Mesa's d3d12 driver.
set -euo pipefail
cd "$(dirname "$0")"
export LD_LIBRARY_PATH="$PWD/.chrome-libs:/usr/lib/wsl/lib:${LD_LIBRARY_PATH:-}"
if grep -qi microsoft /proc/version 2>/dev/null; then export GALLIUM_DRIVER=d3d12 MESA_D3D12_DEFAULT_ADAPTER_NAME=NVIDIA; fi
cmd=$1; out=$2; shift 2
# lossless frames on the way to the encoder; the default is JPEG at quality 80
[ "$cmd" = render ] && set -- --image-format=png "$@"
exec npx remotion "$cmd" src/index.ts "${COMP:-Briefing}" "$out" --gl="${GL:-angle-egl}" "$@"
