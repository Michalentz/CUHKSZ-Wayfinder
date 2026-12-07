"""Build the scenery round the campus: hills, roads, water and land cover, fading into cloud.

Usage: python tools/build_surroundings.py   (after tools/build_geography.py and tools/build_buildings.py)

The owner asked for the terrain nearby, "like the mountains and other roads", that need not lead
anywhere and may end in cloud "like in games where an area hasn't been unlocked" (Prompt 13,
decision D28). Everything here is scenery only: nothing is selectable, searchable or routable,
and nothing is invented:

- terrain: SRTM 30 m sampled every 75 m (data-raw/dem/srtm30m_surroundings.json), smoothed;
- roads, water and land cover: OpenStreetMap (data-raw/osm/osm_surroundings_wide_*.json);
- the "frontier": an ellipse round the campus beyond which everything fades into cloud.

Prompt 14 (D33) added: hills drawn taller away from the campus ("relief"), bridges kept over the
campus roads, tunnels kept for portals and cars, road ends carried onto the campus roads they meet,
named greenways and the hill trail, long routes for the passing cars ("traffic"), and a cloud mask
covering what is not road, campus or hill.

Prompt 17 (D40, D42) added the buildings round the campus (drawn from
src/data/geography/offCampusBuildings.generated.json, made by tools/build_buildings.py): the relief
grid now covers the whole scenery, the ground is true (not drawn taller) near those buildings as
near the campus, and the cloud is cleared round them.

Writes src/data/geography/surroundings.generated.json and src/data/geography/cloudMask.png.
"""
import json, math, pathlib, re, time

import numpy as np
from matplotlib.path import Path
from PIL import Image, ImageDraw
from scipy import ndimage, signal

ROOT = pathlib.Path(__file__).resolve().parent.parent
DEM = json.loads((ROOT / 'data-raw/dem/srtm30m_surroundings.json').read_text(encoding='utf-8'))
OSM_FILE = sorted((ROOT / 'data-raw/osm').glob('osm_surroundings_wide_*.json'))[-1]
OSM = json.loads(OSM_FILE.read_text(encoding='utf-8'))
GEO = json.loads((ROOT / 'src/data/geography/campus.generated.json').read_text(encoding='utf-8'))
OUT = ROOT / 'src/data/geography/surroundings.generated.json'

ORIGIN_LAT, ORIGIN_LON = GEO['meta']['origin']['lat'], GEO['meta']['origin']['lon']
M_PER_DEG = GEO['meta']['metresPerDegree']
KX = math.cos(math.radians(ORIGIN_LAT))
BASE = GEO['terrain']['baseElevationM']
CLIP_BUFFER_M = 12.0  # same as tools/build_geography.py: campus ways reach 12 m past the outlines
COVER_STEP_M = 40.0
B = GEO['bounds']
CENTRE = ((B['minX'] + B['maxX']) / 2, (B['minZ'] + B['maxZ']) / 2)
# The frontier: fully clear inside CLEAR, faded into cloud by FOGGED (fractions of the radii).
RADII = (2750.0, 2750.0)
CLEAR, FOGGED = 0.6, 0.97


def to_local(lat, lon):
    return ((lon - ORIGIN_LON) * KX * M_PER_DEG, (ORIGIN_LAT - lat) * M_PER_DEG)


def ellipse_r(x, z):
    return math.hypot((x - CENTRE[0]) / RADII[0], (z - CENTRE[1]) / RADII[1])


# ---------- terrain ----------
rows, cols = DEM['rows'], DEM['cols']
H = np.array(DEM['heights_m'], dtype=float).reshape(rows, cols)  # row 0 = south


def blur(a, sigma):
    rad = int(math.ceil(sigma * 2.5))
    k = np.exp(-np.arange(-rad, rad + 1) ** 2 / (2 * sigma * sigma)); k /= k.sum()
    p = np.pad(a, rad, mode='edge')
    p = np.apply_along_axis(lambda r: np.convolve(r, k, mode='valid'), 1, p)
    return np.apply_along_axis(lambda c: np.convolve(c, k, mode='valid'), 0, p)


