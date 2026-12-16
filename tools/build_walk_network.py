"""Build src/data/geography/walkNetwork.generated.json: the pedestrian network for walking directions.

Usage:  python tools/build_walk_network.py      (after tools/build_geography.py)

Every edge is a stretch of an OpenStreetMap way between two consecutive OSM nodes; ways meet
only where they share an OSM node. Nothing is added by hand and no gap is bridged, so the
network never contains a path that OSM does not map (master prompt Part 15, decision D25).

Which ways count as walkable:
  - footway, path, pedestrian, steps, cycleway, and the campus roads (service, unclassified,
    residential, tertiary, living_street): campus roads have no separate pavements in OSM, and
    people walk along them;
  - not if tagged foot=no, or access=no/private without foot=yes/designated;
  - only inside the three campus outlines (with the same 12 m buffer as the 3D map, so paths
    reach the gates), or, for footways, steps and crossings, along University Drive between the
    campus areas: University Drive itself and its junctions are tagged foot=no, and people walk
    on its mapped pavements and crossings instead. Off-campus footways further than 40 m from
    University Drive are left out (scope rule D3).
  - Owner corrections (data-raw/osm/owner_corrections.json) are applied first, as in the other
    build tools: the removed Shaw College - Le Tian road is not walkable either (D19).

Only the largest connected piece is kept. Small pieces that touch the rest nowhere in OSM are
dropped rather than joined by guesswork; their counts are listed in `meta.dropped`.

Coordinates: local metres, x east and z south of (22.6905 N, 114.2035 E), as in the 3D map.
"""
import collections, json, math, pathlib, sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from osm_corrections import apply as apply_corrections  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW_FILES = ['data-raw/osm/osm_campus_features_2026-12-04.json', 'data-raw/osm/osm_roads_surroundings_2026-12-04.json']
GEOGRAPHY = ROOT / 'src/data/geography/campus.generated.json'
OUT = ROOT / 'src/data/geography/walkNetwork.generated.json'

ORIGIN_LAT, ORIGIN_LON = 22.6905, 114.2035
M_PER_DEG = 111320.0
KX = math.cos(math.radians(ORIGIN_LAT))
CLIP_BUFFER_M = 12.0          # same as tools/build_geography.py
CORRIDOR_NAME = '大学道'
CORRIDOR_BOX = (22.6866, 22.6930, 114.1960, 114.2048)  # same as tools/build_geography.py
CORRIDOR_REACH_M = 40.0       # pavements and crossings this close to University Drive

FOOT = {'footway', 'path', 'pedestrian', 'steps', 'cycleway'}
ROADS = {'service', 'unclassified', 'residential', 'tertiary', 'living_street'}


def to_local(lat, lon):
    return ((lon - ORIGIN_LON) * KX * M_PER_DEG, (ORIGIN_LAT - lat) * M_PER_DEG)


def point_in_poly(x, z, poly):
    inside, j = False, len(poly) - 1
    for i in range(len(poly)):
        xi, zi = poly[i]; xj, zj = poly[j]
        if (zi > z) != (zj > z) and x < (xj - xi) * (z - zi) / (zj - zi) + xi:
            inside = not inside
        j = i
    return inside


def dist_seg(px, pz, a, b):
    ax, az = a; bx, bz = b
    dx, dz = bx - ax, bz - az
    L = dx * dx + dz * dz
    t = 0.0 if L == 0 else max(0.0, min(1.0, ((px - ax) * dx + (pz - az) * dz) / L))
    return math.hypot(px - ax - t * dx, pz - az - t * dz)


def dist_polyline(x, z, pts):
    return min(dist_seg(x, z, pts[i], pts[i + 1]) for i in range(len(pts) - 1))


geo = json.loads(GEOGRAPHY.read_text(encoding='utf-8'))
polys = [a['polygon'] for a in geo['campusAreas']]


def inside_campus(x, z):
    return any(point_in_poly(x, z, p) or dist_polyline(x, z, p + p[:1]) <= CLIP_BUFFER_M for p in polys)


elements = {}
for f in RAW_FILES:
    for e in apply_corrections(json.loads((ROOT / f).read_text(encoding='utf-8'))['elements']):
        elements[(e['type'], e['id'])] = e
ways = [e for (t, _), e in sorted(elements.items()) if t == 'way']

corridor_lines = [
    [to_local(g['lat'], g['lon']) for g in e['geometry']]
    for e in ways
    if e.get('tags', {}).get('name') == CORRIDOR_NAME
    and all(CORRIDOR_BOX[0] <= g['lat'] <= CORRIDOR_BOX[1] and CORRIDOR_BOX[2] <= g['lon'] <= CORRIDOR_BOX[3] for g in e['geometry'])
]
if not corridor_lines:
    raise SystemExit('University Drive not found in the extracts')


