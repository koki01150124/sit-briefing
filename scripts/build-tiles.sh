#!/usr/bin/env bash
# Pictures on the dossier of the long film, taken from the film itself: ./scripts/build-tiles.sh <scratch dir>
cd "$(dirname "$0")/.."
export COMP=Mission
shot() { ./stills.sh "$1/$2" "$3" "{\"ssaa\":2,\"subframes\":8,\"hud\":false,\"walk\":\"\",\"campus\":\"\",\"mode\":$2}"; }
shot "$1" 0 2595,1081,1243,2038,2367 & shot "$1" 1 2595 & shot "$1" 2 2595 & wait
cp "$1/0/f2595.jpg" public/mission/person.jpg; cp "$1/0/f1081.jpg" public/mission/map.jpg; cp "$1/0/f1243.jpg" public/mission/station.jpg
cp "$1/0/f2038.jpg" public/mission/building.jpg; cp "$1/0/f2367.jpg" public/mission/room.jpg
cp "$1/1/f2595.jpg" public/mission/person-heat.jpg; cp "$1/2/f2595.jpg" public/mission/person-night.jpg
