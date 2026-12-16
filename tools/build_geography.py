"""Build src/data/geography/campus.generated.json from the raw OSM extracts and DEM grid.

Usage:  python tools/build_geography.py

Local coordinate system used throughout the app:
  origin  = ORIGIN_LAT, ORIGIN_LON (centre of the campus area)
  x       = metres east of the origin
  z       = metres SOUTH of the origin (three.js convention: north is -z)
  y       = metres above BASE_ELEVATION (set by the app with optional vertical exaggeration)
Projection: local equirectangular with x scaled by cos(ORIGIN_LAT). Error < 0.1 m over 2 km.

Scope rules (docs/SOURCE_AUDIT.md, decision D3):
  - Features are kept only inside the three campus outlines (Upper, Lower, Middle), with a
    small buffer so roads reach the gates.
  - Owner corrections to OSM (data-raw/osm/owner_corrections.json) are applied first.
  - Exception: the University Drive (大学道) corridor between the campus areas, which the
    shuttles use. It is kept as road geometry only, together with its unnamed one-way junction
    ways (roundabout halves and slip roads) that join it inside the corridor box.
"""
import json, math, pathlib, sys, time

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from osm_corrections import PAVED_WAYS, apply as apply_corrections, check_all_applied, paved_areas  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
CAMPUS = json.loads((ROOT / 'data-raw/osm/osm_campus_features_2026-12-04.json').read_text(encoding='utf-8'))
ROADS = json.loads((ROOT / 'data-raw/osm/osm_roads_surroundings_2026-12-04.json').read_text(encoding='utf-8'))
DEM = json.loads((ROOT / 'data-raw/dem/srtm30m_grid.json').read_text(encoding='utf-8'))
OUT = ROOT / 'src/data/geography/campus.generated.json'

ORIGIN_LAT, ORIGIN_LON = 22.6905, 114.2035
M_PER_DEG = 111320.0
KX = math.cos(math.radians(ORIGIN_LAT))
BOUNDARIES = {544063816: 'upper', 1551687669: 'middle', 533650675: 'lower'}
BOUNDARY_NAMES = {'upper': ('Upper Campus', '上园'), 'middle': ('Middle Campus', '中园'), 'lower': ('Lower Campus', '下园')}
CLIP_BUFFER_M = 12.0
# The corridor: University Drive ways between the campus areas. Off-campus spurs (to public
# roads south of the Lower Campus and west of the Upper Campus) are excluded by a bounding box.
CORRIDOR_NAME = '大学道'
CORRIDOR_BOX = (22.6866, 22.6930, 114.1960, 114.2048)  # min_lat, max_lat, min_lon, max_lon


def to_local(lat, lon):
    return (round((lon - ORIGIN_LON) * KX * M_PER_DEG, 2), round((ORIGIN_LAT - lat) * M_PER_DEG, 2))


def ring(geom):
    pts = [to_local(p['lat'], p['lon']) for p in geom if p]
    if len(pts) > 1 and pts[0] == pts[-1]:
        pts = pts[:-1]
    return pts


def signed_area(pts):
    return sum(pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1] for i in range(len(pts))) / 2


def point_in_poly(x, z, poly):
    inside = False
    j = len(poly) - 1
    for i in range(len(poly)):
        xi, zi = poly[i]; xj, zj = poly[j]
        if (zi > z) != (zj > z) and x < (xj - xi) * (z - zi) / (zj - zi + 1e-12) + xi:
            inside = not inside
        j = i
    return inside


def dist_to_poly_edge(x, z, poly):
    best = 1e18
    for i in range(len(poly)):
        x1, z1 = poly[i]; x2, z2 = poly[(i + 1) % len(poly)]
        dx, dz = x2 - x1, z2 - z1
        t = max(0.0, min(1.0, ((x - x1) * dx + (z - z1) * dz) / (dx * dx + dz * dz + 1e-12)))
        best = min(best, math.hypot(x - (x1 + t * dx), z - (z1 + t * dz)))
    return best


def unique(elements):
    seen = {}
    for e in elements:
        seen[(e['type'], e['id'])] = e
    return list(seen.values())


campus_els = unique(apply_corrections(CAMPUS['elements']))
road_els = unique(apply_corrections(ROADS['elements']))
check_all_applied()

# ---------- campus areas ----------
areas_campus = []
for e in campus_els:
    if e['type'] == 'way' and e['id'] in BOUNDARIES:
        key = BOUNDARIES[e['id']]
        areas_campus.append({'id': key, 'nameEn': BOUNDARY_NAMES[key][0], 'nameZh': BOUNDARY_NAMES[key][1],
                             'osmId': f"way/{e['id']}", 'polygon': ring(e['geometry'])})
