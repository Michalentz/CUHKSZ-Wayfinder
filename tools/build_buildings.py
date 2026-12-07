"""Build the buildings that fill the empty spaces (owner, Prompt 17, decisions D40-D42).

Usage: python tools/build_buildings.py   (after tools/build_geography.py; before tools/build_surroundings.py)
Needs numpy, Pillow and shapely.

The owner asked for "the buildings in the empty spaces based of the information from the internet"
with the terrain, heights and details "throughly accurate", and chose (Prompt 17): buildings both
on the campus and round it; open data only, with estimated heights recorded as estimates; simple
muted blocks round the campus and the full campus style on it; and the true ground wherever
buildings stand. Nothing here is invented: every footprint is mapped, and every height says where
it came from.

Footprints, best first:
  - OpenStreetMap buildings and building parts (data-raw/osm/osm_buildings_surroundings_*.json, ODbL);
    underground ones (the metro stations) are left out, and 3D-building relations are read through
    their member ways;
  - the East Asian building dataset, EABD (Shi et al., 2023, CC BY 4.0), as published in Overture
    Maps, where OSM has none (data-raw/buildings/eabd_footprints_overture_*.csv). One that lies
    mostly on a mapped road, path, pitch, car park or water (src/data/geography/*.generated.json)
    is dropped: there it is a vehicle, a canopy or a mistake.
Heights, best first (each building records which):
  - H: OSM `height` (and `min_height`);
  - L: OSM `building:levels` (and `building:min_level`) x 3.2 m round the campus; x 3.8 m + 1.5 m
       on the campus, as for the campus buildings (src/services/campusBuildings.ts);
  - C: CNBH-10m (Wu et al., 2023, CC BY 4.0), the median of its 10 m cells inside the footprint
       (data-raw/buildings/cnbh10m_local.png, cut by tools/fetch_building_heights.py); a footprint
       smaller than a cell takes the cell under its middle, unless that cell is another building's;
       not used on the campus for a structure under 400 m2, whose cells mostly measure its neighbours;
  - N: an untagged, tower-sized footprint (250-1500 m2, of no type or a type that can be a tower)
       whose CNBH height is 25 m or more, with at least 2 OSM-tagged towers (30 m or more, the same
       size) within 150 m: their median height. CNBH rarely goes above about 35 m here, so it cannot
       tell a 10-storey block from a 35-storey tower; towers in an estate are usually built alike;
  - T: by type: the median height of the OSM buildings of the same `building` type here that
       have H or L, or 2 storeys (6.4 m) if there are fewer than 5 of them, or no type.

A covered way between buildings (building:part=corridor) or a roof with no walls (building=roof)
with neither a base nor a floor count is drawn open beneath: a 3 m storey under its top, or a 1 m
slab (AI choice, SOURCE_AUDIT P17-2).

On the campus, OSM building parts (sections of different heights, covered corridors) replace the
single block of the building they belong to; any of its footprint they do not cover keeps the
building's own height. Off the campus, a building with parts is drawn as its parts.

Writes src/data/geography/campusBuildingParts.generated.json (parts and unmapped structures on the
campus, small) and src/data/geography/offCampusBuildings.generated.json (round the campus).
"""
import csv, json, math, pathlib, re, statistics, time

import numpy as np
from PIL import Image
from shapely import STRtree, wkt
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

ROOT = pathlib.Path(__file__).resolve().parent.parent
GEO = json.loads((ROOT / 'src/data/geography/campus.generated.json').read_text(encoding='utf-8'))
OSM_FILE = sorted((ROOT / 'data-raw/osm').glob('osm_buildings_surroundings_*.json'))[-1]
OSM = json.loads(OSM_FILE.read_text(encoding='utf-8'))
EABD_FILE = sorted((ROOT / 'data-raw/buildings').glob('eabd_footprints_overture_*.csv'))[-1]
CNBH_META = json.loads((ROOT / 'data-raw/buildings/cnbh10m_local.json').read_text(encoding='utf-8'))
CNBH = np.asarray(Image.open(ROOT / 'data-raw/buildings/cnbh10m_local.png'), dtype=float) / 10.0
# the scenery's roads and water (they do not depend on the buildings), to keep machine-mapped footprints off them
SURR = json.loads((ROOT / 'src/data/geography/surroundings.generated.json').read_text(encoding='utf-8'))
OUT_CAMPUS = ROOT / 'src/data/geography/campusBuildingParts.generated.json'
OUT_OFF = ROOT / 'src/data/geography/offCampusBuildings.generated.json'

