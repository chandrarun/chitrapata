"""
Extract cinema listings around Karnataka from Overture Maps (and optionally Foursquare OS Places).

Usage:
  uv run --with duckdb python prisma/extract-karnataka-cinemas.py <output-dir>

Foursquare OS Places is a gated dataset. To include it, accept its terms on Hugging Face
(https://huggingface.co/datasets/foursquare/fsq-os-places) and set HF_TOKEN.
"""
import json
import os
import re
import sys
import urllib.request

import duckdb

BBOX = (74.0, 11.5, 78.6, 18.5)  # west, south, east, north


def latest_overture_release() -> str:
    url = "https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/?list-type=2&prefix=release/&delimiter=/"
    with urllib.request.urlopen(url, timeout=60) as res:
        releases = re.findall(r"<Prefix>release/([^<]+)/</Prefix>", res.read().decode())
    return sorted(releases)[-1]


def main() -> None:
    out_dir = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else ".")
    os.makedirs(out_dir, exist_ok=True)
    west, south, east, north = BBOX
    con = duckdb.connect()
    con.sql("INSTALL httpfs; LOAD httpfs; SET s3_region='us-west-2';")

    release = latest_overture_release()
    print(f"Reading Overture Maps release {release}…")
    overture = os.path.join(out_dir, "overture.json").replace("\\", "/")
    con.sql(f"""
    COPY (
      SELECT id, names.primary AS name, confidence, operating_status,
        addresses[1].freeform AS address, addresses[1].locality AS locality,
        websites[1] AS website, brand.names.primary AS brand,
        bbox.xmin AS lon, bbox.ymin AS lat
      FROM read_parquet('s3://overturemaps-us-west-2/release/{release}/theme=places/type=place/*', hive_partitioning=1)
      WHERE bbox.xmin BETWEEN {west} AND {east} AND bbox.ymin BETWEEN {south} AND {north}
        AND taxonomy.primary IN ('movie_theater', 'drive_in_theater')
    ) TO '{overture}' (FORMAT JSON, ARRAY true)
    """)
    print(f"Wrote {overture}")

    token = os.environ.get("HF_TOKEN")
    if not token:
        print("Skipping Foursquare: HF_TOKEN is not set.")
        return
    with urllib.request.urlopen(
        "https://huggingface.co/api/datasets/foursquare/fsq-os-places/tree/main/release", timeout=60
    ) as res:
        dt = sorted(e["path"] for e in json.load(res) if "dt=" in e["path"])[-1]
    con.execute("CREATE SECRET hf (TYPE huggingface, TOKEN ?)", [token])
    fsq = os.path.join(out_dir, "foursquare.json").replace("\\", "/")
    print(f"Reading Foursquare OS Places {dt}…")
    con.sql(f"""
    COPY (
      SELECT fsq_place_id AS id, name, 1.0 AS confidence, NULL AS operating_status,
        address, locality, website, NULL AS brand, longitude AS lon, latitude AS lat
      FROM read_parquet('hf://datasets/foursquare/fsq-os-places/{dt}/places/parquet/*.parquet')
      WHERE country = 'IN' AND longitude BETWEEN {west} AND {east} AND latitude BETWEEN {south} AND {north}
        AND date_closed IS NULL
        AND len(list_filter(fsq_category_labels, lambda l: l LIKE '%Movie Theater%')) > 0
    ) TO '{fsq}' (FORMAT JSON, ARRAY true)
    """)
    print(f"Wrote {fsq}")


if __name__ == "__main__":
    main()
