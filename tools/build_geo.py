"""Step 3 of the map build: write geo.json for the page.

geo.json holds the bit-packed land mask, the land outlines (delta-encoded rings in
0.002-degree units) and the areas of Tsushima and Iki used for the 方可N里 calibration.

Run from anywhere:  python3 tools/build_geo.py   (after tools/raster.py)
"""
import base64, json, math, os
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
os.chdir(HERE)
from raster import LON0, LAT1, RES, NX, NY  # noqa: E402

land = np.load('land_mask.npy')
mask_b64 = base64.b64encode(np.packbits(land.astype(np.uint8).ravel()).tobytes()).decode()  # big-endian bits

g = json.load(open('land_full.geojson'))
Q = 500  # coordinates are stored as integers in 0.002-degree units


def ring_area_km2(r):
    lat0 = sum(p[1] for p in r) / len(r)
    kx, ky = 111.32 * math.cos(math.radians(lat0)), 110.574
    a = 0
    for (x1, y1), (x2, y2) in zip(r, r[1:] + r[:1]):
        a += (x1 * kx) * (y2 * ky) - (x2 * kx) * (y1 * ky)
    return abs(a) / 2


def contains(r, x, y):
    c = False
    for (x1, y1), (x2, y2) in zip(r, r[1:] + r[:1]):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            c = not c
    return c


rings, islands = [], {}
probe = {'對馬': [(129.33, 34.55), (129.27, 34.25)], '一支': [(129.72, 33.79)]}  # Tsushima is two polygons
for geom in g['geometries']:
    outer = geom['coordinates'][0]
    for name, pts in probe.items():
        for (x, y) in pts:
            if contains(outer, x, y):
                d = islands.setdefault(name, {'area_km2': 0, 'xs': [], 'ys': []})
                d['area_km2'] += ring_area_km2(outer)
                d['xs'] += [p[0] for p in outer]
                d['ys'] += [p[1] for p in outer]
    for r in geom['coordinates']:
        out, px, py, prev = [], 0, 0, None
        for x, y in r:
            qx, qy = round(x * Q), round(y * Q)
            if prev == (qx, qy):
                continue
            out += [qx - px, qy - py]
            px, py, prev = qx, qy, (qx, qy)
        if len(out) >= 6:
            rings.append(out)

for name, d in islands.items():
    xs, ys = d.pop('xs'), d.pop('ys')
    d['area_km2'] = round(d['area_km2'], 1)
    d['ns_km'] = round((max(ys) - min(ys)) * 110.574, 1)
    d['ew_km'] = round((max(xs) - min(xs)) * 111.32 * math.cos(math.radians(sum(ys) / len(ys))), 1)

geo = {
    'grid': {'lon0': LON0, 'lat1': LAT1, 'res': RES, 'nx': NX, 'ny': NY, 'mask': mask_b64},
    'q': Q, 'rings': rings, 'islands': islands,
    'source': 'Natural Earth 1:10m land (public domain), via world-atlas 2.0.2',
}
s = json.dumps(geo, separators=(',', ':'), ensure_ascii=False)
out_path = os.path.join(HERE, '..', 'geo.json')
open(out_path, 'w', encoding='utf-8').write(s)
print('geo.json:', len(s), 'bytes,', len(rings), 'rings; islands', islands)
