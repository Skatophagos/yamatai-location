#!/bin/sh
# Rebuild geo.json from Natural Earth. Needs Node.js (npm) and Python 3 with numpy and Pillow.
# Usage:  sh tools/build_map.sh
set -e
cd "$(dirname "$0")"
npm install
# Step 1: clip the 1:10m land polygons to East Asia and split them into single polygons.
npx mapshaper -i node_modules/world-atlas/land-10m.json -clip bbox=116,21,146,42 -explode \
  -o format=geojson precision=0.0001 land_full.geojson
python3 raster.py       # Step 2: land/sea mask
python3 build_geo.py    # Step 3: geo.json
