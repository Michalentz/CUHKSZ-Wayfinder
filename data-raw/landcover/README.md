# Land cover round the campus (Prompt 18, D43)

Raw input to `tools/build_surroundings.py`, which uses it for the ponds OSM does not map, for the park drawn on open land with no mapped building, and for where the trees round the campus stand (`src/data/geography/offCampusTrees.generated.json`).

| File | Contents | Source and licence |
|---|---|---|
| `worldcover2021_box.png`, `worldcover2021_box.json` | The land-cover class of every 10 m cell (720 × 648 cells) in 22.6640–22.7180 N, 114.1740–114.2340 E: an 8-bit greyscale PNG whose pixel values are the WorldCover class codes (10 trees, 20 shrubs, 30 grass, 40 farmland, 50 built-up, 60 bare, 80 water, 90 wetland, 95 mangroves), row 0 at the north edge, in the tile's own WGS-84 grid; the JSON gives the grid, the source and the count of each class | **ESA WorldCover 10 m 2021 v200**: Zanaga et al. (2022), doi:[10.5281/zenodo.7254221](https://doi.org/10.5281/zenodo.7254221), CC BY 4.0. Mapped from Sentinel-1 and Sentinel-2 images of 2021. Cut from tile `ESA_WorldCover_10m_2021_v200_N21E114_Map.tif` on ESA's public S3 bucket (only the window is downloaded) by `tools/fetch_landcover.py` on 2026-12-07. Attribution: "© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium". |

To rebuild: `python tools/fetch_landcover.py` (needs `rasterio`), then `python tools/build_surroundings.py` (needs `shapely`, `rasterio` and `scipy`).

The app credits the dataset (footer and About panel), as its licence requires.
