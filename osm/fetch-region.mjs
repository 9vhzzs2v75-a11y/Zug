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
  node["public_transport"~"^(platform|stop_position)$"](${bbox.join(',')});
  way["public_transport"="platform"](${bbox.join(',')});
  relation["type"="route"]["route"~"^(bus|trolleybus|tram)$"](${bbox.join(',')});
);
out body geom;`;

const endpoints = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.osm.ch/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.nchc.org.tw/api/interpreter'
];
let osm;
let lastError;
for (const endpoint of endpoints) {
  // Overpass instances are shared infrastructure. Retry transient capacity errors
  // with exponential backoff before moving to the next independent endpoint.
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      if (attempt > 0) {
        const delayMs = [5000, 15000, 30000][attempt - 1];
        console.log(`Retrying ${endpoint} in ${delayMs / 1000}s (attempt ${attempt + 1}/4)...`);
        await new Promise(resolve => setTimeout(resolve, delayMs));
      }
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'content-type': 'application/x-www-form-urlencoded;charset=UTF-8',
          'user-agent': 'RegioDrive-OSM-map-export/1.0'
        },
        body: new URLSearchParams({ data: query }),
        signal: AbortSignal.timeout(240000)
      });
      const body = await response.text();
      if (!response.ok) throw new Error(`HTTP ${response.status}: ${body.slice(0, 300)}`);
      let parsed;
      try {
        parsed = JSON.parse(body);
      } catch {
        throw new Error(`Expected JSON but received: ${body.slice(0, 180)}`);
      }
      if (!Array.isArray(parsed.elements)) throw new Error('Overpass response has no elements array');
      osm = parsed;
      break;
    } catch (error) {
      lastError = error;
      console.warn(`Endpoint attempt ${attempt + 1}/4 failed: ${endpoint} — ${error.message}`);
    }
  }
  if (osm) break;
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
  if (el.type === 'relation' && tags.type === 'route' && ['bus', 'trolleybus', 'tram'].includes(tags.route)) {
    for (const member of el.members ?? []) {
      if (member.type !== 'way' || !Array.isArray(member.geometry) || member.geometry.length < 2) continue;
      const coordinates = member.geometry.map(p => [p.lon, p.lat]);
      features.push({
        type: 'Feature',
        id: `osm-route-${el.id}-way-${member.ref}`,
        properties: {
          ...member.tags, osm_type: 'relation_member', osm_id: member.ref,
          route_id: el.id, route: tags.route,
          route_name: tags.name || tags.ref || `Route ${el.id}`,
          route_ref: tags.ref || '', network: tags.network || '',
          operator: tags.operator || '', public_transport: 'route'
        },
        geometry: { type: 'LineString', coordinates }
      });
    }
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
    note: 'Ways, tagged points, and member geometries of bus, trolleybus, and tram route relations. Multipolygon relations are not included.'
  },
  features
};

if (!features.length) throw new Error('Overpass returned no usable features; refusing to write an empty map.');
await mkdir('osm', { recursive: true });
await writeFile('osm/region.geojson', JSON.stringify(geojson));
console.log(`Created osm/region.geojson: ${features.length} features.`);