polys = [a['polygon'] for a in areas_campus]


def inside_campus(x, z, buffer=CLIP_BUFFER_M):
    return any(point_in_poly(x, z, p) or dist_to_poly_edge(x, z, p) <= buffer for p in polys)


def clip_polyline(pts, buffer=CLIP_BUFFER_M):
    """Split a polyline into runs whose vertices are all inside the (buffered) campus."""
    runs, cur = [], []
    for p in pts:
        if inside_campus(*p, buffer):
            cur.append(p)
        else:
            if len(cur) > 1: runs.append(cur)
            cur = []
    if len(cur) > 1: runs.append(cur)
    return runs


# ---------- buildings ----------
buildings = []
for e in campus_els:
    t = e.get('tags', {})
    if 'building' not in t:
        continue
    if e['type'] == 'way':
        outer, holes = ring(e['geometry']), []
    else:
        outers = [ring(m['geometry']) for m in e.get('members', []) if m.get('role') == 'outer' and m.get('geometry')]
        holes = [ring(m['geometry']) for m in e.get('members', []) if m.get('role') == 'inner' and m.get('geometry')]
        if not outers:
            continue
        outer = max(outers, key=lambda r: abs(signed_area(r)))
    if len(outer) < 3:
        continue
    cx = sum(p[0] for p in outer) / len(outer); cz = sum(p[1] for p in outer) / len(outer)
    if not inside_campus(cx, cz, 0):
        continue
    buildings.append({
        'osmId': f"{e['type']}/{e['id']}", 'footprint': outer, 'holes': holes,
        'centroid': [round(cx, 1), round(cz, 1)], 'areaM2': round(abs(signed_area(outer))),
        'osmTags': {k: v for k, v in t.items() if k in ('building', 'name', 'name:en', 'name:zh', 'building:levels', 'height', 'amenity')},
    })

# ---------- roads ----------
ROAD_WIDTH = {'tertiary': 9.0, 'unclassified': 8.0, 'residential': 6.5, 'service': 6.0}
roads = []
for e in campus_els:
    t = e.get('tags', {})
    if e['type'] != 'way' or t.get('highway') not in ROAD_WIDTH:
        continue
    for run in clip_polyline([to_local(p['lat'], p['lon']) for p in e['geometry']]):
        roads.append({'osmId': f"way/{e['id']}", 'kind': 'campus', 'highway': t['highway'], 'name': t.get('name'),
                      'oneway': t.get('oneway') == 'yes', 'width': ROAD_WIDTH[t['highway']], 'points': run})
corridor_ids = []
for e in road_els:
    t = e.get('tags', {})
    if e['type'] != 'way' or t.get('name') != CORRIDOR_NAME or t.get('highway') not in ROAD_WIDTH:
        continue
    lats = [p['lat'] for p in e['geometry']]; lons = [p['lon'] for p in e['geometry']]
    b = CORRIDOR_BOX
    if min(lats) < b[0] or max(lats) > b[1] or min(lons) < b[2] or max(lons) > b[3]:
        continue
    corridor_ids.append(e['id'])
    roads.append({'osmId': f"way/{e['id']}", 'kind': 'corridor', 'highway': t['highway'], 'name': t.get('name'),
                  'nameEn': 'University Drive', 'oneway': t.get('oneway') == 'yes', 'width': ROAD_WIDTH[t['highway']],
                  'points': [to_local(p['lat'], p['lon']) for p in e['geometry']]})

# Junction connectors: unnamed one-way ways (roundabout halves, slip roads) inside the corridor box
# that join University Drive, directly or through another connector. The shuttles turn through them.
in_box = lambda e: all(CORRIDOR_BOX[0] <= p['lat'] <= CORRIDOR_BOX[1] and CORRIDOR_BOX[2] <= p['lon'] <= CORRIDOR_BOX[3] for p in e['geometry'])
emitted = {f"way/{i}" for i in corridor_ids}
joined = {n for e in road_els if e['type'] == 'way' and e['id'] in corridor_ids for n in e['nodes']}
connectors = {}
for e in campus_els + road_els:
    t = e.get('tags', {})
    if (e['type'] == 'way' and t.get('highway') == 'unclassified' and t.get('oneway') == 'yes' and not t.get('name')
            and f"way/{e['id']}" not in emitted and in_box(e)):
        connectors.setdefault(e['id'], e)