ORIGIN_LAT, ORIGIN_LON = GEO['meta']['origin']['lat'], GEO['meta']['origin']['lon']
M_PER_DEG = GEO['meta']['metresPerDegree']
KX = math.cos(math.radians(ORIGIN_LAT))
B = GEO['bounds']
# the frontier, as in tools/build_surroundings.py: beyond FOGGED everything is cloud
CENTRE = ((B['minX'] + B['maxX']) / 2, (B['minZ'] + B['maxZ']) / 2)
RADII, FOGGED = (2750.0, 2750.0), 0.97

OFF_STOREY_M = 3.2           # round the campus (mostly flats and offices)
CAMPUS_STOREY_M, CAMPUS_PARAPET_M = 3.8, 1.5  # as src/services/campusBuildings.ts
DEFAULT_STOREYS = 2
MIN_AREA_M2 = 20.0           # smaller footprints are dropped (sheds, noise in the machine mapping)
PART_OF_HOST = 0.5           # a part belongs to the building it overlaps by this share of its area
EABD_OVERLAP = 0.3           # an EABD footprint overlapping OSM by this share of its area is a duplicate
SIMPLIFY_OFF_M, SIMPLIFY_CAMPUS_M = 0.5, 0.2
MIN_HEIGHT_M = 2.5
CORRIDOR_STOREY_M = 3.0      # a corridor with no base: one storey under its tagged top, as the one tagged 6-9 m
ROOF_SLAB_M = 1.0            # a roof with no walls (building=roof) and no base: a slab under its top
# CNBH-10m cannot see above about 35 m here (see the check below): an untagged, tower-sized footprint
# that CNBH shows as tall, among tagged towers, takes their median height (AI choice, SOURCE_AUDIT P17-3)
TOWER_AREA_M2 = (250.0, 1500.0)
TOWER_CNBH_M = 25.0          # CNBH at least this: tall, as far as CNBH can tell
TOWER_TAGGED_M = 30.0        # a tagged neighbour at least this tall counts as a tower
TOWER_NEAR_M = 150.0
TOWER_MIN_NEIGHBOURS = 2
TOWER_TYPES = {None, 'yes', 'apartments', 'residential', 'commercial', 'office', 'dormitory', 'hotel'}
# on the campus a structure smaller than this spans a few CNBH cells, which mostly measure the campus
# buildings beside it (20-47 m), so it is not given a CNBH height (AI choice, SOURCE_AUDIT P17-1)
CAMPUS_CNBH_MIN_M2 = 400.0
OPEN_GROUND = 0.3            # a machine-mapped footprint this much on a mapped road, path, pitch, car park or water is dropped


def to_local(lat, lon):
    return ((lon - ORIGIN_LON) * KX * M_PER_DEG, (ORIGIN_LAT - lat) * M_PER_DEG)


def ellipse_r(x, z):
    return math.hypot((x - CENTRE[0]) / RADII[0], (z - CENTRE[1]) / RADII[1])


def number(v):
    m = re.match(r'^\s*(-?\d+(?:\.\d+)?)\s*(m|metres|meters)?\s*$', v or '')
    return float(m.group(1)) if m else None


def polygons_of(e):
    """Shapely polygons (local metres) of an OSM way or multipolygon relation."""
    if e['type'] == 'way':
        pts = [to_local(p['lat'], p['lon']) for p in e.get('geometry', [])]
        return [Polygon(pts)] if len(pts) >= 4 else []
    outers, inners = [], []
    for m in e.get('members', []):
        if m.get('type') != 'way' or not m.get('geometry'):
            continue
        pts = [to_local(p['lat'], p['lon']) for p in m['geometry']]
        (outers if m.get('role') != 'inner' else inners).append(pts)
    # join outer member ways that are pieces of one ring
    rings = []
    for pts in outers:
        if len(pts) >= 4 and math.dist(pts[0], pts[-1]) < 0.01:
            rings.append(pts)
    if not rings:
        merged = unary_union([Polygon(p).buffer(0) for p in outers if len(p) >= 4])
        return [g for g in getattr(merged, 'geoms', [merged]) if not g.is_empty]
    holes = [h for h in inners if len(h) >= 4]
    out = []
    for r in rings:
        P = Polygon(r)
        out.append(Polygon(r, [h for h in holes if P.contains(Point(h[0]))]))
    return out


