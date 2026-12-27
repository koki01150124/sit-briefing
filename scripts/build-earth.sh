#!/usr/bin/env bash
# Pictures of the approach -> public/earth: ./scripts/build-earth.sh <work dir>   (needs curl and ImageMagick; about 700 ground tiles, kept in the work dir)
set -uo pipefail
OUT="$(cd "$(dirname "$0")/.." && pwd)/public/earth"; mkdir -p "$1/tiles" "$OUT"; cd "$1"
GSI=https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto
NASA='https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&CRS=EPSG:4326&FORMAT=image/jpeg'
# zoom, first tile, tiles across and down: the same numbers as TILES in src/approach/scene.ts
sheet() {
	local z=$1 x0=$2 y0=$3 nx=$4 ny=$5 list=() x y f
	for ((y = y0; y < y0 + ny; y++)); do for ((x = x0; x < x0 + nx; x++)); do echo "$z $x $y"; done; done | xargs -P 6 -L 1 bash -c 'f=tiles/$1_$2_$3.jpg; [ -s $f ] || curl -sSf -m 30 --retry 2 -o $f '"$GSI"'/$1/$2/$3.jpg || rm -f $f' _ # there are none far out at sea
	for ((y = y0; y < y0 + ny; y++)); do for ((x = x0; x < x0 + nx; x++)); do f=tiles/${z}_${x}_${y}.jpg; [ -f "$f" ] || f=xc:black; list+=("$f"); done; done
	montage "${list[@]}" -background black -tile "${nx}x$ny" -geometry 256x256+0+0 -colorspace Gray -quality 86 "$OUT/$6.jpg"
}
sheet 10 905 399 8 8 z10; sheet 12 3633 1609 8 8 z12; sheet 14 14546 6449 8 8 z14; sheet 16 58196 25808 8 8 z16; sheet 14 14535 6450 18 25 way
curl -sSf -o "$OUT/night.jpg" "$NASA&LAYERS=VIIRS_Black_Marble&TIME=2016-01-01&BBOX=-90,-180,90,180&WIDTH=8192&HEIGHT=4096"
curl -sSf -o "$OUT/japan.jpg" "$NASA&LAYERS=VIIRS_Black_Marble&TIME=2016-01-01&BBOX=25.6585,127.7013,45.6585,151.7013&WIDTH=4096&HEIGHT=3413"
curl -sSf -o day-colour.jpg "$NASA&LAYERS=BlueMarble_ShadedRelief_Bathymetry&BBOX=-90,-180,90,180&WIDTH=4096&HEIGHT=2048" && convert day-colour.jpg -colorspace Gray -quality 86 "$OUT/day.jpg"