Hs = blur(H, 0.8)[::-1]  # row 0 = north, as in the campus grid
lat_n = DEM['min_lat'] + (rows - 1) * DEM['dlat']
x0, z0 = to_local(lat_n, DEM['min_lon'])
step_x = DEM['dlon'] * KX * M_PER_DEG
step_z = DEM['dlat'] * M_PER_DEG
terrain = {
    'source': DEM['source'],
    'note': 'Approximate: SRTM (2000), sampled every 75 m and Gaussian-smoothed (sigma 0.8 cells). Heights above the campus base elevation.',
    'baseElevationM': BASE, 'originX': round(x0, 2), 'originZ': round(z0, 2),
    'stepX': round(step_x, 4), 'stepZ': round(step_z, 4), 'cols': cols, 'rows': rows,
    'heights': [round(float(h) - BASE, 1) for h in Hs.ravel()],
}
X1, Z1 = x0 + (cols - 1) * step_x, z0 + (rows - 1) * step_z

# ---------- campus outlines (for clipping) ----------
campus_polys = [np.array(a['polygon']) for a in GEO['campusAreas']]
campus_paths = [Path(p) for p in campus_polys]


def near_campus(pts, buffer):
    """True for points inside a campus outline or within `buffer` m of one."""
    pts = np.asarray(pts, dtype=float)
    out = np.zeros(len(pts), dtype=bool)
    for path, poly in zip(campus_paths, campus_polys):
        out |= path.contains_points(pts)
        out |= dist_to_polyline(pts, np.vstack([poly, poly[:1]])) <= buffer
    return out


def dist_to_polyline(pts, line):
    """Distance from each point to a polyline (vectorised)."""
    pts = np.asarray(pts, dtype=float)
    a, b = line[:-1], line[1:]
    ab = b - a
    L2 = np.maximum((ab ** 2).sum(1), 1e-9)
    ap = pts[:, None, :] - a[None, :, :]
    t = np.clip((ap * ab[None]).sum(2) / L2[None], 0, 1)
    d = ap - t[..., None] * ab[None]
    return np.sqrt((d ** 2).sum(2)).min(1)


# ---------- polygons from ways and multipolygon relations ----------
def ring_of(geom):
    return [to_local(p['lat'], p['lon']) for p in geom if p]


def assemble(members):
    """Join the outer member ways of a multipolygon into closed rings."""
    segs = [ring_of(m['geometry']) for m in members if m.get('role') in ('outer', '') and m.get('geometry')]
    rings = []
    while segs:
        cur = segs.pop(0)
        changed = True
        while changed and math.dist(cur[0], cur[-1]) > 0.5:
            changed = False
            for i, s in enumerate(segs):
                if math.dist(cur[-1], s[0]) < 0.5: cur += s[1:]
                elif math.dist(cur[-1], s[-1]) < 0.5: cur += s[::-1][1:]
                elif math.dist(cur[0], s[-1]) < 0.5: cur = s[:-1] + cur
                elif math.dist(cur[0], s[0]) < 0.5: cur = s[::-1][:-1] + cur
                else: continue
                segs.pop(i); changed = True; break
        if len(cur) >= 4 and math.dist(cur[0], cur[-1]) <= 0.5: rings.append(cur)
    return rings


def polygons(e):
    if e['type'] == 'way':
        g = ring_of(e.get('geometry', []))
        return [g] if len(g) >= 4 and math.dist(g[0], g[-1]) < 0.5 else []
    return assemble(e.get('members', []))


def area(poly):
    return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(poly, poly[1:] + poly[:1]))) / 2


# ---------- land cover ----------
URBAN = {'residential', 'commercial', 'industrial', 'retail', 'construction', 'brownfield', 'railway', 'education', 'institutional'}
GREEN = {'grass', 'recreation_ground', 'greenfield', 'farmland', 'meadow', 'village_green', 'cemetery', 'allotments', 'orchard'}
WOOD = {'forest'}