def clean(geom):
    g = geom.buffer(0)
    parts = list(getattr(g, 'geoms', [g]))
    return [p for p in parts if isinstance(p, Polygon) and p.area >= MIN_AREA_M2]


def ring_out(poly, tol):
    """Simplified outer ring and holes as flat [x, z, x, z, ...] lists, 0.1 m."""
    s = poly.simplify(tol, preserve_topology=True)
    if s.is_empty or s.area < MIN_AREA_M2 * 0.8:
        s = poly
    flat = lambda coords: [round(v, 1) for xy in list(coords)[:-1] for v in xy]
    outer = flat(s.exterior.coords)
    holes = [flat(h.coords) for h in s.interiors if Polygon(h).area >= MIN_AREA_M2]
    return outer, holes


def cnbh_height(poly):
    """Median CNBH-10m height (m) of the cells inside the footprint, or None."""
    m = CNBH_META
    x0, z0, step = m['originX'], m['originZ'], m['step']
    minx, minz, maxx, maxz = poly.bounds
    c0, c1 = int(math.floor((minx - x0) / step)), int(math.ceil((maxx - x0) / step))
    r0, r1 = int(math.floor((minz - z0) / step)), int(math.ceil((maxz - z0) / step))
    vals = []
    for r in range(max(0, r0), min(m['rows'], r1 + 1)):
        for c in range(max(0, c0), min(m['cols'], c1 + 1)):
            if poly.contains(Point(x0 + c * step, z0 + r * step)):
                vals.append(CNBH[r, c])
    if not vals:  # smaller than a cell: the cell under its middle, unless it is another building's
        p = poly.representative_point()
        c, r = int(round((p.x - x0) / step)), int(round((p.y - z0) / step))
        if 0 <= r < m['rows'] and 0 <= c < m['cols']:
            pt = Point(x0 + c * step, z0 + r * step)
            others = [FOOT[i] for i in FOOT_TREE.query(pt) if FOOT[i].contains(pt)]
            if not any(o.intersection(poly).area < 1.0 for o in others):
                vals = [CNBH[r, c]]
    vals = [v for v in vals if v > 0]
    return float(np.median(vals)) if vals else None


def tag_heights(tags, campus):
    """(top, base, source) from OSM tags, or (None, base, None)."""
    storey = CAMPUS_STOREY_M if campus else OFF_STOREY_M
    top, src = number(tags.get('height')), 'H'
    if top is None:
        lv = number(tags.get('building:levels'))
        if lv is not None and lv > 0:
            top, src = lv * storey + (CAMPUS_PARAPET_M if campus else 0), 'L'
    base = number(tags.get('min_height'))
    if base is None:
        ml = number(tags.get('building:min_level'))
        base = ml * storey if ml else 0.0
    return (top, base, src) if top is not None else (None, base, None)


# ---------- campus ----------
campus_polys = [Polygon(a['polygon']).buffer(0) for a in GEO['campusAreas']]
campus = unary_union(campus_polys)
campus_buildings = {b['osmId']: Polygon(b['footprint'], b.get('holes') or []).buffer(0) for b in GEO['buildings']}
in_campus = lambda poly: campus.contains(poly.representative_point())

# ---------- OSM ----------
osm = []  # {id, polys, tags, part}
for e in OSM['elements']:
    t = e.get('tags', {})
    if 'building' not in t and 'building:part' not in t:
        continue
    if t.get('type') == 'building':
        continue  # a 3D-building relation (outline + parts): its member ways are read on their own
    if t.get('location') == 'underground' or (t.get('layer', '0').startswith('-') and 'height' not in t):
        continue  # underground (the metro stations): nothing of it stands above the ground
    if t.get('building') in ('no', 'construction') and 'building:part' not in t and 'building:levels' not in t and 'height' not in t:
        continue  # a building site with nothing known about what is going up
    polys = [p for g in polygons_of(e) for p in clean(g)]
    if polys:
        osm.append({'id': f"{e['type']}/{e['id']}", 'polys': polys, 'tags': t, 'part': 'building:part' in t and 'building' not in t})

# ---------- open ground: mapped roads, paths, pitches, car parks and water ----------
strip = lambda pts, w: LineString(pts).buffer(w / 2, cap_style=2) if len(pts) > 1 else Polygon()
scenery_roads = unary_union([strip(r['points'], r['width']) for r in SURR['roads']])
open_ground = unary_union([scenery_roads]
                          + [Polygon(w['polygon']).buffer(0) for w in SURR['water']]
                          + [strip(r['points'], r['width']) for r in SURR['rivers']]
                          + [strip(r['points'], r['width']) for r in GEO['roads'] + GEO['paths']]
                          + [Polygon(a['polygon']).buffer(0) for a in GEO['areas']])

