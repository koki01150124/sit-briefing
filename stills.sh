#!/usr/bin/env bash
cd "$(dirname "$0")"
export LD_LIBRARY_PATH="$PWD/.chrome-libs:/usr/lib/wsl/lib"
if grep -qi microsoft /proc/version 2>/dev/null; then export GALLIUM_DRIVER=d3d12 MESA_D3D12_DEFAULT_ADAPTER_NAME=NVIDIA; fi
mkdir -p "$1"; exec node scripts/stills.ts "$@"
