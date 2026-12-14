import test from 'node:test';
import assert from 'node:assert/strict';
import { convertFeatureCollection, project, ORIGIN } from './geo-adapter.mjs';

test('origin projects to local zero', () => {
  assert.deepEqual(project([ORIGIN.lon, ORIGIN.lat]), [0, -0]);
});
test('east is positive X and north is negative Z', () => {
  const east = project([ORIGIN.lon + 0.001, ORIGIN.lat]);
  const north = project([ORIGIN.lon, ORIGIN.lat + 0.001]);
  assert.ok(east[0] > 0);
  assert.ok(north[1] < 0);
});
test('converts and classifies roads and buildings', () => {
  const result = convertFeatureCollection({ type: 'FeatureCollection', features: [
    { type: 'Feature', id: 'road-1', properties: { highway: 'primary' }, geometry: { type: 'LineString', coordinates: [[9.525,47.725],[9.526,47.725]] } },
    { type: 'Feature', id: 'building-1', properties: { building: 'yes' }, geometry: { type: 'Polygon', coordinates: [[[9.525,47.725],[9.526,47.725],[9.526,47.726],[9.525,47.725]]] } }
  ]});
  assert.equal(result.featureCount, 2);
  assert.equal(result.features[0].kind, 'road');
  assert.equal(result.features[1].kind, 'building');
  assert.ok(result.features[0].geometry.coordinates[1][0] > 0);
});
test('rejects invalid input', () => {
  assert.throws(() => convertFeatureCollection({}), /FeatureCollection/);
});
