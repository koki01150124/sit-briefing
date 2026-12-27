#!/usr/bin/env bash
# Pictures on the dossier of the long film, taken from the film itself: ./scripts/build-tiles.sh <scratch dir>
cd "$(dirname "$0")/.."
export COMP=Mission
shot() { ./stills.sh "$1/$2" "$3" "{\"ssaa\":2,\"subframes\":8,\"hud\":false,\"mode\":$2}"; }
shot "$1" 0 2140,550,852,1479,1900 & shot "$1" 1 2140 & shot "$1" 2 2140 & wait
cp "$1/0/f2140.jpg" public/mission/person.jpg; cp "$1/0/f550.jpg" public/mission/map.jpg; cp "$1/0/f852.jpg" public/mission/station.jpg
cp "$1/0/f1479.jpg" public/mission/building.jpg; cp "$1/0/f1900.jpg" public/mission/room.jpg
cp "$1/1/f2140.jpg" public/mission/person-heat.jpg; cp "$1/2/f2140.jpg" public/mission/person-night.jpg
