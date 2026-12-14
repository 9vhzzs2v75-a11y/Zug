import test from 'node:test';
import assert from 'node:assert/strict';
import {buildScene} from './scene-builder.mjs';

const map={type:'RegioDriveLocalMap',features:[
 {id:'r1',kind:'road',properties:{highway:'residential'},geometry:{type:'LineString',coordinates:[[0,0],[10,0],[20,0]]}},
 {id:'r2',kind:'road',properties:{highway:'footway'},geometry:{type:'LineString',coordinates:[[500,500],[510,500]]}},
 {id:'t1',kind:'rail',properties:{railway:'rail'},geometry:{type:'LineString',coordinates:[[0,5],[20,5]]}},\n {id:'cargo-1',kind:'rail',properties:{railway:'siding',service:'yard'},geometry:{type:'LineString',coordinates:[[0,10],[20,10]]}},\n {id:'freight-yard',kind:'land',properties:{landuse:'industrial',name:'Güterbahnhof'},geometry:{type:'Polygon',coordinates:[[[5,12],[15,12],[15,18],[5,18],[5,12]]]}},
 {id:'bus-1',kind:'transit',properties:{route:'bus',route_id:'42',route_name:'Linie 1',operator:'Stadtverkehr'},geometry:{type:'LineString',coordinates:[[0,8],[20,8]]}},
 {id:'b1',kind:'building',properties:{building:'house',name:'Haus'},geometry:{type:'Polygon',coordinates:[[[1,1],[4,1],[4,4],[1,4],[1,1]]]}},
 {id:'s1',kind:'stop',properties:{highway:'bus_stop',name:'Markt'},geometry:{type:'Point',coordinates:[2,2]}}
]};
test('builds visible road, rail, bus route, building and stop primitives',()=>{
 const s=buildScene(map,{minX:-10,maxX:30,minZ:-10,maxZ:30});
 assert.equal(s.counts.roads,1); assert.equal(s.counts.rails,1);
 assert.equal(s.counts.buildings,1); assert.equal(s.counts.stops,1);
 assert.equal(s.counts.transitRoutes,1); assert.equal(s.transitRoutes[0].mode,'bus');\n assert.equal(s.counts.cargoTracks,1); assert.equal(s.cargoTracks[0].railway,'siding');\n assert.equal(s.counts.cargoSites,1); assert.equal(s.cargoSites[0].kind,'industrial');
 assert.equal(s.transitRoutes[0].name,'Linie 1');
 assert.equal(s.roads[0].width,5); assert.equal(s.stops[0].name,'Markt');
});
test('rejects invalid view bounds',()=>{
 assert.throws(()=>buildScene(map,{minX:1,maxX:1,minZ:0,maxZ:1}),/Invalid view/);
});
