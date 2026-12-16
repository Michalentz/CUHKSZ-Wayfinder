"""Owner corrections to the raw OSM extracts (data-raw/osm/owner_corrections.json).

Every build tool that reads the extracts passes their elements through apply(), so the 3D map
and the bus routes agree. The OSM files themselves stay as downloaded.
"""
import json, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
CORRECTIONS = json.loads((ROOT / 'data-raw/osm/owner_corrections.json').read_text(encoding='utf-8'))
_CUTS = {c['way']: c for c in CORRECTIONS['removeSegments']}
_applied = set()
# Areas the owner reports as paved where OSM maps only lines across them (drawn by the 3D map only)
PAVED_AREAS = CORRECTIONS.get('pavedAreas', [])
PAVED_WAYS = {w for a in PAVED_AREAS for w in a['ways']}


def apply(elements):
    """The elements with each listed segment cut off its way.

    Only a segment at one end of a way can be cut (the way is shortened, never split). If a
    re-downloaded extract no longer fits that, the build stops instead of guessing.
    """
    out = []
    for e in elements:
        c = _CUTS.get(e['id']) if e['type'] == 'way' else None
        if c:
            n = e['nodes']
            if c['from'] not in n or c['to'] not in n:
                raise SystemExit(f"owner correction for way/{e['id']}: nodes {c['from']}, {c['to']} are no longer on the way")
            i, j = sorted((n.index(c['from']), n.index(c['to'])))
            if i == 0:
                keep = slice(j, None)
            elif j == len(n) - 1:
                keep = slice(0, i + 1)
            else:
                raise SystemExit(f"owner correction for way/{e['id']}: the segment is in the middle of the way (splitting is not supported)")
            _applied.add(e['id'])
            e = {**e, 'nodes': n[keep], 'geometry': e['geometry'][keep]}
            e.pop('bounds', None)
            if len(e['nodes']) < 2:
                continue
        out.append(e)
    return out


def paved_areas(elements):
    """Each owner-reported paved area with its ways' elements; the build stops if one is missing."""
    ways = {e['id']: e for e in elements if e['type'] == 'way' and e['id'] in PAVED_WAYS}
    missing = sorted(PAVED_WAYS - set(ways))
    if missing:
        raise SystemExit(f'owner paved areas: way(s) not found: {missing}')
    return [(a, [ways[w] for w in a['ways']]) for a in PAVED_AREAS]


def check_all_applied():
    """Stop the build if a correction matched nothing (its way left the extract or changed id)."""
    missing = sorted(set(_CUTS) - _applied)
    if missing:
        raise SystemExit(f'owner corrections not applied, way(s) not found: {missing}')
    for w in sorted(_applied):
        print(f"  owner correction: way/{w} shortened ({_CUTS[w]['source']})")
