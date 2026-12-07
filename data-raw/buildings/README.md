# Building footprints and heights round the campus (Prompt 17, D40-D42)

Raw inputs to `tools/build_buildings.py`, which writes `src/data/geography/campusBuildingParts.generated.json` and `src/data/geography/offCampusBuildings.generated.json`. OpenStreetMap buildings come from `data-raw/osm/osm_buildings_surroundings_2026-12-07.json` (see `data-raw/osm/README.md`); these files fill its gaps.

| File | Contents | Source and licence |
|---|---|---|
| `eabd_footprints_overture_2026-11-18.csv` | 8,251 building footprints (WKT, WGS-84) in 22.6640–22.7180 N, 114.1740–114.2340 E, with their Overture ids | **EABD**, the East Asian building dataset: Shi et al. (2023), "A first high-quality vector data of buildings in East Asian countries based on a comprehensive large-scale mapping framework", doi:[10.5281/zenodo.8174931](https://doi.org/10.5281/zenodo.8174931), CC BY 4.0. Read from the **Overture Maps Foundation** buildings theme, release 2026-11-18.0 (ODbL 1.0; © OpenStreetMap contributors, Overture Maps Foundation), keeping only the features whose source is EABD. Overture had already removed EABD footprints that overlap an OSM building. Fetched by `tools/fetch_eabd_footprints.py` on 2026-12-07. |
| `cnbh10m_local.png`, `cnbh10m_local.json` | Building height every 10 m over the same box, in the campus frame: a 16-bit greyscale PNG of decimetres (0 = no building), row 0 at the north edge; the JSON gives the grid | **CNBH-10m**: Wu et al. (2023), "A first Chinese building height estimate at 10 m resolution (CNBH-10 m) using multi-source earth observations and machine learning", doi:[10.5281/zenodo.7923866](https://doi.org/10.5281/zenodo.7923866), CC BY 4.0. Heights for 2020, from radar, optical and night-light images with a random forest; the authors give an RMSE of 6.1 m against measured buildings across China. Cut from tile `CNBH10m_X115Y23.tif` (about 76 MB, not kept here) by `tools/fetch_building_heights.py`, nearest cell. |

To rebuild: `python tools/fetch_eabd_footprints.py` (needs `duckdb`), download `CNBH10m_X115Y23.tif` from the Zenodo record and run `python tools/fetch_building_heights.py PATH/TO/CNBH10m_X115Y23.tif` (needs `rasterio`), then `python tools/build_buildings.py` (needs `shapely`) and `python tools/build_surroundings.py`.

The app credits both datasets (footer and About panel), as their licences require.
