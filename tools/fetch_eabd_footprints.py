"""Fetch the machine-mapped building footprints round the campus (owner, Prompt 17, D40).

Usage: python tools/fetch_eabd_footprints.py   (needs: pip install duckdb)

Reads the Overture Maps buildings theme (release 2026-11-18.0) from its public S3 bucket and keeps
the footprints in the scenery box that come from the East Asian building dataset (EABD: Shi et
al., 2023, "A first high-quality vector data of buildings in East Asian countries based on a
comprehensive large-scale mapping framework", doi:10.5281/zenodo.8174931, CC BY 4.0). Overture
has already removed EABD footprints that overlap an OpenStreetMap building; the OSM buildings
themselves come from data-raw/osm/osm_buildings_surroundings_*.json (newer, with all their tags).

Writes data-raw/buildings/eabd_footprints_overture_2026-11-18.csv (overture_id, WKT in WGS-84).
"""
import pathlib

import duckdb

ROOT = pathlib.Path(__file__).resolve().parent.parent
RELEASE = '2026-11-18.0'
BOX = (114.1740, 22.6640, 114.2340, 22.7180)  # same box as data-raw/osm/query_surroundings_wide.overpassql
EABD = 'doi:10.5281/zenodo.8174931'
OUT = ROOT / f'data-raw/buildings/eabd_footprints_overture_{RELEASE[:10]}.csv'

con = duckdb.connect()
con.execute('INSTALL httpfs; LOAD httpfs; INSTALL spatial; LOAD spatial;')
con.execute("SET s3_region='us-west-2'; SET s3_access_key_id=''; SET s3_secret_access_key=''; SET s3_session_token='';")
rows = con.execute(f"""
  SELECT id, ST_AsText(geometry)
  FROM read_parquet('s3://overturemaps-us-west-2/release/{RELEASE}/theme=buildings/type=building/*', hive_partitioning=1)
  WHERE bbox.xmin < {BOX[2]} AND bbox.xmax > {BOX[0]} AND bbox.ymin < {BOX[3]} AND bbox.ymax > {BOX[1]}
    AND sources[1].dataset = '{EABD}'
  ORDER BY id
""").fetchall()
OUT.parent.mkdir(parents=True, exist_ok=True)
with OUT.open('w', encoding='utf-8', newline='') as f:
    import csv
    w = csv.writer(f, lineterminator='\n')  # plain line ends, so the file hashes the same in git
    w.writerow(['overture_id', 'wkt'])
    w.writerows(rows)
print(f'{len(rows)} EABD footprints -> {OUT.relative_to(ROOT)}')
