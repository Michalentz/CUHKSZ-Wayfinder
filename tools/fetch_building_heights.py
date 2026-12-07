"""Cut the building-height estimate for the area round the campus (owner, Prompt 17, D40).

Usage: python tools/fetch_building_heights.py PATH/TO/CNBH10m_X115Y23.tif   (needs: pip install rasterio)

Source: CNBH-10m, "A first Chinese building height estimate at 10 m resolution (CNBH-10 m) using
multi-source earth observations and machine learning" (Wu et al., 2023; doi:10.5281/zenodo.7923866,
CC BY 4.0): building height in 2020 on a 10 m grid, from radar, optical and night-light images with
a random forest (RMSE 6.1 m against real buildings, nationally). The tile X115Y23 covers the
campus; download it from the Zenodo record (about 76 MB) and pass its path.

The tile is resampled (nearest cell) onto the campus frame (x east, z south of 22.6905 N,
114.2035 E) every 10 m over the scenery box, and written as a 16-bit greyscale PNG of decimetres
(0 = no building) with a JSON sidecar giving the grid:
  data-raw/buildings/cnbh10m_local.png, data-raw/buildings/cnbh10m_local.json
"""
import json, math, pathlib, sys

import numpy as np
import rasterio
from PIL import Image
from rasterio.warp import transform as warp

ROOT = pathlib.Path(__file__).resolve().parent.parent
GEO = json.loads((ROOT / 'src/data/geography/campus.generated.json').read_text(encoding='utf-8'))
ORIGIN_LAT, ORIGIN_LON = GEO['meta']['origin']['lat'], GEO['meta']['origin']['lon']
M_PER_DEG = GEO['meta']['metresPerDegree']
KX = math.cos(math.radians(ORIGIN_LAT))
BOX = (114.1740, 22.6640, 114.2340, 22.7180)
STEP = 10.0
OUT_PNG = ROOT / 'data-raw/buildings/cnbh10m_local.png'
OUT_JSON = ROOT / 'data-raw/buildings/cnbh10m_local.json'

x0 = (BOX[0] - ORIGIN_LON) * KX * M_PER_DEG
x1 = (BOX[2] - ORIGIN_LON) * KX * M_PER_DEG
z0 = (ORIGIN_LAT - BOX[3]) * M_PER_DEG  # north edge
z1 = (ORIGIN_LAT - BOX[1]) * M_PER_DEG
cols, rows = int((x1 - x0) / STEP) + 1, int((z1 - z0) / STEP) + 1
xs = x0 + np.arange(cols) * STEP
zs = z0 + np.arange(rows) * STEP
gx, gz = np.meshgrid(xs, zs)
lon = ORIGIN_LON + gx / (KX * M_PER_DEG)
lat = ORIGIN_LAT - gz / M_PER_DEG

with rasterio.open(sys.argv[1]) as src:
    ex, ey = warp('EPSG:4326', src.crs, lon.ravel().tolist(), lat.ravel().tolist())
    inv = ~src.transform
    cr = [inv * (x, y) for x, y in zip(ex, ey)]
    c = np.floor(np.array([p[0] for p in cr])).astype(int)
    r = np.floor(np.array([p[1] for p in cr])).astype(int)
    if c.min() < 0 or r.min() < 0 or c.max() >= src.width or r.max() >= src.height:
        raise SystemExit('the tile does not cover the whole box: is it CNBH10m_X115Y23.tif?')
    win = rasterio.windows.Window(int(c.min()), int(r.min()), int(c.max() - c.min() + 1), int(r.max() - r.min() + 1))
    a = src.read(1, window=win)
    nodata = src.nodata
    h = a[r - int(r.min()), c - int(c.min())].astype(float)
    if nodata is not None:
        h[h == nodata] = 0
    h[~np.isfinite(h)] = 0
    h = np.clip(h, 0, 6553).reshape(rows, cols)
    crs = str(src.crs)

Image.fromarray(np.round(h * 10).astype(np.uint16)).save(OUT_PNG, optimize=True)
OUT_JSON.write_text(json.dumps({
    'source': 'CNBH-10m (Wu et al., 2023), doi:10.5281/zenodo.7923866, CC BY 4.0, tile CNBH10m_X115Y23.tif',
    'tileCrs': crs,
    'note': 'Building height (2020) resampled (nearest cell) onto the campus frame; PNG values are decimetres, 0 = no building; row 0 is the north edge.',
    'originX': round(float(x0), 2), 'originZ': round(float(z0), 2), 'step': STEP, 'cols': cols, 'rows': rows,
}, indent=1), encoding='utf-8')
print(f'{cols}x{rows} cells, {int((h > 0).sum())} with a building, max {h.max():.1f} m -> {OUT_PNG.relative_to(ROOT)}')
