#!/usr/bin/env bash
# The long film: ./render-mission.sh   (voice: scripts/build-voice-gemini.ts, sound: scripts/build-sound.ts, dossier pictures: scripts/build-tiles.sh)
cd "$(dirname "$0")"
COMP=Mission ./render.sh render out/shonan-it-mission.mp4 --concurrency=2 --codec=h264 --crf=17 --color-space=bt709 --timeout=180000