def cover_class(t):
    if t.get('natural') == 'water' or t.get('waterway') == 'riverbank' or t.get('landuse') in ('reservoir', 'basin'): return 'w'
    if t.get('natural') in ('wood', 'scrub') or t.get('landuse') in WOOD: return 'f'
    if t.get('natural') == 'grassland' or t.get('landuse') in GREEN or t.get('leisure') in ('park', 'golf_course'): return 'g'
    if t.get('landuse') in URBAN: return 'u'
    return None


cover_polys = []  # (area, class, polygon)
for e in OSM['elements']:
    c = cover_class(e.get('tags', {}))
    if c:
        for poly in polygons(e):
            cover_polys.append((area(poly), c, poly))
ccols = int(math.ceil((X1 - x0) / COVER_STEP_M)) + 1
crows = int(math.ceil((Z1 - z0) / COVER_STEP_M)) + 1
gx, gz = np.meshgrid(x0 + np.arange(ccols) * COVER_STEP_M, z0 + np.arange(crows) * COVER_STEP_M)
cells = np.column_stack([gx.ravel(), gz.ravel()])
cover = np.full(len(cells), '.', dtype='<U1')
for _, c, poly in sorted(cover_polys, key=lambda p: -p[0]):  # big areas first, smaller ones on top
    cover[Path(poly).contains_points(cells)] = c
cover[near_campus(cells, 0)] = 'c'
cover_grid = {
    'note': "Land cover from OSM: '.' unmapped (mostly wooded hills), 'u' built-up land use, 'g' parks and grass, 'f' woods, 'w' water, 'c' campus.",
    'originX': round(x0, 2), 'originZ': round(z0, 2), 'step': COVER_STEP_M, 'cols': ccols, 'rows': crows,
    'rows_': [''.join(cover[r * ccols:(r + 1) * ccols]) for r in range(crows)],
}

# ---------- roads ----------
LANE_M = 3.5
DEFAULT_W = {'motorway': 22, 'trunk': 18, 'primary': 15, 'secondary': 12, 'tertiary': 9, 'unclassified': 7,
             'residential': 6, 'living_street': 5}
DENSE_M = 3.0  # roads are clipped against the campus every 3 m
JOIN_M = 45.0  # a road cut short beside a campus road is carried on onto it, if that is this close
campus_roads = [(np.array(r['points'], dtype=float), r['width']) for r in GEO['roads']]


def width_of(t):
    hw = t['highway']
    base = hw.replace('_link', '')
    try:
        lanes = float(t.get('lanes', '').split(';')[0])
    except ValueError:
        lanes = 0
    if lanes: return round(min(30.0, lanes * LANE_M), 1)
    w = DEFAULT_W.get(base, 6)
    if hw.endswith('_link'): w = min(w, 7)
    elif t.get('oneway') == 'yes' and base in ('motorway', 'trunk', 'primary'): w = w * 0.55
    return round(w, 1)


def densify(pts, step):
    out = [pts[0]]
    for a, b in zip(pts, pts[1:]):
        n = max(1, int(math.ceil(math.dist(a, b) / step)))
        out += [(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) for k in range(1, n + 1)]
    return out


def simplify(pts, tol):
    """Douglas-Peucker."""
    if len(pts) < 3: return pts
    a, b = np.array(pts[0]), np.array(pts[-1])
    ab = b - a; L = np.hypot(*ab)
    P = np.array(pts[1:-1])
    Q = P - a
    d = np.abs(ab[0] * Q[:, 1] - ab[1] * Q[:, 0]) / L if L > 1e-9 else np.hypot(Q[:, 0], Q[:, 1])
    i = int(np.argmax(d))
    if d[i] <= tol: return [pts[0], pts[-1]]
    return simplify(pts[:i + 2], tol)[:-1] + simplify(pts[i + 1:], tol)


def ranges(keep):
    """Index ranges [i0, i1] of consecutive kept points."""
    out, i0 = [], None
    for i, k in enumerate(keep):
        if k and i0 is None: i0 = i
        if not k and i0 is not None: out.append((i0, i - 1)); i0 = None
    if i0 is not None: out.append((i0, len(keep) - 1))
    return out


