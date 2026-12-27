#!/usr/bin/env bash
# Pictures on the dossier of the long film, taken from the film itself: ./scripts/build-tiles.sh <scratch dir>
cd "$(dirname "$0")/.."
export COMP=Mission
shot() { ./stills.sh "$1/$2" "$3" "{\"ssaa\":2,\"subframes\":8,\"hud\":false,\"mode\":$2}"; }
shot "$1" 0 2770,1180,1350,2185,2530 & shot "$1" 1 2770 & shot "$1" 2 2770 & wait
cp "$1/0/f2770.jpg" public/mission/person.jpg; cp "$1/0/f1180.jpg" public/mission/map.jpg; cp "$1/0/f1350.jpg" public/mission/station.jpg
cp "$1/0/f2185.jpg" public/mission/building.jpg; cp "$1/0/f2530.jpg" public/mission/room.jpg
cp "$1/1/f2770.jpg" public/mission/person-heat.jpg; cp "$1/2/f2770.jpg" public/mission/person-night.jpg