connector_ids = []
grew = True
while grew:
    grew = False
    for i, e in connectors.items():
        if i not in connector_ids and joined & set(e['nodes']):
            connector_ids.append(i); joined |= set(e['nodes']); grew = True
# a connector that also enters a campus outline was clipped there: keep it whole instead
roads = [r for r in roads if not (r['kind'] == 'campus' and int(r['osmId'][4:]) in connector_ids)]
for i in sorted(connector_ids):
    e = connectors[i]
    roads.append({'osmId': f"way/{i}", 'kind': 'corridor', 'highway': 'unclassified', 'name': None,
                  'nameEn': 'University Drive junction', 'oneway': True, 'width': ROAD_WIDTH['unclassified'] * 0.6,
                  'points': [to_local(p['lat'], p['lon']) for p in e['geometry']]})

# ---------- paths ----------
PATH_WIDTH = {'footway': 2.4, 'pedestrian': 4.0, 'steps': 2.0, 'path': 1.8, 'cycleway': 2.4}
paths = []
for e in campus_els:
    t = e.get('tags', {})
    if e['type'] != 'way' or t.get('highway') not in PATH_WIDTH or e['id'] in PAVED_WAYS:
        continue
    for run in clip_polyline([to_local(p['lat'], p['lon']) for p in e['geometry']]):
        paths.append({'osmId': f"way/{e['id']}", 'kind': t['highway'], 'width': PATH_WIDTH[t['highway']],
                      'covered': t.get('covered') == 'yes', 'points': run})

# ---------- land-use areas ----------
areas = []
for e in campus_els:
    t = e.get('tags', {})
    if e['type'] != 'way' or e['id'] in BOUNDARIES or 'building' in t:
        continue
    kind = None
    if t.get('natural') == 'water': kind = 'water'
    elif t.get('leisure') == 'pitch': kind = 'pitch:' + t.get('sport', 'generic')
    elif t.get('leisure') in ('park', 'garden'): kind = 'garden'
    elif t.get('landuse') == 'grass': kind = 'grass'
    elif t.get('amenity') == 'parking': kind = 'parking'
    elif t.get('leisure') == 'sports_centre': kind = 'sports_centre'
    if not kind or e['geometry'][0] != e['geometry'][-1]:
        continue
    poly = ring(e['geometry'])
    cx = sum(p[0] for p in poly) / len(poly); cz = sum(p[1] for p in poly) / len(poly)
    if len(poly) >= 3 and inside_campus(cx, cz, 0):
        areas.append({'osmId': f"way/{e['id']}", 'kind': kind, 'name': t.get('name'), 'polygon': poly})