def runs(pts, keep):
    return [pts[a:b + 1] for a, b in ranges(keep) if b > a]


def campus_road_dist(P):
    """Distance from each point to the nearest campus road centreline, and that road's half width."""
    best = np.full(len(P), np.inf); half = np.zeros(len(P))
    for line, w in campus_roads:
        d = dist_to_polyline(P, line)
        m = d < best; best[m] = d[m]; half[m] = w / 2
    return best, half


def length(pts):
    return sum(math.dist(a, b) for a, b in zip(pts, pts[1:]))


def oneway_of(t):
    v = t.get('oneway')
    if v == '-1': return -1
    if v in ('yes', 'true', '1') or t.get('junction') in ('roundabout', 'circular') or t['highway'] in ('motorway', 'motorway_link'): return 1
    return 0


def clip_line(pts, w, bridge, clearance):
    """Pieces of a line to draw outside the campus: cut where it enters a campus outline or runs
    beside a campus road (the campus map draws those, up to 12 m past the outlines), then carried
    on onto a campus road it meets, so the two join (the campus road is drawn over the end). A bridge is not cut where it passes over a
    campus road. Returns (points, joined) pairs."""
    P = np.array(pts)
    inside_frontier = np.array([ellipse_r(x, z) <= 1.02 for x, z in pts])
    dc, half = campus_road_dist(P)
    inside = near_campus(P, 0)
    keep = ~inside & inside_frontier
    if not bridge: keep &= dc > half + w / 2 + clearance
    out = []
    for i0, i1 in ranges(keep):
        joined = False

        def carry(i, step):
            nonlocal joined
            j, walked = i + step, 0.0
            while 0 <= j < len(pts) and inside_frontier[j] and not inside[j] and walked <= JOIN_M:
                walked += DENSE_M
                # onto the campus road, or on to the junction where this way ends (the campus copy
                # of a road may stop a few metres short of it)
                if dc[j] <= half[j] - 0.5 or j in (0, len(pts) - 1):
                    joined = True
                    return j
                j += step
            return i
        if i0 > 0: i0 = carry(i0, -1)
        if i1 < len(pts) - 1: i1 = carry(i1, 1)
        run = pts[i0:i1 + 1]
        if len(run) >= 2 and (joined or length(run) >= 20):
            out.append((simplify(run, 1.0), joined))
    return out


def rounded(pts):
    return [[round(x, 1), round(z, 1)] for x, z in pts]


roads, tunnels, joined_ends = [], [], 0
for e in OSM['elements']:
    t = e.get('tags', {})
    if e['type'] != 'way' or 'highway' not in t: continue
    w = width_of(t)
    pts = densify(ring_of(e['geometry']), DENSE_M)
    ow = oneway_of(t)
    if ow == -1: pts, ow = pts[::-1], 1
    layer = t.get('layer', '0')
    if t.get('tunnel') == 'building_passage': continue
    if t.get('tunnel') == 'yes' or layer.startswith('-'):
        # not drawn: the road goes under the hill. Kept for the portals and the passing cars.
        keep = np.array([ellipse_r(x, z) <= 1.02 for x, z in pts]) & ~near_campus(np.array(pts), 0)
        for run in runs(pts, keep):
            tunnels.append({'osmId': f"way/{e['id']}", 'highway': t['highway'], 'name': t.get('name'), 'width': w,
                            'oneway': bool(ow), 'points': rounded(simplify(run, 1.0))})
        continue
    bridge = t.get('bridge') not in (None, 'no') or (layer.lstrip('+').isdigit() and int(layer.lstrip('+')) >= 1)
    for run, joined in clip_line(pts, w, bridge, 2.0):
        joined_ends += joined
        roads.append({'osmId': f"way/{e['id']}", 'highway': t['highway'], 'name': t.get('name'), 'nameEn': t.get('name:en'),
                      'width': w, 'bridge': bridge, 'oneway': bool(ow), 'points': rounded(run)})

