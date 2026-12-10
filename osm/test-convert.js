'use strict';
const assert = require('node:assert/strict');
const { convert, TILE_SIZE } = require('./convert');

const sample = { elements: [
  { type: 'node', id: 1, lat: 47.7, lon: 9.58 },
  { type: 'node', id: 2, lat: 47.701, lon: 9.581 },
  { type: 'node', id: 3, lat: 47.702, lon: 9.582 },
  { type: 'way', id: 10, nodes: [1, 2], tags: { highway: 'residential', name: 'Teststraße' } },
  { type: 'way', id: 11, nodes: [1, 2, 3], tags: { building: 'yes' } },
  { type: 'way', id: 12, nodes: [1, 2], tags: { highway: 'construction' } }
] };

const result = convert(sample, 47.7, 9.58);
assert.equal(result.schema, 1);
assert.equal(result.tileSize, TILE_SIZE);
assert.equal(result.features.length, 2);
assert.equal(result.counts.road, 1);
assert.equal(result.counts.building, 1);
assert.equal(result.features[0].id, 'w10');
assert.equal(result.features[0].geometry, 'line');
assert.equal(result.features[1].geometry, 'polygon');
assert.ok(Object.keys(result.tiles).length >= 1);
assert.equal(result.source, '© OpenStreetMap contributors');
process.stdout.write('OSM converter tests passed.\\n');
