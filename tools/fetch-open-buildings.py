#!/usr/bin/env python3
"""
Fetch Google Open Buildings v3 footprints for the LASUSTECH map area and write them in the same local
metres as tools/fetch-osm.mjs, so they can fill the gaps in the (old) OSM building layer.

Data: Google Open Buildings v3, https://sites.research.google/open-buildings/
Licence: CC BY-4.0 or ODbL v1.0 (user's choice); we use it under ODbL like the OSM layer, credited in-game.
It is derived from satellite imagery by a model: every footprint has a `confidence` (0.65..1). It has
no heights, names or building types, and reflects imagery from up to mid-2023.

The S2 level-6 cell (~570 MB gzip) is streamed and filtered on the fly; nothing large is stored.
Usage: python3 tools/fetch-open-buildings.py  -> apps/client/public/data/campus-openbuildings.json
"""
import csv, gzip, io, json, sys, urllib.request
from datetime import datetime, timezone

OUT = 'apps/client/public/data/campus-openbuildings.json'
LAT0, LON0 = 6.6406, 3.5275
BBOX = (6.6295, 3.5140, 6.6515, 3.5405)  # s, w, n, e  (same as fetch-osm.mjs)
CELL = '103b'                             # S2 level-6 cell containing the campus
URL = f'https://storage.googleapis.com/open-buildings-data/v3/polygons_s2_level_6_gzip_no_header/{CELL}_buildings.csv.gz'
MIN_CONF = 0.7

import math
M_LAT, M_LON = 110574, 111320 * math.cos(math.radians(LAT0))
def proj(lat, lon):
    return [round((lon - LON0) * M_LON, 2), round(-(lat - LAT0) * M_LAT, 2)]

def parse_polygon(wkt):
    # "POLYGON((lon lat, lon lat, ...))" (outer ring only; Open Buildings has no holes in practice)
    if not wkt.startswith('POLYGON'):
        return None
    inner = wkt[wkt.index('((') + 2: wkt.index(')')]
    pts = []
    for pair in inner.split(','):
        lon, lat = map(float, pair.split())
        pts.append(proj(lat, lon))
    if len(pts) > 1 and pts[0] == pts[-1]:
        pts.pop()
    return pts

def main():
    s, w, n, e = BBOX
    feats, seen = [], 0
    csv.field_size_limit(sys.maxsize)
    with urllib.request.urlopen(URL) as resp:
        with gzip.GzipFile(fileobj=resp) as gz:
            for row in csv.reader(io.TextIOWrapper(gz, encoding='utf-8')):
                seen += 1
                if seen % 2_000_000 == 0:
                    print(f'  scanned {seen:,} rows, kept {len(feats)}', flush=True)
                lat, lon = float(row[0]), float(row[1])
                if not (s <= lat <= n and w <= lon <= e):
                    continue
                area, conf = float(row[2]), float(row[3])
                if conf < MIN_CONF:
                    continue
                pts = parse_polygon(row[4])
                if not pts or len(pts) < 3:
                    continue
                feats.append({'id': row[5], 'conf': round(conf, 3), 'area': round(area, 1), 'pts': pts})
    out = {
        'source': 'Google Open Buildings v3 (https://sites.research.google/open-buildings/), ODbL 1.0 / CC BY 4.0',
        'fetched': datetime.now(timezone.utc).isoformat(), 'origin': {'lat': LAT0, 'lon': LON0}, 'bbox': BBOX,
        'minConfidence': MIN_CONF, 'count': len(feats), 'features': feats,
    }
    with open(OUT, 'w') as f:
        json.dump(out, f, separators=(',', ':'))
    print(f'scanned {seen:,} rows; wrote {len(feats)} footprints to {OUT}')

if __name__ == '__main__':
    main()