# ---------- greenways and trails (from the campus-area road extract; outside the campus only) ----------
TRAIL_NAMES = {'大运绿道': 'greenway', '广东绿道2号线－大运支线': 'greenway', '保安绿道': 'greenway', '深圳神仙岭郊野径': 'trail'}
ROADS_NEAR = json.loads(sorted((ROOT / 'data-raw/osm').glob('osm_roads_surroundings_*.json'))[-1].read_text(encoding='utf-8'))
trails = []
for e in ROADS_NEAR['elements']:
    t = e.get('tags', {})
    kind = TRAIL_NAMES.get(t.get('name'))
    if e['type'] != 'way' or not kind or not e.get('geometry'): continue
    w = 3.0 if kind == 'greenway' else 1.6
    for run, _ in clip_line(densify(ring_of(e['geometry']), DENSE_M), w, False, 1.0):
        trails.append({'osmId': f"way/{e['id']}", 'kind': kind, 'name': t.get('name'), 'width': w, 'points': rounded(run)})


# ---------- traffic: roads joined into long routes for the passing cars ----------
def build_traffic():
    """Join road pieces (and the tunnels between them) end to end where they carry straight on,
    so a car can drive a long way. Per vertex: r road, b bridge, t tunnel."""
    pieces = [(r['points'], 'b' if r['bridge'] else 'r', r['oneway'], r['width'], r['highway'], r['name']) for r in roads]
    pieces += [(t['points'], 't', t['oneway'], t['width'], t['highway'], t['name']) for t in tunnels]
    key = lambda p: (round(p[0]), round(p[1]))
    ends = {}  # node -> [(piece, at_start)]
    for i, p in enumerate(pieces):
        ends.setdefault(key(p[0][0]), []).append((i, True))
        ends.setdefault(key(p[0][-1]), []).append((i, False))

    def heading(i, at_start, outward):
        pts = pieces[i][0]
        a, b = (pts[0], pts[1]) if at_start else (pts[-1], pts[-2])
        v = (b[0] - a[0], b[1] - a[1])  # pointing into the piece
        L = math.hypot(*v) or 1
        return (v[0] / L, v[1] / L) if outward else (-v[0] / L, -v[1] / L)

    link = {}  # (piece, at_start) -> (piece, at_start) carried on to
    for node, inc in ends.items():
        cands = []
        for ai in range(len(inc)):
            for bi in range(ai + 1, len(inc)):
                (a, sa), (b, sb) = inc[ai], inc[bi]
                if a == b: continue
                # arriving along a, leaving along b
                din = heading(a, sa, False); dout = heading(b, sb, True)
                turn = math.degrees(math.acos(max(-1, min(1, din[0] * dout[0] + din[1] * dout[1]))))
                if turn > 50: continue
                # one-way pieces: a must be driven towards this node and b away from it (or the reverse)
                ok_fwd = (not pieces[a][2] or not sa) and (not pieces[b][2] or sb)
                ok_back = (not pieces[a][2] or sa) and (not pieces[b][2] or not sb)
                if not (ok_fwd or ok_back): continue
                same = (pieces[a][5] or pieces[a][4]) == (pieces[b][5] or pieces[b][4])
                cands.append((turn - (20 if same else 0), inc[ai], inc[bi]))
        for _, x, y in sorted(cands):
            if x in link or y in link: continue
            link[x] = y; link[y] = x

    used, routes = set(), []
    for i in range(len(pieces)):
        if i in used: continue
        # walk back to the start of the chain
        cur, at_start = i, True
        seen = {i}
        while (cur, at_start) in link:
            nxt, nstart = link[(cur, at_start)]
            if nxt in seen: break
            seen.add(nxt); cur, at_start = nxt, not nstart
        # cur's free end is at_start; walk forward from it
        chain, c, entered_at_start = [], cur, at_start
        while c not in used:
            used.add(c)
            chain.append((c, entered_at_start))
            exit_end = (c, not entered_at_start)
            if exit_end not in link: break
            c, s2 = link[exit_end]
            entered_at_start = s2
        fwd, back, width, cls, L, drawn = True, True, 0.0, 'minor', 0.0, False
        for c, s0 in chain:
            pp, kind, ow, w, hw, _ = pieces[c]
            if ow:
                fwd &= s0; back &= not s0
            width = max(width, w); L += length(pp); drawn |= kind != 't'
            if re.match(r'(motorway|trunk|primary|secondary)', hw): cls = 'major'
        if (fwd or back) and L >= 150 and drawn:
            # parts: index into roads (>= 0) or tunnels (-1 - index), and whether it is driven along its points
            parts = [[c if c < len(roads) else -1 - (c - len(roads)), int(s0)] for c, s0 in chain]
            routes.append({'parts': parts, 'width': width, 'twoWay': fwd and back, 'class': cls})
            if not fwd: routes[-1]['parts'] = [[i, 1 - f] for i, f in parts[::-1]]
    return routes