def along_corridor(x, z):
    return any(dist_polyline(x, z, l) <= CORRIDOR_REACH_M for l in corridor_lines)


def kind_of(t):
    hw = t['highway']
    if hw == 'footway':
        return {'sidewalk': 'sidewalk', 'crossing': 'crossing'}.get(t.get('footway'), 'footway')
    if hw in ('path', 'pedestrian'):
        return 'footway'
    if hw in ('steps', 'cycleway'):
        return hw
    return 'road'


pos = {}
adj = collections.defaultdict(dict)   # node -> {node: way index}
way_meta = []
skipped = collections.Counter()
for e in ways:
    t = e.get('tags', {})
    hw = t.get('highway')
    if hw not in FOOT and hw not in ROADS:
        continue
    if t.get('foot') == 'no':
        skipped['foot=no'] += 1
        continue
    if t.get('access') in ('no', 'private') and t.get('foot') not in ('yes', 'designated'):
        skipped['access=no/private'] += 1
        continue
    nodes = e['nodes']
    pts = [to_local(g['lat'], g['lon']) for g in e['geometry']]
    for n, p in zip(nodes, pts):
        pos[n] = p
    in_box = all(CORRIDOR_BOX[0] <= g['lat'] <= CORRIDOR_BOX[1] and CORRIDOR_BOX[2] <= g['lon'] <= CORRIDOR_BOX[3] for g in e['geometry'])
    on_campus = [inside_campus(*p) for p in pts]
    by_drive = [hw in FOOT and in_box and not c and along_corridor(*p) for p, c in zip(pts, on_campus)]
    keep = [a or b for a, b in zip(on_campus, by_drive)]
    if not any(keep[i] and keep[i + 1] for i in range(len(nodes) - 1)):
        continue
    w = len(way_meta)
    meta = {'osmId': f"way/{e['id']}", 'kind': kind_of(t)}
    if t.get('name'):
        meta['name'] = t['name']
    if t.get('name:en'):
        meta['nameEn'] = t['name:en']
    if t.get('covered') == 'yes' or t.get('tunnel') == 'building_passage':
        meta['covered'] = True
    if any(by_drive):
        meta['universityDrive'] = True
    way_meta.append(meta)
    for i in range(len(nodes) - 1):
        a, b = nodes[i], nodes[i + 1]
        if keep[i] and keep[i + 1] and a != b:
            adj[a][b] = w
            adj[b][a] = w

# ---------- keep the largest connected piece ----------
seen, pieces = set(), []
for s in adj:
    if s in seen:
        continue
    seen.add(s); stack, piece = [s], [s]
    while stack:
        n = stack.pop()
        for m in adj[n]:
            if m not in seen:
                seen.add(m); stack.append(m); piece.append(m)
    pieces.append(piece)
pieces.sort(key=len, reverse=True)
main = set(pieces[0])
seg_len = lambda a, b: math.dist(pos[a], pos[b])
dropped = [{'nodes': len(p), 'lengthM': round(sum(seg_len(a, b) for a in p for b in adj[a]) / 2),
            'near': [round(v) for v in pos[p[0]]]} for p in pieces[1:]]

# ---------- write ----------
order = sorted(main, key=lambda n: (round(pos[n][1], 1), round(pos[n][0], 1), n))
index = {n: i for i, n in enumerate(order)}
edges = sorted({(min(index[a], index[b]), max(index[a], index[b]), w) for a in main for b, w in adj[a].items()})
used_ways = sorted({w for _, _, w in edges})
remap = {w: i for i, w in enumerate(used_ways)}
total = sum(math.dist(pos[order[a]], pos[order[b]]) for a, b, _ in edges)

out = {
    'meta': {
        'generatedBy': 'tools/build_walk_network.py',
        'source': 'OpenStreetMap extracts of 2026-12-04 (data-raw/osm), with the owner corrections applied',
        'attribution': 'Map data © OpenStreetMap contributors, ODbL 1.0',
        'rule': 'Edges are OSM way segments between consecutive OSM nodes; ways join only at shared OSM nodes. No path is added by hand.',
        'totalLengthM': round(total),
        'dropped': dropped,
        'skippedWays': dict(skipped),
    },
    'nodes': [[round(pos[n][0], 1), round(pos[n][1], 1)] for n in order],
    'edges': [[a, b, remap[w]] for a, b, w in edges],
    'ways': [way_meta[w] for w in used_ways],
}
OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
kinds = collections.Counter(out['ways'][w]['kind'] for _, _, w in out['edges'])
print(f"{OUT.relative_to(ROOT)}: {len(order)} nodes, {len(edges)} edges, {round(total)} m; edges by kind {dict(kinds)}")
print(f"dropped {len(dropped)} unconnected pieces: {[d['lengthM'] for d in dropped]} m")
