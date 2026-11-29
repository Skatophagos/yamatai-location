"""Step 2 of the map build: rasterise the clipped Natural Earth land polygons to a
0.025-degree land/sea mask, open the straits that are narrower than one cell,
and write preview PNGs for checking by eye.

Run from anywhere:  python3 tools/raster.py   (needs numpy and Pillow)
Reads tools/land_full.geojson, writes tools/land_mask.npy and preview PNGs."""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
import numpy as np
from PIL import Image, ImageDraw

RES = 0.025
LON0, LON1, LAT0, LAT1 = 122.0, 142.5, 24.0, 39.5
NX = int(round((LON1 - LON0) / RES))
NY = int(round((LAT1 - LAT0) / RES))
SS = 4  # supersampling for area-weighted land fraction

def to_px(lon, lat, s=1):
    return ((lon - LON0) / RES * s, (LAT1 - lat) / RES * s)

def rasterize(geoms):
    img = Image.new('L', (NX * SS, NY * SS), 0)
    d = ImageDraw.Draw(img)
    for g in geoms:
        rings = g['coordinates']
        d.polygon([to_px(x, y, SS) for x, y in rings[0]], fill=255)
        for hole in rings[1:]:
            d.polygon([to_px(x, y, SS) for x, y in hole], fill=0)
    a = np.asarray(img, dtype=np.float32) / 255.0
    frac = a.reshape(NY, SS, NX, SS).mean(axis=(1, 3))
    return frac

# Straits that are narrower than a grid cell: list of polylines (lon,lat) to force open.
STRAITS = {
    '關門海峽': [(130.86, 33.93), (130.93, 33.955), (130.98, 33.97), (131.03, 33.95)],
    '明石海峽': [(134.96, 34.66), (135.02, 34.61), (135.06, 34.57)],
    '鳴門海峽': [(134.62, 34.26), (134.65, 34.23), (134.69, 34.20)],
    '紀淡海峽': [(135.00, 34.30), (135.06, 34.25), (135.10, 34.20)],
    '平戶瀨戶': [(129.55, 33.40), (129.585, 33.36), (129.60, 33.32)],
    '早崎瀨戶': [(130.12, 32.55), (130.17, 32.57), (130.22, 32.60)],
    '來島海峽': [(132.95, 34.15), (133.00, 34.12), (133.05, 34.10)],
    '備讚瀨戶': [(133.55, 34.42), (133.75, 34.42), (133.95, 34.43), (134.10, 34.45)],
    '音戶瀨戶': [(132.52, 34.20), (132.53, 34.18)],
    '對馬淺茅灣': [(129.20, 34.30), (129.30, 34.30), (129.36, 34.29)],
    '黑之瀨戶': [(130.18, 32.22), (130.21, 32.20), (130.24, 32.18)],
}

def carve(mask, pts):
    # Bresenham-ish dense sampling along the polyline, force cells to sea
    prev = None
    for (x0, y0), (x1, y1) in zip(pts[:-1], pts[1:]):
        n = int(max(abs(x1 - x0), abs(y1 - y0)) / (RES / 4)) + 1
        for t in np.linspace(0, 1, n):
            x = x0 + (x1 - x0) * t; y = y0 + (y1 - y0) * t
            i = int((LAT1 - y) / RES); j = int((x - LON0) / RES)
            if 0 <= i < NY and 0 <= j < NX:
                mask[i, j] = 0
                # keep the channel 4-connected: fill the elbow of a diagonal step
                if prev and prev[0] != i and prev[1] != j:
                    mask[prev[0], j] = 0
                prev = (i, j)

if __name__ == '__main__':
    os.chdir(HERE)
    g = json.load(open('land_full.geojson'))
    frac = rasterize(g['geometries'])
    land = (frac >= 0.5).astype(np.uint8)
    for name, pts in STRAITS.items():
        carve(land, pts)
    np.save('land_mask.npy', land)
    np.save('land_frac.npy', frac)
    print('grid', NX, NY, 'land cells', int(land.sum()), 'sea', int(land.size - land.sum()))
    img = Image.fromarray((255 - land * 180).astype(np.uint8))
    img.save('mask_full.png')
    # Zoom crops for checking
    def crop(name, lon0, lon1, lat0, lat1, scale=4):
        j0, j1 = int((lon0 - LON0) / RES), int((lon1 - LON0) / RES)
        i0, i1 = int((LAT1 - lat1) / RES), int((LAT1 - lat0) / RES)
        sub = land[i0:i1, j0:j1]
        im = Image.fromarray((255 - sub * 180).astype(np.uint8)).resize((sub.shape[1] * scale, sub.shape[0] * scale), Image.NEAREST)
        im.save(f'crop_{name}.png')
    crop('kyushu_n', 128.8, 131.6, 32.8, 35.3)
    crop('seto', 130.7, 135.6, 33.2, 35.0)
    crop('kanmon', 130.6, 131.4, 33.7, 34.2, 12)
