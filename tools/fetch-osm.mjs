// Fetches LASUSTECH (Ikorodu) campus + surroundings from OpenStreetMap (ODbL)
// and writes a compact, game-ready JSON in local metres.
// Usage: node tools/fetch-osm.mjs  -> apps/client/public/data/campus-osm.json
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const OUT = 'apps/client/public/data/campus-osm.json';
const CAMPUS_WAY = 746264215;
// Campus centre (used as world origin)
const LAT0 = 6.6406, LON0 = 3.5275;
// Bounding box: campus plus a ring of surrounding streets
const BBOX = [6.6295, 3.5140, 6.6515, 3.5405]; // s, w, n, e

const query = `[out:json][timeout:120];
(
  way(${CAMPUS_WAY});
  way[highway](${BBOX});
  way[building](${BBOX});
  way[landuse](${BBOX});
  way[leisure](${BBOX});
  way[amenity](${BBOX});
  way[natural](${BBOX});
  way[waterway](${BBOX});
  node[name](${BBOX});
  node[barrier=gate](${BBOX});
);
out tags geom qt;`;

const MIRRORS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

const mLat = 110574, mLon = 111320 * Math.cos((LAT0 * Math.PI) / 180);
// x = east, z = south (three.js: north is -z)
const proj = (lat, lon) => [+((lon - LON0) * mLon).toFixed(2), +(-(lat - LAT0) * mLat).toFixed(2)];

const KEEP = ['name', 'building', 'building:levels', 'height', 'highway', 'lanes', 'oneway', 'surface',
  'landuse', 'leisure', 'amenity', 'natural', 'waterway', 'barrier', 'entrance', 'shop', 'religion', 'access', 'service'];

async function run() {
  let json, lastErr;
  for (let attempt = 0; attempt < 3 && !json; attempt++) {
    for (const url of MIRRORS) {
      try {
        console.log('trying', url);
        const res = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(query),
          headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'cta-game-map-builder' } });
        if (!res.ok) throw new Error(res.status + ' ' + (await res.text()).slice(0, 200));
        json = await res.json();
        break;
      } catch (e) { lastErr = e; console.warn('  failed:', e.message); }
    }
    if (!json) await new Promise(r => setTimeout(r, 15000 * (attempt + 1)));
  }
  if (!json) throw lastErr;

  const features = [];
  for (const el of json.elements) {
    const tags = {};
    for (const k of KEEP) if (el.tags?.[k] != null) tags[k] = el.tags[k];
    if (el.type === 'node') {
      features.push({ id: el.id, t: 'node', tags, p: proj(el.lat, el.lon) });
    } else if (el.type === 'way' && el.geometry) {
      const kind = el.id === CAMPUS_WAY ? 'campus'
        : tags.building ? 'building' : tags.highway ? 'road'
        : tags.waterway ? 'water' : 'area';
      features.push({ id: el.id, t: kind, tags, pts: el.geometry.map(g => proj(g.lat, g.lon)) });
    }
  }
  const out = {
    source: 'OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright)',
    fetched: new Date().toISOString(), origin: { lat: LAT0, lon: LON0 }, bbox: BBOX,
    counts: features.reduce((a, f) => ((a[f.t] = (a[f.t] || 0) + 1), a), {}),
    features,
  };
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify(out));
  console.log('wrote', OUT, out.counts);
}
run().catch(e => { console.error(e); process.exit(1); });