# ---------- EABD footprints (read now, so every footprint is known when heights are sampled) ----------
eabd = []  # (id, poly)
with EABD_FILE.open(encoding='utf-8') as f:
    for row in csv.DictReader(f):
        g = wkt.loads(row['wkt'])
        for q in getattr(g, 'geoms', [g]):
            poly = Polygon([to_local(lat, lon) for lon, lat in q.exterior.coords],
                           [[to_local(lat, lon) for lon, lat in h.coords] for h in q.interiors])
            eabd += [(f"eabd/{row['overture_id']}", pp) for pp in clean(poly)]
FOOT = [pp for o in osm for pp in o['polys']] + list(campus_buildings.values()) + [pp for _, pp in eabd]
FOOT_TREE = STRtree(FOOT)

outlines = [o for o in osm if not o['part']]
outline_geoms = [unary_union(o['polys']) for o in outlines]
tree = STRtree(outline_geoms)
parts_of = {}  # outline id -> parts
lone_parts = []
for o in (o for o in osm if o['part']):
    g = unary_union(o['polys'])
    host = None
    for i in tree.query(g):
        if outline_geoms[i].intersection(g).area >= PART_OF_HOST * g.area:
            host = outlines[i]
            break
    if host:
        parts_of.setdefault(host['id'], []).append(o)
    else:
        lone_parts.append(o)

# ---------- type medians (for heights estimated by type) ----------
by_type = {}
for o in outlines:
    if o['id'] in campus_buildings or in_campus(o['polys'][0]):
        continue
    top, _, src = tag_heights(o['tags'], False)
    if top:
        by_type.setdefault(o['tags'].get('building', 'yes'), []).append(top)
TYPE_M = {k: round(statistics.median(v), 1) for k, v in by_type.items() if len(v) >= 5}


def kind_of(tags):
    """'corridor' (a covered way between buildings), 'roof' (a roof with no walls) or None."""
    v = tags.get('building:part') or tags.get('building')
    return 'corridor' if v == 'corridor' else 'roof' if v in ('roof', 'carport') else None


def estimate(poly, tags, campus_side):
    top, base, src = tag_heights(tags, campus_side)
    if top is None and not (campus_side and poly.area < CAMPUS_CNBH_MIN_M2):
        top, src = cnbh_height(poly), 'C'
    if top is None:
        top, src = TYPE_M.get(tags.get('building', ''), DEFAULT_STOREYS * (CAMPUS_STOREY_M if campus_side else OFF_STOREY_M)), 'T'
    top = max(top, MIN_HEIGHT_M)
    kind = kind_of(tags)
    if base == 0 and kind and src != 'L':
        # no base, and no floors to say it stands on the ground: a deck under its top, open beneath
        base = max(0.0, top - (CORRIDOR_STOREY_M if kind == 'corridor' else ROOF_SLAB_M))
    top = max(top, base + (0.5 if kind else MIN_HEIGHT_M))
    return round(top, 1), round(base, 1), src


def record(oid, poly, top, base, src, foot, tol, tags=None):
    outer, holes = ring_out(poly, tol)
    r = {'id': oid, 'f': foot, 's': src, 't': top, 'p': outer}
    if base > 0:
        r['b'] = base
    if tags and kind_of(tags):
        r['k'] = kind_of(tags)
    if holes:
        r['h'] = holes
    return r


campus_parts, campus_extras, off = {}, [], []

