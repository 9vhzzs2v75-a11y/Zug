// Extract the real rail corridor Friedrichshafen Stadt–Meckenbeuren–Ravensburg.
// Input is the graph emitted by build-rail-network.mjs. Output is a compact ordered route.
import fs from 'node:fs';

const input = process.argv[2] || 'osm/rail-network.json';
const output = process.argv[3] || 'osm/playable-route.json';
const graph = JSON.parse(fs.readFileSync(input, 'utf8'));
if (graph?.type !== 'RegioDriveRailNetwork' || !Array.isArray(graph.nodes) || !Array.isArray(graph.edges)) {
  throw new TypeError('Expected RegioDriveRailNetwork input.');
}
const nodes = new Map(graph.nodes.map(n => [n.id, n]));
const adjacency = new Map(graph.nodes.map(n => [n.id, []]));
for (const edge of graph.edges) {
  const a = nodes.get(edge.a), b = nodes.get(edge.b);
  if (!a || !b) continue;
  const weight = Math.hypot(a.x - b.x, a.z - b.z);
  adjacency.get(edge.a).push({ id: edge.b, weight, edge });
  adjacency.get(edge.b).push({ id: edge.a, weight, edge });
}
function nearestNode(station) {
  let best = null, distance = Infinity;
  for (const n of graph.nodes) {
    const d = Math.hypot(n.x - station.x, n.z - station.z);
    if (d < distance) { distance = d; best = n; }
  }
  if (!best || distance > 250) throw new Error(`No rail node near station: ${station.name}`);
  return { node: best, snapDistance: distance };
}
function shortestPath(startId, endId) {
  const dist = new Map([[startId, 0]]), prev = new Map(), pending = new Set(nodes.keys());
  while (pending.size) {
    let current = null, best = Infinity;
    for (const id of pending) {
      const d = dist.get(id) ?? Infinity;
      if (d < best) { best = d; current = id; }
    }
    if (current === null || best === Infinity) break;
    pending.delete(current);
    if (current === endId) break;
    for (const next of adjacency.get(current) || []) {
      if (!pending.has(next.id)) continue;
      const candidate = best + next.weight;
      if (candidate < (dist.get(next.id) ?? Infinity)) {
        dist.set(next.id, candidate);
        prev.set(next.id, { id: current, edge: next.edge });
      }
    }
  }
  if (!dist.has(endId)) throw new Error('No connected rail route between selected stations.');
  const ids = [endId], edges = [];
  let cursor = endId;
  while (cursor !== startId) {
    const step = prev.get(cursor);
    if (!step) throw new Error('Could not reconstruct rail route.');
    edges.push(step.edge); cursor = step.id; ids.push(cursor);
  }
  ids.reverse(); edges.reverse();
  return { ids, edges, length: dist.get(endId) };
}
const stationByName = name => graph.stations.find(s => s.name === name && ['station','halt'].includes(s.railway));
const names = ['Friedrichshafen Stadt', 'Meckenbeuren', 'Ravensburg'];
const stations = names.map(name => {
  const s = stationByName(name);
  if (!s) throw new Error(`Required rail station missing: ${name}`);
  return s;
});
const snapped = stations.map(nearestNode);
const route = shortestPath(snapped[0].node.id, snapped[2].node.id);
const orderedStops = snapped.map((s, index) => {
  let best = { distance: Infinity, index: 0 };
  route.ids.forEach((id, i) => {
    const n = nodes.get(id), d = Math.hypot(n.x - s.node.x, n.z - s.node.z);
    if (d < best.distance) best = { distance: d, index: i };
  });
  return { name: names[index], routeIndex: best.index, snapDistance: s.snapDistance };
});
if (!(orderedStops[0].routeIndex < orderedStops[1].routeIndex && orderedStops[1].routeIndex < orderedStops[2].routeIndex)) {
  throw new Error('Meckenbeuren is not ordered between Friedrichshafen and Ravensburg on the selected rail path.');
}
const points = route.ids.map(id => {
  const n = nodes.get(id); return { x: n.x, z: n.z };
});
const cumulative = [0];
for (let i = 1; i < points.length; i++) cumulative.push(cumulative[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z));
const result = {
  type: 'RegioDrivePlayableRailRoute', version: 1,
  source: '© OpenStreetMap contributors',
  coordinateSystem: graph.coordinateSystem,
  stations: orderedStops.map(s => ({ ...s, distance: cumulative[s.routeIndex] })),
  lengthMetres: route.length,
  points,
  cumulativeDistance: cumulative,
  edgeIds: route.edges.map(e => e.id)
};
fs.writeFileSync(output, JSON.stringify(result));
console.log(`Wrote ${output}: ${points.length} points, ${(route.length / 1000).toFixed(2)} km, 3 stations.`);
