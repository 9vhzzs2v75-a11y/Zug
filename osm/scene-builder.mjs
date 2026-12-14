// Build bounded, renderer-neutral scene primitives from the RegioDrive local OSM map.
// Coordinates are metres: X east, Z south. The caller supplies the visible world bounds.
const ROAD_WIDTH = Object.freeze({
  motorway: 12, trunk: 10, primary: 8, secondary: 7, tertiary: 6,
  residential: 5, unclassified: 4.5, service: 3.5, living_street: 3.5,
  track: 2.5, path: 1.8, footway: 1.5, cycleway: 1.8
});

function pointsOf(geometry) {
  if (!geometry) return [];
  if (geometry.type === 'LineString') return [geometry.coordinates];
  if (geometry.type === 'MultiLineString') return geometry.coordinates;
  if (geometry.type === 'Polygon') return geometry.coordinates;
  if (geometry.type === 'MultiPolygon') return geometry.coordinates.flat();
  if (geometry.type === 'Point') return [[geometry.coordinates]];
  return [];
}

function boundsOf(lines) {
  let minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity;
  for (const line of lines) for (const p of line) {
    minX=Math.min(minX,p[0]); maxX=Math.max(maxX,p[0]);
    minZ=Math.min(minZ,p[1]); maxZ=Math.max(maxZ,p[1]);
  }
  return {minX,minZ,maxX,maxZ};
}

function intersects(a,b) {
  return a.maxX>=b.minX && a.minX<=b.maxX && a.maxZ>=b.minZ && a.minZ<=b.maxZ;
}

function simplify(line, tolerance) {
  if (line.length<=2 || tolerance<=0) return line;
  const out=[line[0]];
  let last=line[0];
  for(let i=1;i<line.length-1;i++){
    const p=line[i];
    if(Math.hypot(p[0]-last[0],p[1]-last[1])>=tolerance){out.push(p);last=p;}
  }
  out.push(line[line.length-1]);
  return out;
}

function roadClass(p) {
  const h=p.highway;
  if(!h) return null;
  return ROAD_WIDTH[h] ? h : ['motorway_link','trunk_link','primary_link','secondary_link','tertiary_link'].includes(h) ? h.replace('_link','') : null;
}

export function buildScene(map, view, options={}) {
  if(map?.type!=='RegioDriveLocalMap' || !Array.isArray(map.features)) throw new TypeError('Expected RegioDriveLocalMap.');
  if(!view || !['minX','maxX','minZ','maxZ'].every(k=>Number.isFinite(view[k])) || view.minX>=view.maxX || view.minZ>=view.maxZ) throw new TypeError('Invalid view bounds.');
  const pad=Number.isFinite(options.padding)?Math.max(0,options.padding):80;
  const bounds={minX:view.minX-pad,maxX:view.maxX+pad,minZ:view.minZ-pad,maxZ:view.maxZ+pad};
  const roads=[],rails=[],cargoTracks=[],transitRoutes=[],buildings=[],water=[],forests=[],stops=[],cargoSites=[];
  const maxEach=Number.isInteger(options.maxFeatures)?Math.max(1,options.maxFeatures):12000;
  for(const f of map.features){
    const p=f.properties||{}, g=f.geometry;
    if(!g) continue;
    const lines=pointsOf(g), bb=boundsOf(lines);
    if(!Number.isFinite(bb.minX)||!intersects(bb,bounds)) continue;
    if(f.kind==='road'){
      const cls=roadClass(p); if(!cls||roads.length>=maxEach) continue;
      for(const line of lines) if(line.length>1) roads.push({id:f.id,class:cls,width:ROAD_WIDTH[cls]||4,points:simplify(line,options.roadTolerance??2)});
    } else if(f.kind==='transit' && ['bus','trolleybus','tram'].includes(p.route)){
      for(const line of lines) if(line.length>1) transitRoutes.push({id:f.id,routeId:p.route_id,mode:p.route,name:p.route_name||p.name||'',ref:p.route_ref||'',operator:p.operator||'',network:p.network||'',points:simplify(line,options.transitTolerance??2)});
    } else if(f.kind==='rail' && (p.railway==='rail'||p.railway==='light_rail'||p.railway==='tram')){
      for(const line of lines) if(line.length>1) rails.push({id:f.id,points:simplify(line,options.railTolerance??1)});
    } else if((f.kind==='land'||f.kind==='building') && (p.landuse==='industrial'||p.industrial||p.amenity==='freight_terminal'||p.railway==='freight_terminal'||p.building==='warehouse')) {\n      const ring=lines[0]; if(ring?.length>=4) cargoSites.push({id:f.id,kind:p.amenity==='freight_terminal'||p.railway==='freight_terminal'?'terminal':p.building==='warehouse'?'warehouse':'industrial',name:p.name||'',footprint:simplify(ring,1)});\n    } else if(f.kind==='building' && buildings.length<maxEach){
      const ring=lines[0]; if(ring?.length>=4) buildings.push({id:f.id,kind:p.building||'yes',name:p.name||'',footprint:simplify(ring,options.buildingTolerance??0.7)});
    } else if(f.kind==='water' && water.length<maxEach){
      for(const line of lines) if(line.length>=3) water.push({id:f.id,area:g.type.includes('Polygon'),points:simplify(line,1)});
    } else if(f.kind==='forest' && forests.length<maxEach){
      for(const line of lines) if(line.length>=3) forests.push({id:f.id,points:simplify(line,2)});
    } else if(f.kind==='stop' && g.type==='Point'){
      stops.push({id:f.id,name:p.name||'',x:g.coordinates[0],z:g.coordinates[1],type:p.railway?'rail':'bus'});
    }
  }
  return {bounds,counts:{roads:roads.length,rails:rails.length,cargoTracks:cargoTracks.length,cargoSites:cargoSites.length,transitRoutes:transitRoutes.length,buildings:buildings.length,water:water.length,forests:forests.length,stops:stops.length},roads,rails,cargoTracks,cargoSites,transitRoutes,buildings,water,forests,stops};
}