# OSM outlines and their parts
for o in outlines:
    oid = o['id']
    parts = parts_of.get(oid, [])
    whole = unary_union(o['polys'])
    if oid in campus_buildings:
        if not parts:
            continue  # drawn from the campus geography as before
        pieces = []
        for p in parts:
            for poly in p['polys']:
                top, base, src = estimate(poly, p['tags'], True)
                pieces.append(record(p['id'], poly, top, base, src, 'O', SIMPLIFY_CAMPUS_M, p['tags']))
        rest = campus_buildings[oid].difference(unary_union([pp for p in parts for pp in p['polys']]).buffer(0.3))
        for poly in clean(rest.buffer(-0.4).buffer(0.4)):
            r = record(oid, poly, 0, 0, 'HOST', 'O', SIMPLIFY_CAMPUS_M)
            del r['t']
            r['host'] = True
            pieces.append(r)
        campus_parts[oid] = pieces
        continue
    side_campus = in_campus(whole)
    if not side_campus and ellipse_r(*whole.representative_point().coords[0]) > FOGGED:
        continue
    drawn = []
    if parts:
        for p in parts:
            for poly in p['polys']:
                drawn.append((p['id'], poly, p['tags']))
        rest = whole.difference(unary_union([pp for p in parts for pp in p['polys']]).buffer(0.3))
        drawn += [(oid, poly, o['tags']) for poly in clean(rest.buffer(-0.4).buffer(0.4))]
    else:
        drawn = [(oid, poly, o['tags']) for poly in o['polys']]
    for pid, poly, tags in drawn:
        top, base, src = estimate(poly, tags, side_campus)
        rec = record(pid, poly, top, base, src, 'O', SIMPLIFY_CAMPUS_M if side_campus else SIMPLIFY_OFF_M, tags)
        (campus_extras if side_campus else off).append(rec)

for p in lone_parts:
    for poly in p['polys']:
        side_campus = in_campus(poly)
        if not side_campus and ellipse_r(*poly.representative_point().coords[0]) > FOGGED:
            continue
        top, base, src = estimate(poly, p['tags'], side_campus)
        (campus_extras if side_campus else off).append(record(p['id'], poly, top, base, src, 'O', SIMPLIFY_CAMPUS_M if side_campus else SIMPLIFY_OFF_M, p['tags']))

# ---------- EABD, where OSM has nothing ----------
osm_all = [pp for o in osm for pp in o['polys']] + list(campus_buildings.values())
osm_tree = STRtree(osm_all)
eabd_kept = eabd_dupes = eabd_open = 0
for eid, poly in eabd:
    hits = [osm_all[i] for i in osm_tree.query(poly)]
    if any(h.intersection(poly).area >= EABD_OVERLAP * poly.area or h.contains(poly.representative_point()) for h in hits):
        eabd_dupes += 1
        continue
    side_campus = in_campus(poly)
    if not side_campus and ellipse_r(*poly.representative_point().coords[0]) > FOGGED:
        continue
    if poly.intersection(open_ground).area > OPEN_GROUND * poly.area:
        eabd_open += 1  # on a mapped road, path, pitch, car park or water: a vehicle, a canopy or a mistake
        continue
    top, base, src = estimate(poly, {}, side_campus)
    rec = record(eid, poly, top, base, src, 'E', SIMPLIFY_CAMPUS_M if side_campus else SIMPLIFY_OFF_M)
    (campus_extras if side_campus else off).append(rec)
    eabd_kept += 1

# ---------- how good is CNBH here? (against OSM-tagged heights round the campus) ----------
tagged = []  # (top, cnbh, poly)
for o in outlines:
    if o['id'] in campus_buildings or parts_of.get(o['id']) or in_campus(o['polys'][0]):
        continue
    top, _, src = tag_heights(o['tags'], False)
    if top:
        g = unary_union(o['polys'])
        c = cnbh_height(g)
        if c:
            tagged.append((top, c, g))


def errors(pred):
    a = np.array([t[0] for t in tagged]); p = np.array(pred)
    return {'maeM': round(float(np.abs(p - a).mean()), 1), 'medianErrorM': round(float(np.median(np.abs(p - a))), 1)}


is_tower_size = lambda g: TOWER_AREA_M2[0] <= g.area <= TOWER_AREA_M2[1]
tower_tree = STRtree([t[2] for t in tagged])


def towers_near(g, skip=None):
    """Heights of the OSM-tagged towers within TOWER_NEAR_M of a footprint."""
    out = []
    for i in tower_tree.query(g.buffer(TOWER_NEAR_M)):
        top, _, h = tagged[i]
        if i != skip and top >= TOWER_TAGGED_M and is_tower_size(h) and h.distance(g) <= TOWER_NEAR_M:
            out.append(top)
    return out


