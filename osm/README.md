# RegioDrive OSM region export

This folder contains the query and generator for a real OpenStreetMap data extract.

## Area

Bounding box (south, west, north, east): `47.60, 9.40, 47.84, 9.70`. It covers the Friedrichshafen–Meckenbeuren–Ravensburg corridor and its immediate surroundings.

## Included OSM objects

- Road network: `way[highway]`
- Rail network: `way[railway]`
- Building footprints: `way[building]`
- Railway stations and halts: `node[railway=station|halt]`
- Bus stops: `node[highway=bus_stop]`

## Generate the GeoJSON

Requires Node.js 18 or newer. No npm packages are needed.

```sh
node osm/fetch-region.mjs
```

The script queries a public Overpass API instance and writes `osm/region.geojson`. It tries multiple public endpoints if one is unavailable. The generated file is intentionally not committed automatically: inspect its size and contents before adding it to the game repository.

The output is a GeoJSON FeatureCollection. OSM tags and the original OSM type/id are preserved in each feature's properties. Closed building ways are exported as Polygon features; roads and railways as LineStrings; station and bus-stop nodes as Points.

## Attribution and license

Data © OpenStreetMap contributors, available under the Open Database License (ODbL). Keep the attribution in any in-game map or data credits. See https://www.openstreetmap.org/copyright.