def convex_hull(pts):
    pts = sorted(set(pts))
    cross = lambda o, a, b: (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lower, upper = [], []
    for p in pts:
        while len(lower) >= 2 and cross(lower[-2], lower[-1], p) <= 0: lower.pop()
        lower.append(p)
    for p in reversed(pts):
        while len(upper) >= 2 and cross(upper[-2], upper[-1], p) <= 0: upper.pop()
        upper.append(p)
    return lower[:-1] + upper[:-1]


# Owner-reported paved areas (owner_corrections.json, D47): the hull of the mapped ways' nodes,
# drawn instead of those ways. A carving sits at the middle of the hull, as large as fits with a
# margin, its top towards the top of the steps (incline=down runs from the top of a way).
for a, ways in paved_areas(campus_els):
    poly = convex_hull([to_local(p['lat'], p['lon']) for w in ways for p in w['geometry']])
    area = {'osmId': '+'.join(f"way/{w['id']}" for w in ways), 'kind': 'paved', 'name': None, 'polygon': poly,
            'source': a['source']}
    if a.get('carving'):
        n = len(poly)
        cx = sum(p[0] for p in poly) / n; cz = sum(p[1] for p in poly) / n
        inner = min(dist_to_poly_edge(cx, cz, poly), 99)
        steps = next((w for w in ways if w.get('tags', {}).get('highway') == 'steps'), ways[0])
        top, foot = to_local(steps['geometry'][0]['lat'], steps['geometry'][0]['lon']), to_local(steps['geometry'][-1]['lat'], steps['geometry'][-1]['lon'])
        if steps.get('tags', {}).get('incline') == 'up': top, foot = foot, top
        ux, uz = top[0] - foot[0], top[1] - foot[1]; ul = math.hypot(ux, uz)
        area['carving'] = {'kind': a['carving'], 'centre': [round(cx, 2), round(cz, 2)], 'diameterM': round(inner * 2 * 0.6, 1),
                           'up': [round(ux / ul, 3), round(uz / ul, 3)]}
    areas.append(area)

# ---------- gates & entrances ----------
gates = []
for e in campus_els:
    t = e.get('tags', {})
    if e['type'] == 'node' and (t.get('barrier') == 'gate' or 'entrance' in t):
        x, z = to_local(e['lat'], e['lon'])
        gates.append({'osmId': f"node/{e['id']}", 'kind': 'gate' if t.get('barrier') == 'gate' else 'entrance',
                      'name': t.get('name'), 'nameEn': t.get('name:en'), 'access': t.get('access'), 'position': [x, z]})

# ---------- terrain (smoothed DEM, resampled to local grid) ----------
rows, cols = DEM['rows'], DEM['cols']
H = [DEM['heights_m'][r * cols:(r + 1) * cols] for r in range(rows)]  # row 0 = south


def gaussian_blur(grid, sigma):
    rad = int(math.ceil(sigma * 2.5))
    k = [math.exp(-(i * i) / (2 * sigma * sigma)) for i in range(-rad, rad + 1)]
    def blur1d(line):
        n = len(line); out = []
        for i in range(n):
            s = w = 0.0
            for j, kv in enumerate(k):
                idx = min(n - 1, max(0, i + j - rad)); s += line[idx] * kv; w += kv
            out.append(s / w)
        return out
    tmp = [blur1d(r) for r in grid]
    cols_ = [blur1d([tmp[r][c] for r in range(len(tmp))]) for c in range(len(tmp[0]))]
    return [[cols_[c][r] for c in range(len(cols_))] for r in range(len(tmp))]


Hs = gaussian_blur(H, 1.2)  # removes tree/building spikes (SRTM is a surface model)
# local grid: same lat/lon lattice, converted to local x/z (row 0 = north so z increases)
lat_n = DEM['min_lat'] + (rows - 1) * DEM['dlat']
x0, z0 = to_local(lat_n, DEM['min_lon'])
step_x = DEM['dlon'] * KX * M_PER_DEG
step_z = DEM['dlat'] * M_PER_DEG
heights_north_first = [Hs[r] for r in range(rows - 1, -1, -1)]
campus_samples = [h for r, row in enumerate(heights_north_first) for c, h in enumerate(row)
                  if inside_campus(x0 + c * step_x, z0 + r * step_z, 0)]
BASE_ELEVATION = math.floor(min(campus_samples))
terrain = {
    'source': DEM['source'], 'note': 'Approximate: SRTM (2000) predates most campus construction; Gaussian-smoothed (sigma 1.2 cells).',
    'baseElevationM': BASE_ELEVATION, 'originX': round(x0, 2), 'originZ': round(z0, 2),
    'stepX': round(step_x, 4), 'stepZ': round(step_z, 4), 'cols': cols, 'rows': rows,
    'heights': [round(h - BASE_ELEVATION, 1) for row in heights_north_first for h in row],
}

xs = [p[0] for p in polys for p in p] + [p[0] for r in roads for p in r['points']]
zs = [p[1] for p in polys for p in p] + [p[1] for r in roads for p in r['points']]
data = {
    'meta': {
        'generatedBy': 'tools/build_geography.py', 'generatedAt': time.strftime('%Y-%m-%d'),
        'origin': {'lat': ORIGIN_LAT, 'lon': ORIGIN_LON}, 'metresPerDegree': M_PER_DEG,
        'axes': 'x = metres east, z = metres south, y = metres above baseElevationM',
        'osmTimestamp': CAMPUS.get('osm3s', {}).get('timestamp_osm_base'),
        'attribution': ['Map data © OpenStreetMap contributors (ODbL 1.0)', 'Elevation: SRTM (NASA/USGS, public domain) via OpenTopoData'],
        'scope': 'Campus outlines (Upper, Middle, Lower) plus the University Drive corridor (road geometry only).',
    },
    'bounds': {'minX': round(min(xs)), 'maxX': round(max(xs)), 'minZ': round(min(zs)), 'maxZ': round(max(zs))},
    'campusAreas': areas_campus, 'buildings': buildings, 'roads': roads, 'paths': paths,
    'areas': areas, 'gates': gates, 'terrain': terrain,
}
OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print(f"buildings {len(buildings)}, roads {len(roads)} (corridor ways {corridor_ids}, junction connectors {sorted(connector_ids)}), paths {len(paths)}, areas {len(areas)}, gates {len(gates)}")
print(f"terrain {rows}x{cols}, base elevation {BASE_ELEVATION} m, campus relief {round(max(campus_samples) - BASE_ELEVATION, 1)} m")
print('bounds', data['bounds'], 'size', OUT.stat().st_size // 1024, 'KiB')
