"""Build src/data/transport/routeNetwork.generated.json: shuttle paths and stop platforms on OSM roads.

Usage:  python tools/build_routes.py [--plot out.png]

Input:  data-raw/routes/owner_route_map_2026-12-04.json (via points and stop anchors read from the
        owner's route drawing) + the raw OSM extracts (road graph, see tools/road_graph.py).
Output: for every path and direction ('down' = towards Lower Campus, 'up' = back to Staff Residence):
          - the road centreline and the bus lane (offset to the right: traffic drives on the right)
          - stop platforms: arc length along the path and a position at the right-hand kerb.
            A stop is placed either at the road point nearest its 'anchor', or, with
            'before': {node, metres}, that many metres before an OSM junction node in each
            direction of travel (so each platform comes before an entrance road, whichever way the
            bus is going). With 'before': {..., side: 'down'} both platforms stand before the
            junction as seen going down, facing each other across the road.
        Nothing is invented here: the roads are OSM ways, the order of via points and stops comes
        from the owner's drawing, and every assumption is written into the input file's notes.
"""
import json, math, pathlib, sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from road_graph import ROOT, RoadGraph, to_latlon  # noqa: E402

DEF = json.loads((ROOT / 'data-raw/routes/owner_route_map_2026-12-04.json').read_text(encoding='utf-8'))
OUT = ROOT / 'src/data/transport/routeNetwork.generated.json'


def cumulative(points):
    s = [0.0]
    for a, b in zip(points, points[1:]):
        s.append(s[-1] + math.dist(a, b))
    return s


def right_normal(a, b):
    """Unit vector to the right of travel from a to b, in local x/z (z = south)."""
    dx, dz = b[0] - a[0], b[1] - a[1]
    L = math.hypot(dx, dz) or 1.0
    return (-dz / L, dx / L)


def offset_polyline(points, d):
    """Offset a polyline to the right by d metres (mitre joins, clamped on sharp turns)."""
    out = []
    for i, p in enumerate(points):
        if i == 0:
            n = right_normal(points[0], points[1])
        elif i == len(points) - 1:
            n = right_normal(points[-2], points[-1])
        else:
            n1, n2 = right_normal(points[i - 1], p), right_normal(p, points[i + 1])
            mx, mz = n1[0] + n2[0], n1[1] + n2[1]
            L = math.hypot(mx, mz)
            if L < 1e-6:
                n = n1
            else:
                k = min(1 / max(L / 2, 1e-6), 2.5) / L  # mitre length 1/cos(half angle), clamped
                n = (mx * k, mz * k)
        out.append((p[0] + n[0] * d, p[1] + n[1] * d))
    return out


def dedupe(points, eps=0.05):
    out = [points[0]]
    for p in points[1:]:
        if math.dist(p, out[-1]) > eps:
            out.append(p)
    return out


def project(points, s, q):
    """Closest point on a polyline to q: (arc length, point, segment index)."""
    best = None
    for i, (a, b) in enumerate(zip(points, points[1:])):
        dx, dz = b[0] - a[0], b[1] - a[1]
        L2 = dx * dx + dz * dz or 1e-9
        t = max(0.0, min(1.0, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dz) / L2))
        p = (a[0] + t * dx, a[1] + t * dz)
        d = math.dist(p, q)
        if best is None or d < best[0]:
            best = (d, s[i] + t * math.sqrt(L2), p, i)
    return best


def point_at(points, s, sp):
    """Point at arc length sp along a polyline with cumulative lengths s: (point, segment index)."""
    i = min(max(k for k in range(len(s)) if s[k] <= sp), len(points) - 2)
    t = (sp - s[i]) / ((s[i + 1] - s[i]) or 1)
    return (points[i][0] + (points[i + 1][0] - points[i][0]) * t, points[i][1] + (points[i + 1][1] - points[i][1]) * t), i


def r2(v):
    return round(v, 2)


