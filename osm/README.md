# RegioDrive — real-world map source

This branch is the development base for replacing the current procedural route scenery with a geographically grounded map of the Lake Constance / Upper Swabia corridor.

## Area

Bounding box: south 47.55, west 9.30, north 47.90, east 9.75. It covers Friedrichshafen, Meckenbeuren, Ravensburg, Tettnang, Markdorf and nearby places.

## Generate the OSM source file

Requirements: Node.js 18 or newer. No npm dependencies.

```sh
node osm/fetch-region.mjs
```

This creates `osm/region.geojson` from public Overpass API data. The extract includes road and rail ways, building footprints, land use, selected natural areas, waterways, railway stations/halts and bus-stop nodes. The first exporter does not yet include multipolygon relations; those need a relation-aware follow-up before claiming complete building coverage.

## Game integration plan

The GeoJSON is source geometry, not yet a playable world. Integration work must:
1. project WGS84 longitude/latitude to the game's local X/Z coordinate system;
2. build drivable road surfaces and rail track meshes from OSM ways;
3. convert the road/rail graph into navigable paths and junction connectivity;
4. place existing game building/tree/decor models using real footprints and land-use context;
5. map existing stops, stations, traffic lights, signals, crossings and route logic to the new graph;
6. preserve vehicle physics, economy, multiplayer and saves.

The current game creates its world procedurally per route. Replacing it safely requires adapting the world builder and route/path logic, not simply displaying a Leaflet map.

## Attribution and licence

Map data © OpenStreetMap contributors, available under the Open Database License (ODbL) 1.0. Preserve visible attribution in the game and comply with ODbL when distributing a derived database. See https://www.openstreetmap.org/copyright.


## Local game coordinates

After the Overpass export, run:

```sh
node osm/build-local-map.mjs
node --test osm/geo-adapter.test.mjs
```

This creates `osm/region.local.json`. Coordinates are projected to local metres around
longitude 9.525 / latitude 47.725 (roughly the centre of the Friedrichshafen–Ravensburg
area): X points east and Z points south, matching the game's horizontal world axes.
Original OSM tags and feature IDs are retained. The adapter is a data-preparation step;
the playable 3D renderer still needs to consume these features and create the corresponding
track, road, terrain, building and vegetation meshes. The first export does not include
multipolygon relations, so some complex building/land-use outlines may be absent.


## Rail network graph

The export pipeline also runs `node osm/build-rail-network.mjs` after the coordinate adapter. It extracts operational rail, light-rail, tram, and narrow-gauge ways into a connected graph in local metre coordinates. Rail features marked abandoned, disused, razed, proposed, or construction are excluded. Named stop nodes are retained separately. The workflow compresses `osm/rail-network.json` into the `regio-drive-osm-map` artifact.

This graph is a routing/geometry input for the next integration stage; it does not yet replace the game's authored route definitions or render a playable real-world railway by itself.


## Freight and cargo operations

The rail graph also retains freight-capable railway segments and dedicated freight infrastructure such as yards, sidings, spurs, industrial tracks, loading tracks and service tracks. Industrial land-use polygons, warehouses and mapped freight terminals are exported as cargo-site candidates. The scene builder exposes these as separate `cargoTracks` and `cargoSites` primitives so freight operations can be rendered and routed separately from passenger stops. OSM coverage varies: private sidings and operational usage may be incomplete or tagged inconsistently, so these features must be checked against the real railway network before they are used for dispatch or simulation.
