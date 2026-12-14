// RegioDrive real-world map data exporter — Node.js 18+, no dependencies.
// Run from repository root: node osm/fetch-region.mjs
// Writes osm/region.geojson. This is source data; it does not change the game world by itself.
import { mkdir, writeFile } from 'node:fs/promises';

const bbox = [47.55, 9.30, 47.90, 9.75]; // south, west, north, east
const query = `[out:json][timeout:180];
(
  way["highway"](${bbox.join(',')});
  way["railway"](${bbox.join(',')});
  way["building"](${bbox.join(',')});
  way["landuse"](${bbox.join(',')});
  way["natural"~"^(water|wood|scrub|wetland)$"](${bbox.join(',')});
  way["waterway"](${bbox.join(',')});
  node["railway"~"^(station|halt)$"](${bbox.join(',')});
  node["highway"="bus_stop"](${bbox.join(',')});
);
out geom;`;

const endpoints = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter'
];
let osm;
let lastError;
for (const endpoint of endpoints) {
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded;charset=UTF-8',
        'user-agent': 'RegioDrive-OSM-map-export/1.0'
      },
      body: new URLSearchParams({ data: query }),
      signal: AbortSignal.timeout(240000)
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 300)}`);
    osm = await response.json();
    break;
  } catch (error) {
    lastError = error;
    console.warn(`Endpoint unavailable: ${endpoint} — ${error.message}`);
  }
}
if (!osm) throw new Error(`OSM export failed: ${lastError?.message ?? 'no endpoint response'}`);

const features = [];
for (const el of osm.elements ?? []) {
  const tags = el.tags ?? {};
  if (el.type === 'node' && Number.isFinite(el.lat) && Number.isFinite(el.lon)) {
    features.push({
      type: 'Feature',
      id: `osm-node-${el.id}`,
      properties: { ...tags, osm_type: 'node', osm_id: el.id },
      geometry: { type: 'Point', coordinates: [el.lon, el.lat] }
    });
    continue;
  }
  if (el.type !== 'way' || !Array.isArray(el.geometry) || el.geometry.length < 2) continue;
  const coordinates = el.geometry.map(p => [p.lon, p.lat]);
  const closed = coordinates.length >= 4 &&
    coordinates[0][0] === coordinates.at(-1)[0] &&
    coordinates[0][1] === coordinates.at(-1)[1];
  const isArea = closed && (
    tags.building || tags.landuse || tags.natural === 'water' ||
    tags.natural === 'wood' || tags.natural === 'scrub' ||
    tags.natural === 'wetland' || tags.leisure || tags.amenity
  );
  features.push({
    type: 'Feature',
    id: `osm-way-${el.id}`,
    properties: { ...tags, osm_type: 'way', osm_id: el.id },
    geometry: isArea
      ? { type: 'Polygon', coordinates: [coordinates] }
      : { type: 'LineString', coordinates }
  });
}

const geojson = {
  type: 'FeatureCollection',
  name: 'RegioDrive — Friedrichshafen / Meckenbeuren / Ravensburg',
  bbox: [9.30, 47.55, 9.75, 47.90],
  metadata: {
    source: '© OpenStreetMap contributors',
    attribution: '© OpenStreetMap contributors',
    license: 'Open Database License (ODbL) 1.0',
    osm_base_timestamp: osm.osm3s?.timestamp_osm_base ?? null,
    generated_at: new Date().toISOString(),
    bbox_south_west_north_east: bbox,
    feature_count: features.length,
    note: 'Ways and tagged point features. Multipolygon relations are not included in this first export.'
  },
  features
};

if (!features.length) throw new Error('Overpass returned no usable features; refusing to write an empty map.');
await mkdir('osm', { recursive: true });
await writeFile('osm/region.geojson', JSON.stringify(geojson));
console.log(`Created osm/region.geojson: ${features.length} features.`);
