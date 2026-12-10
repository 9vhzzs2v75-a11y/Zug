'use strict';
const assert = require('node:assert/strict');
const { tileRange, detailLevel, selectVisible } = require('./runtime');

assert.deepEqual(tileRange({ minX: -1, minZ: -1, maxX: 1, maxZ: 1 }), ['-1,-1','-1,0','0,-1','0,0']);
assert.equal(detailLevel('building', 120), 'full');
assert.equal(detailLevel('building', 500), 'simple');
assert.equal(detailLevel('building', 1200), 'footprint');
assert.equal(detailLevel('building', 2000), 'hidden');

const road = { id: 'r1', kind: 'road', bbox: [0,0,20,20], geometry: 'line', coords: [[0,0],[20,20]] };
const large = { id: 'b1', kind: 'building', bbox: [250,0,800,400], geometry: 'polygon', coords: [] };
const region = { schema: 1, tileSize: 256, features: [road, large], tiles: { '0,0': ['r1'] }, global: ['b1'] };
const visible = selectVisible(region, { minX: -10, minZ: -10, maxX: 100, maxZ: 100 }, { x: 5, z: 5 });
assert.equal(visible.length, 1);
assert.equal(visible[0].feature.id, 'r1');
assert.equal(selectVisible(region, { minX: 700, minZ: 300, maxX: 900, maxZ: 500 }, { x: 750, z: 350 })[0].feature.id, 'b1');
process.stdout.write('OSM runtime tests passed.\\n');