def main():
    G = RoadGraph()
    lane = DEF['laneOffsetM']
    paths, node_s = {}, {}
    for pid, spec in DEF['paths'].items():
        vias = [v['node'] for v in spec['via']]
        for direction, seq in (('down', vias), ('up', vias[::-1])):
            nodes = G.route(seq)
            pts = dedupe([G.pos[n] for n in nodes])
            s = cumulative(pts)
            key = f'{pid}-{direction}'
            # arc length at every OSM node on the path (first visit), for markers
            ns, acc = {}, 0.0
            for i, n in enumerate(nodes):
                if i:
                    acc += math.dist(G.pos[nodes[i - 1]], G.pos[n])
                ns.setdefault(n, acc)
            node_s[key] = ns
            ways = []
            for a, b in zip(nodes, nodes[1:]):
                w = G.way_of_edge(a, b)
                if not ways or ways[-1] != w:
                    ways.append(w)
            paths[key] = {
                'path': pid, 'direction': direction, 'nameEn': spec['nameEn'],
                'lengthM': r2(s[-1]),
                'centreline': [[r2(x), r2(z)] for x, z in pts],
                'lane': [[r2(x), r2(z)] for x, z in offset_polyline(pts, lane)],
                'osmWays': [f'way/{w}' for w in ways],
            }

    markers = {}
    for mid, m in DEF['markers'].items():
        markers[mid] = {d: r2(node_s[f"{m['path']}-{d}"][m['node']]) for d in ('down', 'up')}
        markers[mid]['note'] = m['note']

    platforms, landmarks = [], []
    for st in DEF['stops']:
        if 'before' in st and st['before'].get('entrance'):
            e = st['before']['entrance']
            landmarks.append((*G.pos[e], st['before'].get('label', f'node/{e}')))
        for d in st.get('directions', ['down', 'up']):
            key = f"{st['path']}-{d}"
            pts = [tuple(p) for p in paths[key]['centreline']]
            s = cumulative(pts)
            if 'before' in st:
                b = st['before']
                if b['node'] not in node_s[key]:
                    raise SystemExit(f"stop {st['stopId']}: node {b['node']} is not on path {key}")
                # 'side': both platforms stand before the junction as seen in that direction of
                # travel, facing each other across the road; otherwise each is before it in its own
                ahead = b.get('side', d) == d
                sp = node_s[key][b['node']] + (-b['metres'] if ahead else b['metres'])
                p, i = point_at(pts, s, sp)
                dist = 0.0
            else:
                dist, sp, p, i = project(pts, s, tuple(st['anchor']))
                if dist > 40:
                    raise SystemExit(f"stop {st['stopId']} anchor is {dist:.0f} m from path {key}: check the anchor")
            n = right_normal(pts[i], pts[i + 1])
            kerb = 3.0 + DEF['platformOffsetM']  # half a 6 m service road, plus a little
            pos = (p[0] + n[0] * kerb, p[1] + n[1] * kerb)
            lat, lon = to_latlon(*pos)
            platforms.append({
                'id': f"{st['stopId']}-{d}" + ('' if 'nameEn' not in st else '-' + st['nameEn'].lower().replace(' ', '-')),
                'stopId': st['stopId'], 'direction': d, 'pathId': key, 's': r2(sp),
                'position': [r2(pos[0]), r2(pos[1])], 'roadPoint': [r2(p[0]), r2(p[1])],
                'heading': r2(math.atan2(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1])),
                'lat': round(lat, 6), 'lon': round(lon, 6),
                'anchorDistanceM': r2(dist),
                **({'nameEn': st['nameEn'], 'nameZh': st['nameZh']} if 'nameEn' in st else {}),
                'coordinateConfidence': 'OWNER_ROUTE_MAP_SNAPPED_TO_OSM',
                'note': st['note'],
            })
    platforms.sort(key=lambda p: (p['pathId'], p['s']))

    out = {
        'meta': {
            'source': DEF['source'],
            'coordinateSystem': 'local metres: x east, z south of 22.6905 N, 114.2035 E',
            'directions': DEF['directions'],
            'attribution': ['Road geometry: (c) OpenStreetMap contributors, ODbL'],
            'note': 'Stop positions along the road are approximate (about +/-20 m): the owner marked them on the official map, which is not to scale, and confirmed them on the to-scale check map survey/route-interpretation.png (2026-12-04). The School of Music stops were then moved before the entrance the School of Music and the Eighth College share (owner, 2026-12-04), and both onto the Upper Campus side of it, facing each other (owner, 2026-12-06). The Research Complex - University Sports Hall stops were moved in front of the Research Complex, and the Zhang Ling Bin Building stops a little closer to that building (owner, 2026-12-06); the Research Complex - University Sports Hall stops then moved again, to the gap between the Research Complex and the University Sports Hall (owner, 2026-12-07).',
        },
        'paths': paths, 'markers': markers, 'platforms': platforms,
    }
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'wrote {OUT.relative_to(ROOT)}')
    for k, p in paths.items():
        print(f"  {k:12} {p['lengthM']:7.0f} m  {len(p['centreline'])} points")
    for p in platforms:
        print(f"  {p['pathId']:12} s={p['s']:7.0f}  {p['id']:40} anchor {p['anchorDistanceM']:4.0f} m from road")
    if '--plot' in sys.argv:
        plot(out, sys.argv[sys.argv.index('--plot') + 1], landmarks)


