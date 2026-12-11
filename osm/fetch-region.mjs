// RegioDrive OSM region exporter (Node.js 18+; no npm dependencies).
// Run: node osm/fetch-region.mjs
// Output: osm/region.geojson
import { mkdir, writeFile } from 'node:fs/promises';

const bbox = [47.60, 9.40, 47.84, 9.70]; // south, west, north, east
const query = `[out:json][timeout:180];
(
  way["highway"](${bbox.join(',')});
  way["railway"](${bbox.join(',')});
  way["building"](${bbox.join(',')});
  node["railway"~"^(station|halt)$"](${bbox.join(',')});
  node["highway"="bus_stop"](${bbox.join(',')});
);
out geom;`;

const endpoints = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter'
];

let data;
let lastError;
for (const endpoint of endpoints) {
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded;charset=UTF-8',
        'user-agent': 'RegioDrive-OSM-export/1.0 (regional game data export)'
      },
      body: new URLSearchParams({ data: query }),
      signal: AbortSignal.timeout(240000)
    });
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}: ${(await response.text()).slice(0, 400)}`);
    data = await response.json();
    break;
  } catch (error) {
    lastError = error;
    console.warn(`Overpass endpoint failed: ${endpoint} — ${error.message}`);
  }
}
if (!data) throw new Error(`Could not retrieve OSM data from any Overpass endpoint. ${lastError?.message ?? ''}`);

const features = [];
for (const el of data.elements ?? []) {
  const tags = el.tags ?? {};
  let geometry;
  if (el.type === 'node' && Number.isFinite(el.lat) && Number.isFinite(el.lon)) {
    geometry = { type: 'Point', coordinates: [el.lon, el.lat] };
  } else if (el.type === 'way' && Array.isArray(el.geometry) && el.geometry.length >= 2) {
    const coordinates = el.geometry.map(p => [p.lon, p.lat]);
    const closed = coordinates.length >= 4 &&
      coordinates[0][0] === coordinates.at(-1)[0] &&
      coordinates[0][1] === coordinates.at(-1)[1];
    geometry = tags.building && closed
      ? { type: 'Polygon', coordinates: [coordinates] }
      : { type: 'LineString', coordinates };
  } else continue;

  features.push({
    type: 'Feature',
    id: `osm-${el.type}-${el.id}`,
    properties: { ...tags, osm_type: el.type, osm_id: el.id },
    geometry
  });
}

const output = {
  type: 'FeatureCollection',
  name: 'RegioDrive OSM Region',
  bbox: [9.40, 47.60, 9.70, 47.84],
  metadata: {
    source: '© OpenStreetMap contributors',
    license: 'Open Database License (ODbL)',
    attribution: '© OpenStreetMap contributors',
    osm_base_timestamp: data.osm3s?.timestamp_osm_base ?? null,
    generated_at: new Date().toISOString(),
    query_bbox_south_west_north_east: bbox,
    feature_count: features.length,
    categories: ['highway', 'railway', 'building', 'railway stations and halts', 'bus stops']
  },
  features
};

await mkdir('osm', { recursive: true });
await writeFile('osm/region.geojson', JSON.stringify(output));
console.log(`Wrote osm/region.geojson with ${features.length} features (OSM base: ${output.metadata.osm_base_timestamp ?? 'unknown'}).`);
