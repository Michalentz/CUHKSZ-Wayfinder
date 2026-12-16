# OpenStreetMap extracts

Data © OpenStreetMap contributors, available under the Open Database Licence (ODbL) 1.0: https://www.openstreetmap.org/copyright

| File | Contents |
|---|---|
| `osm_campus_features_2026-12-04.json` | Everything inside the CUHK-Shenzhen outlines: relation 10129044 (Upper + Lower campus) and way 1551687669 (Middle Campus / School of Music). Includes buildings, roads, footways, gates, land use. Query: `query_campus_features.overpassql` |
| `osm_roads_surroundings_2026-12-04.json` | Roads, water and land use in the bounding box 22.6840–22.6975 N, 114.1935–114.2130 E. Used only to find the University Drive (大学道) corridor between the campus areas; off-campus features are not rendered. Query: `query_roads_surroundings.overpassql` |
| `osm_surroundings_wide_2026-12-06.json` | Roads, water and land use in 22.6640–22.7180 N, 114.1740–114.2340 E, for the scenery round the campus (decision D28). Scenery only: never selectable or routable. Query: `query_surroundings_wide.overpassql`. Retrieved from the kumi.systems Overpass mirror because the main server was at capacity; its OSM database timestamp is 2026-07-28. |
| `osm_buildings_surroundings_2026-12-07.json` | Every building and building part (`building`, `building:part`) in the same box as the wide extract, with their tags (heights, floors, types), for the buildings round the campus and the parts of campus buildings (owner, Prompt 17, decisions D40, D41). Drawn as scenery off the campus: never selectable or routable. Query: `query_buildings_surroundings.overpassql`. Retrieved from overpass-api.de on 2026-12-07; OSM database timestamp 2026-12-07T04:39Z. |
| `owner_corrections.json` | Not from OSM: corrections the project owner reported from the campus itself (for example a road that does not exist), each with its source. Both OSM files stay as downloaded; `tools/osm_corrections.py` applies the corrections in `tools/build_geography.py`, `tools/road_graph.py` and `tools/build_walk_network.py`. `pavedAreas` (D47) changes only the 3D map: the listed ways are drawn as one paved area, and walking directions still use them as mapped. |

The campus and corridor files were retrieved from the Overpass API on 2026-12-04 (OSM database timestamp 2026-12-04T09:04Z); the surroundings file on 2026-12-06 (timestamp 2026-07-28T02:16Z).