def plot(net, fn, landmarks=()):
    """To-scale check map: OSM buildings and roads, the paths and the platforms, north up."""
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    plt.rcParams['font.family'] = ['Microsoft YaHei', 'SimHei', 'Noto Sans CJK SC', 'DejaVu Sans']
    geo = json.loads((ROOT / 'src/data/geography/campus.generated.json').read_text(encoding='utf-8'))
    fig, ax = plt.subplots(figsize=(16, 12))
    for b in geo['buildings']:
        xs = [p[0] for p in b['footprint']]; zs = [p[1] for p in b['footprint']]
        ax.fill(xs, zs, color='#d9d9d9', ec='#aaa', lw=0.4)
        if b['osmTags'].get('name'):
            ax.text(*b['centroid'], b['osmTags'].get('name:en', b['osmTags']['name']), fontsize=5, ha='center', color='#666', clip_on=True)
    for r in geo['roads']:
        ax.plot([p[0] for p in r['points']], [p[1] for p in r['points']], color='#bbb', lw=2.5, solid_capstyle='round')
    colours = {'trunk-down': '#1f3fbf', 'trunk-up': '#6f8cff', 'l2-down': '#0a8f2a', 'l2-up': '#6fd66f'}
    for k, p in net['paths'].items():
        ax.plot([q[0] for q in p['lane']], [q[1] for q in p['lane']], color=colours[k], lw=1.3, label=f"{k} ({p['lengthM']:.0f} m)")
    for p in net['platforms']:
        c = 'red' if p['pathId'].startswith('l2') else ('#1f3fbf' if p['direction'] == 'down' else '#6f8cff')
        ax.plot(*p['position'], 'o', color=c, ms=6, mec='k', mew=0.6)
        ax.annotate(p['id'], p['position'], fontsize=6.5, xytext=(4, 4) if p['direction'] == 'down' else (4, -10), textcoords='offset points')
    # where Line 2 leaves the shared road
    pts = [tuple(q) for q in net['paths']['trunk-down']['centreline']]
    cum = cumulative(pts)
    for mid, m in net['markers'].items():
        (x, z), _ = point_at(pts, cum, m['down'])
        ax.plot(x, z, marker='D', color='#f2a900', ms=9, mec='k', mew=0.8, zorder=5)
        label = {'l2-branch': 'Line 2 leaves and rejoins the shared road'}.get(mid, mid)
        ax.annotate(label, (x, z), xytext=(10, -14), textcoords='offset points', fontsize=9, fontweight='bold', color='#7a5200')
    # entrances that stops are placed relative to
    for x, z, label in landmarks:
        ax.plot(x, z, marker='s', color='#e0457b', ms=8, mec='k', mew=0.8, zorder=5)
        ax.annotate(label, (x, z), xytext=(10, -28), textcoords='offset points', fontsize=8, fontweight='bold', color='#a0164f')
    ax.set_aspect('equal'); ax.invert_yaxis(); ax.legend(loc='lower left', fontsize=8)
    fig.text(0.01, 0.005, "Road and building geometry (c) OpenStreetMap contributors, ODbL. Stops placed from the project owner's "
             "route map (2026-12-04), about +/-20 m along the road. Generated by tools/build_routes.py.", fontsize=8, color='#555')
    ax.set_title('Shuttle paths and stops on OSM roads (north up, metres). Dark = going down, light = going up.')
    fig.savefig(fn, dpi=110, bbox_inches='tight')
    print('plot:', fn)


if __name__ == '__main__':
    main()
