'use strict';

/**
 * Lightweight client-side selector for preprocessed OSM region data.
 * It deliberately does no rendering and performs no network request itself.
 * The game can request only the visible tile keys and pass the returned
 * features to its existing WebGL mesh builder.
 */
const TILE_SIZE = 256;

function tileRange(bounds, tileSize = TILE_SIZE) {
  if (!bounds || ![bounds.minX, bounds.minZ, bounds.maxX, bounds.maxZ].every(Number.isFinite) ||
      bounds.minX > bounds.maxX || bounds.minZ > bounds.maxZ ||
      !Number.isFinite(tileSize) || tileSize <= 0) return [];
  const x0 = Math.floor(bounds.minX / tileSize);
  const x1 = Math.floor(bounds.maxX / tileSize);
  const z0 = Math.floor(bounds.minZ / tileSize);
  const z1 = Math.floor(bounds.maxZ / tileSize);
  const keys = [];
  for (let x = x0; x <= x1; x++) {
    for (let z = z0; z <= z1; z++) keys.push(x + ',' + z);
  }
  return keys;
}

function intersects(a, b) {
  return a[0] <= b.maxX && a[2] >= b.minX &&
         a[1] <= b.maxZ && a[3] >= b.minZ;
}

function detailLevel(kind, distance) {
  if (!Number.isFinite(distance) || distance < 0) return 'hidden';
  if (kind === 'building') {
    if (distance > 1800) return 'hidden';
    if (distance > 850) return 'footprint';
    if (distance > 350) return 'simple';
    return 'full';
  }
  if (kind === 'road' || kind === 'rail') return distance > 2600 ? 'hidden' : 'full';
  return distance > 900 ? 'hidden' : distance > 350 ? 'simple' : 'full';
}

function selectVisible(region, bounds, center, options = {}) {
  if (!region || region.schema !== 1 || !region.tiles || !Array.isArray(region.features)) return [];
  const tileSize = Number.isFinite(region.tileSize) && region.tileSize > 0 ? region.tileSize : TILE_SIZE;
  const byId = new Map(region.features.map(feature => [feature.id, feature]));
  const seen = new Set();
  const out = [];
  const candidates = Array.isArray(region.global) ? region.global : [];
  for (const key of tileRange(bounds, tileSize)) {
    const ids = region.tiles[key];
    if (!Array.isArray(ids)) continue;
    for (const id of ids) {
      if (seen.has(id)) continue;
      seen.add(id);
      const feature = byId.get(id);
      if (!feature || !Array.isArray(feature.bbox) || !intersects(feature.bbox, bounds)) continue;
      const x = (feature.bbox[0] + feature.bbox[2]) / 2;
      const z = (feature.bbox[1] + feature.bbox[3]) / 2;
      const distance = center && Number.isFinite(center.x) && Number.isFinite(center.z)
        ? Math.hypot(x - center.x, z - center.z) : 0;
      const lod = detailLevel(feature.kind, distance);
      if (lod !== 'hidden') out.push({ feature, lod });
    }
  }
  for (const id of candidates) {
    if (seen.has(id)) continue;
    seen.add(id);
    const feature = byId.get(id);
    if (!feature || !Array.isArray(feature.bbox) || !intersects(feature.bbox, bounds)) continue;
    const x = (feature.bbox[0] + feature.bbox[2]) / 2;
    const z = (feature.bbox[1] + feature.bbox[3]) / 2;
    const distance = center && Number.isFinite(center.x) && Number.isFinite(center.z)
      ? Math.hypot(x - center.x, z - center.z) : 0;
    const lod = detailLevel(feature.kind, distance);
    if (lod !== 'hidden') out.push({ feature, lod });
  }
  return out;
}

module.exports = { TILE_SIZE, tileRange, detailLevel, selectVisible };
