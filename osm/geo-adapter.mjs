// Convert the downloaded OSM GeoJSON into compact local metric coordinates.
// Coordinate convention: X=east, Z=south (game-world convention), units=metres.
export const ORIGIN = Object.freeze({ lon: 9.525, lat: 47.725 });
const R = 6378137;
const rad = Math.PI / 180;

export function project([lon, lat], origin = ORIGIN) {
  const x = (lon - origin.lon) * rad * R * Math.cos(origin.lat * rad);
  const z = -(lat - origin.lat) * rad * R;
  return [x, z];
}

function classify(p = {}) {
  if (p.railway === 'station' || p.railway === 'halt' || p.highway === 'bus_stop' || p.public_transport === 'platform' || p.public_transport === 'stop_position') return 'stop';
  if (['bus', 'trolleybus', 'tram'].includes(p.route) && p.route_id) return 'transit';
  if (p.railway) return 'rail';
  if (p.highway) return 'road';
  if (p.building) return 'building';
  if (p.waterway || p.natural === 'water') return 'water';
  if (p.natural === 'wood' || p.landuse === 'forest') return 'forest';
  if (p.landuse || p.natural || p.leisure) return 'land';
  return 'other';
}

function mapGeometry(geometry, origin) {
  if (!geometry) return null;
  const mapLine = line => line.map(point => project(point, origin));
  if (geometry.type === 'Point') return { type: 'Point', coordinates: project(geometry.coordinates, origin) };
  if (geometry.type === 'LineString') return { type: 'LineString', coordinates: mapLine(geometry.coordinates) };
  if (geometry.type === 'MultiLineString') return { type: 'MultiLineString', coordinates: geometry.coordinates.map(mapLine) };
  if (geometry.type === 'Polygon') return { type: 'Polygon', coordinates: geometry.coordinates.map(mapLine) };
  if (geometry.type === 'MultiPolygon') return { type: 'MultiPolygon', coordinates: geometry.coordinates.map(poly => poly.map(mapLine)) };
  return null;
}

export function convertFeatureCollection(input, origin = ORIGIN) {
  if (input?.type !== 'FeatureCollection' || !Array.isArray(input.features)) {
    throw new TypeError('Expected a GeoJSON FeatureCollection.');
  }
  const features = [];
  for (const feature of input.features) {
    const geometry = mapGeometry(feature.geometry, origin);
    if (!geometry) continue;
    const properties = feature.properties ?? {};
    features.push({
      id: feature.id ?? null,
      kind: classify(properties),
      properties,
      geometry
    });
  }
  return {
    type: 'RegioDriveLocalMap',
    version: 1,
    coordinateSystem: 'local-equirectangular-metres; X=east; Z=south',
    origin,
    featureCount: features.length,
    features
  };
}
