# OSM-Regionen für RegioDrive

Dieses Verzeichnis enthält den Offline-Vorverarbeitungsschritt für OpenStreetMap-Daten.

## Warum offline?

Die Karte ist statisch. Sie soll einmal pro Region und Datenversion vorbereitet und anschließend lokal geladen/gecached werden. Overpass-Abfragen während der Fahrt oder pro Multiplayer-Update wären langsam, fehleranfällig und unnötige Netzlast.

## Konvertierung

1. Einen begrenzten OSM-Ausschnitt als Overpass-JSON exportieren (Nodes und Ways müssen enthalten sein).
2. Den Mittelpunkt des Ausschnitts als lokale Koordinatenursprungswerte verwenden.
3. Konvertieren:

```bash
node osm/convert.js ausschnitt.json region.json 47.70 9.58
```

Die Ausgabe enthält Straßen, Bahnlinien, Gebäudeumrisse sowie ausgewählte Flächen-/Wasser-/Freizeit-/Versorgungsobjekte. Koordinaten sind lokale Meterwerte. Die Geometrie wird in 256-m-Kacheln indiziert; Kachelverweise dürfen an Grenzen mehrfach vorkommen, die Geometrie selbst liegt nur einmal vor.

## Integration in die Spielwelt

Der Konverter ist bewusst noch nicht in den Renderer eingehängt. Vor dem Render-Adapter müssen die vorhandenen Weltkoordinaten und die Routenausrichtung exakt abgeglichen werden. Erst dann werden Features in die vorhandenen WebGL-Meshes übersetzt. So bleibt die bestehende Engine erhalten und es entsteht kein zweites, konkurrierendes Kartensystem.

Performance-Regeln:
- nur sichtbare/nahe Kacheln aktivieren;
- statische Geodaten getrennt von Fahrzeug-/Spielerzuständen halten;
- Regionsversion/Hash synchronisieren, nicht die Geometrie pro Tick;
- entfernte Gebäude vereinfachen (LOD) und Geometrie cullen;
- Datenmenge und Ladezeit pro Region begrenzen.

## Lizenz und Datenquellen

OpenStreetMap-Daten stehen unter der Open Database License (ODbL). Bei Veröffentlichung und Weitergabe müssen die Lizenzbedingungen und die Attribution `© OpenStreetMap contributors` eingehalten werden. Das Höhenmodell muss separat aus einer geeigneten Höhenquelle stammen; OSM ist kein flächendeckendes digitales Geländemodell.


## Tests

Mit Node.js 18 oder neuer im Projektverzeichnis ausführen:

```bash
npm test
```

Die Tests prüfen Projektion/Feature-Erkennung, Tile-Index, Auswahl sichtbarer Features und Gebäude-LOD.

## Aktueller Integrationsstatus

Der Konverter und der Tile-/LOD-Selektor sind als isolierte Module vorhanden. Sie sind noch nicht mit `buildWorld()` oder `build3D()` verdrahtet. Das ist absichtlich getrennt: Die bestehende Spielwelt nutzt eine routenorientierte lokale Koordinatenbasis und eigene Mesh-Batches. Vor dem Render-Adapter müssen die OSM-Koordinaten eindeutig auf diese Weltbasis abgebildet und gegen bestehende Gleise, Straßen und Stationen getestet werden. Ein ungeprüftes Einhängen würde doppelte Straßen oder massive Geometrie-/Speicherlast riskieren.
