import { readFile, writeFile } from 'node:fs/promises';
import { convertFeatureCollection } from './geo-adapter.mjs';
const source = JSON.parse(await readFile('osm/region.geojson', 'utf8'));
const result = convertFeatureCollection(source);
await writeFile('osm/region.local.json', JSON.stringify(result));
console.log(`Created osm/region.local.json: ${result.featureCount} projected features.`);
