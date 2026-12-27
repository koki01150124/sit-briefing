#!/usr/bin/env bash
# Pictures on the dossier of the long film, taken from the film itself: ./scripts/build-tiles.sh <scratch dir>
cd "$(dirname "$0")/.."
export COMP=Mission
shot() { ./stills.sh "$1/$2" "$3" "{\"ssaa\":2,\"subframes\":8,\"hud\":false,\"mode\":$2}"; }
shot "$1" 0 1630,520,642,1178,1390 & shot "$1" 1 1630 & shot "$1" 2 1630 & wait
cp "$1/0/f1630.jpg" public/mission/person.jpg; cp "$1/0/f520.jpg" public/mission/map.jpg; cp "$1/0/f642.jpg" public/mission/station.jpg
cp "$1/0/f1178.jpg" public/mission/building.jpg; cp "$1/0/f1390.jpg" public/mission/room.jpg
cp "$1/1/f1630.jpg" public/mission/person-heat.jpg; cp "$1/2/f1630.jpg" public/mission/person-night.jpg