traffic = build_traffic()


# ---------- relief: hills away from the campus drawn taller (owner, Prompt 14, D33) ----------
RELIEF = {'factor': 2.4, 'nearM': 25.0, 'farM': 250.0, 'lowM': 10.0, 'highM': 60.0, 'step': 20.0}
SMOOTH = lambda a, b, v: np.clip((v - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((v - a) / (b - a), 0, 1))
LEVELS = '0123456789abcdefghijklmnopqrstuvwxyz'


def feature_distance(x0, z0, step, cols, rows, lines, polys):
    """Distance (m) from each cell centre to the nearest line edge (centreline less half width) or
    polygon (0 inside), on a regular grid; rows run north to south."""
    seed = np.zeros((rows, cols), bool); half = np.zeros((rows, cols))
    for pts, w in lines:
        for x, z in densify([tuple(p) for p in pts], step / 2):
            c, r = int(round((x - x0) / step)), int(round((z - z0) / step))
            if 0 <= c < cols and 0 <= r < rows:
                seed[r, c] = True; half[r, c] = max(half[r, c], w / 2)
    gx, gz = np.meshgrid(x0 + np.arange(cols) * step, z0 + np.arange(rows) * step)
    cells = np.column_stack([gx.ravel(), gz.ravel()])
    inside = np.zeros(len(cells), bool)
    for poly in polys: inside |= Path(poly).contains_points(cells)
    inside = inside.reshape(rows, cols)
    d_poly = ndimage.distance_transform_edt(~inside) * step if inside.any() else np.full((rows, cols), np.inf)
    if seed.any():
        d, (ri, ci) = ndimage.distance_transform_edt(~seed, return_indices=True)
        d_line = np.maximum(0, d * step - half[ri, ci])
    else:
        d_line = np.full((rows, cols), np.inf)
    return np.minimum(d_line, d_poly)


# the buildings round the campus (owner, Prompt 17, D40): the ground stays true near them (D42)
OFF_BUILDINGS = json.loads((ROOT / 'src/data/geography/offCampusBuildings.generated.json').read_text(encoding='utf-8'))
off_polys = [[(r['p'][i], r['p'][i + 1]) for i in range(0, len(r['p']) - 1, 2)] for r in OFF_BUILDINGS['buildings']]


def raster_polys(x0, z0, step, cols, rows, polys):
    """True in the cells the polygons cover (each at least the cells its outline crosses); rows run north to south."""
    img = Image.new('1', (cols, rows), 0)
    draw = ImageDraw.Draw(img)
    for poly in polys:
        draw.polygon([((x - x0) / step, (z - z0) / step) for x, z in poly], fill=1, outline=1)
    return np.array(img, dtype=bool)


def distance_to(cells, step):
    return ndimage.distance_transform_edt(~cells) * step if cells.any() else np.full(cells.shape, np.inf)


# the relief grid covers the whole scenery, on the same 20 m lattice as when it covered only the campus
st = RELIEF['step']
near_x0, near_z0 = B['minX'] - RELIEF['farM'] - 100, B['minZ'] - RELIEF['farM'] - 100
rb_x0 = near_x0 - math.floor((near_x0 - x0) / st) * st
rb_z0 = near_z0 - math.floor((near_z0 - z0) / st) * st
rb_cols, rb_rows = int((X1 - rb_x0) / st) + 1, int((Z1 - rb_z0) / st) + 1
fine = 5.0
k = int(st / fine)
f_cols, f_rows = (rb_cols - 1) * k + 1, (rb_rows - 1) * k + 1
d_campus = feature_distance(rb_x0, rb_z0, fine, f_cols, f_rows, [(r['points'], r['width']) for r in GEO['roads']], campus_polys)
# A lone building (less than LONE_M2 of building within 100 m, such as a hut on a hill) stands on the
# drawn ground and leaves the hill its relief; where buildings stand together the ground is true
# (AI choice, SOURCE_AUDIT P17-4: one small, possibly mistaken footprint should not flatten a hill).
LONE_M2, LONE_R = 500.0, 100.0
bld = raster_polys(rb_x0, rb_z0, fine, f_cols, f_rows, off_polys)
rr = int(LONE_R / fine)
yy, xx = np.mgrid[-rr:rr + 1, -rr:rr + 1]
built_near = signal.fftconvolve(bld.astype(float), (xx * xx + yy * yy <= rr * rr).astype(float), mode='same') * fine * fine
d_buildings = distance_to(bld & (built_near >= LONE_M2), fine)
lone = sum(1 for poly in off_polys
           if (lambda c, r: 0 <= r < f_rows and 0 <= c < f_cols and built_near[r, c] < LONE_M2)(
               int(round((sum(x for x, _ in poly) / len(poly) - rb_x0) / fine)), int(round((sum(z for _, z in poly) / len(poly) - rb_z0) / fine))))
mask = SMOOTH(RELIEF['nearM'], RELIEF['farM'], np.minimum(d_campus, d_buildings)[::k, ::k][:rb_rows, :rb_cols])
relief = {
    'note': ('Hills are drawn taller than measured away from the campus (owner, Prompt 14, D33): above the campus '
             f"base, height h becomes h * (1 + (factor - 1) * mask * smoothstep(lowM, highM, h)). mask is 0 within nearM of "
             f"the campus outlines, the campus roads and the buildings round the campus that stand with others (Prompt 17, D42), and 1 beyond farM; "
             f"letters 0-9a-z are 0..1 in 35 steps; 1 outside the grid."),
    **RELIEF, 'originX': round(rb_x0, 1), 'originZ': round(rb_z0, 1), 'cols': rb_cols, 'rows': rb_rows,
    'mask': [''.join(LEVELS[int(round(v * 35))] for v in row) for row in mask],
}

# ---------- clouds: everything outside the campus that is not road (or hill, decided by height in the app) ----------
CLOUD_PX = 768
cw, cd = X1 - x0, Z1 - z0
cstep = max(cw, cd) / (CLOUD_PX - 1)
ccols_, crows_ = int(cw / cstep) + 1, int(cd / cstep) + 1
clear_lines = [(r['points'], r['width']) for r in roads] + [(r['points'], r['width']) for r in GEO['roads']] + \
              [(r['points'], r['width']) for r in trails if r['kind'] == 'greenway']
d_road = feature_distance(x0, z0, cstep, ccols_, crows_, clear_lines, [])
d_camp = feature_distance(x0, z0, cstep, ccols_, crows_, [], campus_polys)
d_bld = distance_to(raster_polys(x0, z0, cstep, ccols_, crows_, off_polys), cstep)
cloud = np.minimum(np.minimum(SMOOTH(6, 40, d_road), SMOOTH(30, 150, d_camp)), SMOOTH(10, 60, d_bld))
cloud = ndimage.gaussian_filter(cloud, 0.8)
CLOUD_PNG = ROOT / 'src/data/geography/cloudMask.png'
Image.fromarray(np.round(cloud * 255).astype(np.uint8), 'L').save(CLOUD_PNG, optimize=True)
clouds = {
    'note': 'cloudMask.png: 0 clear (roads, a margin round the campus and round the buildings) to 255 full cloud; row 0 is the north edge. The app also clears the hills by height.',
    'originX': round(x0, 2), 'originZ': round(z0, 2), 'width': round((ccols_ - 1) * cstep, 2), 'depth': round((crows_ - 1) * cstep, 2),
    'cols': ccols_, 'rows': crows_,
}

# ---------- water ----------
campus_area_ids = {a['osmId'] for a in GEO['areas']}
water, rivers = [], []
for e in OSM['elements']:
    t = e.get('tags', {})
    oid = f"{e['type']}/{e['id']}"
    if oid in campus_area_ids: continue
    if t.get('natural') == 'water' or t.get('waterway') == 'riverbank':
        for poly in polygons(e):
            P = np.array(poly)
            if near_campus(P, 0).all(): continue  # a campus pond, already drawn
            if min(ellipse_r(x, z) for x, z in poly) > 1.02: continue
            s = simplify(poly, 2.0)
            if len(s) >= 4 and area(s) > 200:
                water.append({'osmId': oid, 'name': t.get('name'), 'polygon': [[round(x, 1), round(z, 1)] for x, z in s[:-1]]})
    elif e['type'] == 'way' and t.get('waterway') in ('river', 'canal', 'stream') and t.get('tunnel') not in ('yes', 'culvert'):
        w = {'river': 12, 'canal': 8, 'stream': 3}[t['waterway']]
        pts = densify(ring_of(e['geometry']), 12)
        keep = ~near_campus(np.array(pts), 0) & np.array([ellipse_r(x, z) <= 1.02 for x, z in pts])
        for run in runs(pts, keep):
            s = simplify(run, 2.0)
            rivers.append({'osmId': oid, 'waterway': t['waterway'], 'name': t.get('name'), 'width': w,
                           'points': [[round(x, 1), round(z, 1)] for x, z in s]})

data = {
    'meta': {
        'generatedBy': 'tools/build_surroundings.py', 'generatedAt': time.strftime('%Y-%m-%d'),
        'scope': 'Scenery round the campus (owner, Prompt 13, D28): terrain, roads, water and land cover; the buildings round the campus are in offCampusBuildings.generated.json (Prompt 17, D40). Not selectable, searchable or routable.',
        'osmFile': OSM_FILE.name, 'osmTimestamp': OSM.get('osm3s', {}).get('timestamp_osm_base'),
        'attribution': ['Map data © OpenStreetMap contributors (ODbL 1.0)', 'Elevation: SRTM (NASA/USGS, public domain) via OpenTopoData'],
    },
    'frontier': {'centre': [round(CENTRE[0], 1), round(CENTRE[1], 1)], 'radii': list(RADII), 'clear': CLEAR, 'fogged': FOGGED},
    'terrain': terrain, 'relief': relief, 'cover': cover_grid, 'roads': roads, 'tunnels': tunnels, 'trails': trails,
    'traffic': traffic, 'clouds': clouds, 'water': water, 'rivers': rivers,
}
OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
by = {}
for r in roads: by[r['highway']] = by.get(r['highway'], 0) + 1
print(f"terrain {rows}x{cols} ({round(float(Hs.min()))}-{round(float(Hs.max()))} m), cover {crows}x{ccols}, "
      f"roads {len(roads)} pieces ({joined_ends} joined to campus roads, {sum(r['bridge'] for r in roads)} bridges), tunnels {len(tunnels)}, "
      f"trails {len(trails)}, traffic routes {len(traffic)}, water {len(water)}, rivers {len(rivers)}")
print('cloud mask', CLOUD_PNG.stat().st_size // 1024, 'KiB', ccols_, 'x', crows_, 'relief', rb_cols, 'x', rb_rows)
print('lone buildings (standing on the drawn hill):', lone, 'of', len(off_polys))
print('size', OUT.stat().st_size // 1024, 'KiB')