check = None
if len(tagged) >= 10:
    a, c = np.array([t[0] for t in tagged]), np.array([t[1] for t in tagged])
    # the tower rule, tried on each tagged building with its own height hidden
    rule = []
    applied = 0
    for i, (top, cn, g) in enumerate(tagged):
        near = towers_near(g, skip=i) if is_tower_size(g) and cn >= TOWER_CNBH_M else []
        if len(near) >= TOWER_MIN_NEIGHBOURS:
            rule.append(float(np.median(near))); applied += 1
        else:
            rule.append(cn)
    check = {'buildings': len(tagged), 'meanTaggedM': round(float(a.mean()), 1), 'meanCnbhM': round(float(c.mean()), 1),
             'biasM': round(float((c - a).mean()), 1), 'rmseM': round(float(np.sqrt(((c - a) ** 2).mean())), 1),
             'r': round(float(np.corrcoef(a, c)[0, 1]), 2), 'cnbh': errors(list(c)),
             'withTowerRule': {**errors(rule), 'appliedTo': applied},
             'byTaggedHeight': [{'fromM': lo, 'toM': hi, 'buildings': int(m.sum()), 'meanTaggedM': round(float(a[m].mean()), 1),
                                 'meanCnbhM': round(float(c[m].mean()), 1), 'maeM': round(float(np.abs(c[m] - a[m]).mean()), 1)}
                                for lo, hi in ((0, 15), (15, 30), (30, 60), (60, 1000)) for m in [(a >= lo) & (a < hi)] if m.any()]}

# ---------- the tower rule, round the campus ----------
osm_type = {o['id']: o['tags'].get('building') for o in osm}
towered = 0
for r in off:
    if r['s'] != 'C' or r['t'] < TOWER_CNBH_M or osm_type.get(r['id']) not in TOWER_TYPES:
        continue
    g = Polygon(list(zip(r['p'][::2], r['p'][1::2]))).buffer(0)
    if not is_tower_size(g):
        continue
    near = towers_near(g)
    if len(near) >= TOWER_MIN_NEIGHBOURS:
        r['t'] = round(float(np.median(near)), 1)
        r['s'] = 'N'
        towered += 1

count = lambda recs: {k: sum(1 for r in recs if r['s'] == k) for k in ('H', 'L', 'C', 'N', 'T')}
meta = {
    'generatedBy': 'tools/build_buildings.py', 'generatedAt': time.strftime('%Y-%m-%d'),
    'osmFile': OSM_FILE.name, 'osmTimestamp': OSM.get('osm3s', {}).get('timestamp_osm_base'), 'eabdFile': EABD_FILE.name,
    'heightSources': {'H': 'OSM height', 'L': f'OSM floors x {OFF_STOREY_M} m off campus; x {CAMPUS_STOREY_M} m + {CAMPUS_PARAPET_M} m on campus',
                      'C': 'CNBH-10m (2020) median inside the footprint',
                      'N': f'the median height of the OSM-tagged towers within {TOWER_NEAR_M:.0f} m (a tower-sized footprint that CNBH-10m shows as tall)',
                      'T': 'estimated by type (median of tagged buildings of that type here) or 2 storeys',
                      'HOST': 'the campus building\'s own height (the part of its footprint not covered by parts)'},
    'kinds': {'corridor': 'a covered way between buildings, open beneath', 'roof': 'a roof with no walls'},
    'footprintSources': {'O': 'OpenStreetMap', 'E': 'EABD (East Asian building dataset) via Overture Maps'},
    'typeMediansM': TYPE_M,
    'cnbhCheck': check,
    'attribution': ['Buildings: © OpenStreetMap contributors, Overture Maps Foundation (ODbL 1.0); EABD, Shi et al. 2023 (CC BY 4.0), via Overture Maps',
                    'Heights: OSM; CNBH-10m, Wu et al. 2023 (CC BY 4.0)'],
}
OUT_CAMPUS.write_text(json.dumps({'meta': meta, 'parts': campus_parts, 'extras': campus_extras}, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
OUT_OFF.write_text(json.dumps({'meta': meta, 'buildings': off}, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')

print(f"campus: parts for {len(campus_parts)} buildings ({sum(len(v) for v in campus_parts.values())} pieces), extras {len(campus_extras)} {count(campus_extras)}")
print(f"round the campus: {len(off)} buildings {count(off)}, from OSM {sum(r['f'] == 'O' for r in off)}, EABD {sum(r['f'] == 'E' for r in off)}")
print(f"EABD kept {eabd_kept}, dropped as OSM duplicates {eabd_dupes}, on open ground {eabd_open}; type medians {TYPE_M}")
print('CNBH vs OSM-tagged heights:', check)
print('heights from the towers round them:', towered)
print('sizes', OUT_CAMPUS.stat().st_size // 1024, 'KiB,', OUT_OFF.stat().st_size // 1024, 'KiB')
