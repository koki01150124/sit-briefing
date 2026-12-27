#!/usr/bin/env bash
# Pictures on the dossier of the long film, taken from the film itself: ./scripts/build-tiles.sh <scratch dir>
cd "$(dirname "$0")/.."
export COMP=Mission
shot() { ./stills.sh "$1/$2" "$3" "{\"ssaa\":2,\"subframes\":8,\"hud\":false,\"mode\":$2}"; }
shot "$1" 0 1510,400,522,1058,1270 & shot "$1" 1 1510 & shot "$1" 2 1510 & wait
cp "$1/0/f1510.jpg" public/mission/person.jpg; cp "$1/0/f400.jpg" public/mission/map.jpg; cp "$1/0/f522.jpg" public/mission/station.jpg
cp "$1/0/f1058.jpg" public/mission/building.jpg; cp "$1/0/f1270.jpg" public/mission/room.jpg
cp "$1/1/f1510.jpg" public/mission/person-heat.jpg; cp "$1/2/f1510.jpg" public/mission/person-night.jpg
