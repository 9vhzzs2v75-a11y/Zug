import fs from 'node:fs';

const input = process.argv[2] || 'osm/region.local.json';
const output = process.argv[3] || 'osm/rail-network.json';
const map = JSON.parse(fs.readFileSync(input, 'utf8'));

const RAIL_TYPES = new Set(['rail', 'light_rail', 'tram', 'narrow_gauge', 'subway', 'yard', 'siding', 'spur', 'industrial', 'loading_track', 'service']);
const FREIGHT_TRACK_TYPES = new Set(['rail', 'yard', 'siding', 'spur', 'industrial', 'loading_track', 'service']);
const FREIGHT_EXCLUDED = new Set(['abandoned', 'razed', 'disused', 'construction', 'proposed']);
const excluded = new Set(['abandoned', 'razed', 'disused', 'construction', 'proposed']);
const keyOf = ([x, z]) => `${Math.round(x * 2) / 2},${Math.round(z * 2) / 2}`;
const nodes = new Map();
const edges = [];
const stations = [];
const freightEdges = [];
const freightFacilities = [];

function nodeFor(point) {
  const key = keyOf(point);
  let node = nodes.get(key);
  if (!node) {
    node = { id: key, x: point[0], z: point[1], edges: [] };
    nodes.set(key, node);
  }
  return node;
}

for (const feature of map.features || []) {
  const p = feature.properties || {};
  if ((p.landuse === 'industrial' || p.industrial || p.amenity === 'freight_terminal' || p.railway === 'freight_terminal' || p.building === 'warehouse')) {
    const rings = feature.geometry.type === 'Polygon' ? feature.geometry.coordinates : feature.geometry.type === 'MultiPolygon' ? feature.geometry.coordinates.flat() : [];
    if (rings[0]?.length) freightFacilities.push({ id: feature.id, kind: p.amenity === 'freight_terminal' || p.railway === 'freight_terminal' ? 'terminal' : p.building === 'warehouse' ? 'warehouse' : 'industrial', name: p.name || '', footprint: rings[0] });
  }
  if (feature.kind === 'stop') {
    const name = p.name || p['name:de'] || '';
    if (name) stations.push({ name, x: feature.geometry.coordinates[0], z: feature.geometry.coordinates[1], railway: p.railway || '', public_transport: p.public_transport || '' });
    continue;
  }
  if (feature.kind !== 'rail' || !RAIL_TYPES.has(p.railway) || excluded.has(p.service) || excluded.has(p.disused) || excluded.has(p.lifecycle)) continue;
  const lines = feature.geometry.type === 'LineString' ? [feature.geometry.coordinates] :
    feature.geometry.type === 'MultiLineString' ? feature.geometry.coordinates : [];
  for (const line of lines) {
    if (!Array.isArray(line) || line.length < 2) continue;
    for (let i = 1; i < line.length; i++) {
      const a = nodeFor(line[i - 1]);
      const b = nodeFor(line[i]);
      if (a.id === b.id) continue;
      const edge = {
        id: `${feature.id || p.osm_id || 'way'}:${i - 1}`,
        a: a.id, b: b.id,
        osm_id: p.osm_id ?? null,
        name: p.name || '',
        ref: p.ref || '',
        railway: p.railway,
        usage: p.usage || '',
        electrified: p.electrified || '',
        maxspeed: p.maxspeed || ''
      };
      const index = edges.push(edge) - 1;
      a.edges.push(index);
      b.edges.push(index);
    }
  }
}

const visited = new Set();
const components = [];
for (const node of nodes.values()) {
  if (visited.has(node.id) || node.edges.length === 0) continue;
  const stack = [node.id];
  const componentNodes = [];
  const componentEdges = new Set();
  visited.add(node.id);
  while (stack.length) {
    const id = stack.pop();
    const current = nodes.get(id);
    componentNodes.push(id);
    for (const edgeIndex of current.edges) {
      componentEdges.add(edgeIndex);
      const edge = edges[edgeIndex];
      const other = edge.a === id ? edge.b : edge.a;
      if (!visited.has(other)) {
        visited.add(other);
        stack.push(other);
      }
    }
  }
  components.push({ nodeCount: componentNodes.length, edgeCount: componentEdges.size, nodeIds: componentNodes, edgeIds: [...componentEdges] });
}
components.sort((a, b) => b.edgeCount - a.edgeCount);

const result = {
  type: 'RegioDriveRailNetwork',
  version: 1,
  origin: map.origin,
  coordinateSystem: 'local-metre-x-east-z-south',
  summary: { nodes: nodes.size, edges: edges.length, components: components.length, stations: stations.length, freightEdges: freightEdges.length, freightFacilities: freightFacilities.length },
  nodes: [...nodes.values()].map(({ id, x, z }) => ({ id, x, z })),
  edges,
  stations,
  components
};
fs.writeFileSync(output, JSON.stringify(result));
console.log(`Wrote ${output}: ${result.summary.nodes} nodes, ${result.summary.edges} rail segments, ${result.summary.components} components, ${result.summary.stations} named stops`);
