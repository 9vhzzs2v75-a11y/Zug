'use strict';

/**
 * RegioDrive OSM preprocessor.
 *
 * Converts an Overpass-API JSON response into compact, local-metre geometry
 * grouped into spatial tiles. This is an offline build step; the game should
 * load the resulting static data by region/version, never query Overpass in
 * the render loop or synchronize raw OSM payloads through multiplayer.
 *
 * Usage:
 *   node osm/convert.js input-overpass.json output-region.json 47.70 9.58
 */
const fs = require('node:fs');

const TILE_SIZE = 256;
const ROAD = new Set([
  'motorway','trunk','primary','secondary','tertiary',
  'unclassified','residential','living_street','service',
  'pedestrian','track','footway','path','cycleway','steps'
]);
const RAIL = new Set(['rail','light_rail','tram','narrow_gauge','subway']);
const KEEP = new Set(['landuse','natural','waterway','leisure','amenity','shop']);

function project(lat, lon, originLat, originLon) {
  const x = (lon - originLon) * 111320 * Math.cos(originLat * Math.PI / 180);
  const z = -(lat - originLat) * 110540;
  return [Math.round(x * 10) / 10, Math.round(z * 10) / 10];
}

function category(tags) {
  if (tags.highway && ROAD.has(tags.highway)) return 'road';
  if (tags.railway && RAIL.has(tags.railway)) return 'rail';
  if (tags.building && tags.building !== 'no') return 'building';
  for (const k of KEEP) if (tags[k]) return k;
  return null;
}

function convert(input, originLat, originLon) {
  if (!input || !Array.isArray(input.elements)) throw new Error('Ungültige Overpass-JSON-Datei: elements fehlt.');
  if (!Number.isFinite(originLat) || !Number.isFinite(originLon)) throw new Error('Ursprungskoordinaten müssen Zahlen sein.');

  const nodes = new Map();
  for (const e of input.elements) {
    if (e.type === 'node' && Number.isFinite(e.lat) && Number.isFinite(e.lon)) {
      nodes.set(e.id, project(e.lat, e.lon, originLat, originLon));
    }
  }

  const features = [];
  for (const e of input.elements) {
    if (e.type !== 'way' || !e.tags) continue;
    const kind = category(e.tags);
    if (!kind || !Array.isArray(e.nodes)) continue;
    const coords = e.nodes.map(id => nodes.get(id)).filter(Boolean);
    if (coords.length < 2) continue;
    const polygon = kind === 'building' || kind === 'landuse' || kind === 'leisure' ||
      (kind === 'natural' && e.tags.natural !== 'tree');
    if (polygon && coords.length >= 3) {
      const a = coords[0], b = coords[coords.length - 1];
      if (a[0] !== b[0] || a[1] !== b[1]) coords.push([...a]);
    }
    const xs = coords.map(p => p[0]), zs = coords.map(p => p[1]);
    features.push({
      id: 'w' + e.id, kind, tags: e.tags, geometry: polygon ? 'polygon' : 'line',
      coords, bbox: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]
    });
  }

  const tiles = Object.create(null), global = [];
  for (const f of features) {
    const [x0, z0, x1, z1] = f.bbox;
    const tx0 = Math.floor(x0 / TILE_SIZE), tz0 = Math.floor(z0 / TILE_SIZE);
    const tx1 = Math.floor(x1 / TILE_SIZE), tz1 = Math.floor(z1 / TILE_SIZE);
    // Very large ways/polygons go into a small global index instead of
    // exploding the tile map with thousands of duplicate references.
    if ((tx1 - tx0 + 1) * (tz1 - tz0 + 1) > 256) { global.push(f.id); continue; }
    // Duplicate only lightweight tile references. Geometry is stored once.
    for (let tx = tx0; tx <= tx1; tx++) for (let tz = tz0; tz <= tz1; tz++) {
      const key = tx + ',' + tz;
      (tiles[key] ||= []).push(f.id);
    }
  }

  return {
    schema: 1,
    source: '© OpenStreetMap contributors',
    license: 'ODbL-1.0',
    origin: { lat: originLat, lon: originLon },
    projection: 'local-equirectangular-metres',
    tileSize: TILE_SIZE,
    features,
    tiles,
    global,
    counts: features.reduce((a, f) => (a[f.kind] = (a[f.kind] || 0) + 1, a), {})
  };
}

if (require.main === module) {
  const [, , inputPath, outputPath, latText, lonText] = process.argv;
  if (!inputPath || !outputPath || latText == null || lonText == null) {
    process.stderr.write('Aufruf: node osm/convert.js input.json output.json <origin-lat> <origin-lon>\n');
    process.exitCode = 2;
  } else {
    try {
      const data = convert(JSON.parse(fs.readFileSync(inputPath, 'utf8')), Number(latText), Number(lonText));
      fs.writeFileSync(outputPath, JSON.stringify(data));
      process.stdout.write('OSM-Region geschrieben: ' + data.features.length + ' Objekte, ' +
        Object.keys(data.tiles).length + ' Kacheln.\n');
    } catch (err) {
      process.stderr.write(err.message + '\n');
      process.exitCode = 1;
    }
  }
}

module.exports = { convert, TILE_SIZE };
