"""Fetch the land cover round the campus (owner, Prompt 18, D43).

Usage: python tools/fetch_landcover.py   (needs: pip install rasterio numpy pillow)

Reads the scenery box from ESA WorldCover 2021 v200 (10 m, from Sentinel-1 and Sentinel-2 images;
Zanaga et al., 2022, doi:10.5281/zenodo.7254221, CC BY 4.0), tile N21E114, a cloud-optimised GeoTIFF
on ESA's public S3 bucket, so only the window is downloaded. It says, for each 10 m cell, whether
the ground is trees, shrubs, grass, farmland, built-up, bare, water, wetland or mangrove.

Writes data-raw/landcover/worldcover2021_box.png (8-bit greyscale: each pixel is the WorldCover
class code, row 0 at the north edge, in the tile's own WGS-84 grid) and worldcover2021_box.json
(the grid, the source and the class codes).
"""
import json
import pathlib

import numpy as np
import rasterio
from PIL import Image
from rasterio.windows import from_bounds

ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = 'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N21E114_Map.tif'
BOX = (114.1740, 22.6640, 114.2340, 22.7180)  # same box as data-raw/osm/query_surroundings_wide.overpassql
OUT = ROOT / 'data-raw/landcover'
CLASSES = {10: 'tree cover', 20: 'shrubland', 30: 'grassland', 40: 'cropland', 50: 'built-up', 60: 'bare / sparse vegetation',
           70: 'snow and ice', 80: 'permanent water bodies', 90: 'herbaceous wetland', 95: 'mangroves', 100: 'moss and lichen'}

with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', AWS_NO_SIGN_REQUEST='YES'):
    with rasterio.open(URL) as src:
        win = from_bounds(*BOX, transform=src.transform).round_offsets().round_lengths()
        a = src.read(1, window=win)
        t = src.window_transform(win)
OUT.mkdir(parents=True, exist_ok=True)
Image.fromarray(a.astype(np.uint8), 'L').save(OUT / 'worldcover2021_box.png', optimize=True)
codes, counts = np.unique(a, return_counts=True)
meta = {
    'source': 'ESA WorldCover 10 m 2021 v200 (doi:10.5281/zenodo.7254221), CC BY 4.0',
    'attribution': '© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium',
    'url': URL,
    'window': {'colOff': int(win.col_off), 'rowOff': int(win.row_off), 'cols': int(win.width), 'rows': int(win.height)},
    'west': t.c, 'north': t.f, 'degPerPixelX': t.a, 'degPerPixelY': -t.e,
    'cols': int(a.shape[1]), 'rows': int(a.shape[0]),
    'classes': {str(k): v for k, v in CLASSES.items()},
    'counts': {str(int(c)): int(n) for c, n in zip(codes, counts)},
}
(OUT / 'worldcover2021_box.json').write_text(json.dumps(meta, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
print(f"{a.shape[1]} x {a.shape[0]} cells ->", (OUT / 'worldcover2021_box.png').relative_to(ROOT), meta['counts'])
