"""Fetch a regular elevation grid over the campus bounding box from OpenTopoData (SRTM 30 m).

Usage: python tools/fetch_dem_grid.py              -> data-raw/dem/srtm30m_grid.json (campus, 45 m)
       python tools/fetch_dem_grid.py surroundings -> data-raw/dem/srtm30m_surroundings.json (about 2.5 km
       round the campus, 75 m; scenery only, owner's request in docs/prompts/13, decision D28) SRTM is public domain (NASA/USGS); the service is
https://www.opentopodata.org (public API: max 100 points/request, 1 request/second).
SRTM is a surface model from 2000 that predates most campus construction and includes trees,
so it is used only as an APPROXIMATE, smoothed terrain.
"""
import json, math, pathlib, sys, time, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
GRIDS = {
    'campus': ('srtm30m_grid.json', (22.6840, 22.6975, 114.1935, 114.2130), 45.0),
    'surroundings': ('srtm30m_surroundings.json', (22.6640, 22.7180, 114.1740, 114.2340), 75.0),
}
name, (MIN_LAT, MAX_LAT, MIN_LON, MAX_LON), STEP_M = GRIDS[sys.argv[1] if len(sys.argv) > 1 else 'campus']
OUT = ROOT / 'data-raw/dem' / name
dlat = STEP_M / 111320.0
dlon = STEP_M / (111320.0 * math.cos(math.radians((MIN_LAT + MAX_LAT) / 2)))
rows = int(round((MAX_LAT - MIN_LAT) / dlat)) + 1
cols = int(round((MAX_LON - MIN_LON) / dlon)) + 1
pts = [(MIN_LAT + r * dlat, MIN_LON + c * dlon) for r in range(rows) for c in range(cols)]
heights = []
for i in range(0, len(pts), 100):
    chunk = pts[i:i + 100]
    url = 'https://api.opentopodata.org/v1/srtm30m?locations=' + '|'.join(f'{a:.6f},{b:.6f}' for a, b in chunk)
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'campus-wayfinder-dev/0.1'}), timeout=60) as r:
                res = json.loads(r.read())['results']
            heights += [x['elevation'] for x in res]
            break
        except Exception as e:
            print('retry', i, e); time.sleep(3)
    else:
        raise SystemExit('failed at chunk %d' % i)
    time.sleep(1.1)
OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_text(json.dumps({
    'source': 'SRTM 30 m (NASA/USGS, public domain) via OpenTopoData public API, dataset srtm30m',
    'retrieved': time.strftime('%Y-%m-%d'), 'min_lat': MIN_LAT, 'min_lon': MIN_LON, 'dlat': dlat, 'dlon': dlon,
    'rows': rows, 'cols': cols, 'row_order': 'south to north', 'heights_m': heights}, indent=0), encoding='utf-8')
print('grid', rows, 'x', cols, '=', len(heights), 'min', min(heights), 'max', max(heights))
