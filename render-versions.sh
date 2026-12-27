#!/usr/bin/env bash
# Every directing style of the search film: ./render-versions.sh [neon haze lidar crt thermal white]
cd "$(dirname "$0")"
i=0
for look in ${@:-neon haze lidar crt thermal white}; do
	COMP=Search ./render.sh render "out/versions/$look.mp4" --props="{\"look\":\"$look\"}" --concurrency=4 --codec=h264 --crf=17 --color-space=bt709 --audio-codec=aac --audio-bitrate=320k --timeout=180000 > "out/versions/$look.log" 2>&1 && echo "$look ok" || echo "$look FAILED"
done
