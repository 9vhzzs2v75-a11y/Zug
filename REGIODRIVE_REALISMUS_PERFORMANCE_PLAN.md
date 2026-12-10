# RegioDrive – Realismus- und Performance-Konzept

**Projekt:** RegioDrive (Repository: Zug)  
**Arbeitsbranch:** `feature/osm-realism`  
**Ausgangsbasis:** bestehende Version 1.10.4 Beta  
**Leitlinie:** Bestehenden Stil und die vorhandene Spielmechanik erhalten; Realismus schrittweise ergänzen.

## 1. Zielbild

Die Städte und Verkehrswege sollen überall glaubwürdiger werden – nicht nur in Meckenbeuren. Reale Geografie aus OpenStreetMap (OSM) soll als Grundlage dienen und in die vorhandene 3D-Spielwelt übersetzt werden. Das Ergebnis soll weiterhin wie RegioDrive aussehen und sich wie das bestehende Spiel bedienen.

## 2. Umfang

- Straßenverläufe und Straßenanschlüsse plausibel abbilden; keine Straßen, die unlogisch in Bahnhöfen oder Gebäuden enden.
- Bahnstrecken, Gleise, Bahnhöfe und Brücken räumlich konsistent verbinden.
- Gebäude, Geschäfte, Gehwege, Gärten und Grünflächen passend zur Umgebung platzieren.
- Geländeübergänge verbessern, damit Hügel nicht sichtbar durch Gebäude schneiden.
- Optionale Ergänzungen wie Flughafen/Startbahn und realistischere Fahrzeugneigung in Kurven erst nach dem Geografie-Grundsystem prüfen.
- Personalverwaltung: eindeutige, nicht doppelte Mitarbeiternamen.

## 3. Performance-Grundsätze

1. **Gebietskacheln statt Gesamtkarte:** Geodaten in begrenzten Regionen laden und nur benötigte Bereiche aktiv halten.
2. **Statische Daten getrennt von Live-Spielzustand:** Straßen, Gebäude und Gelände werden versioniert geladen/gecached; Spieler, Fahrzeuge und aktuelle Aktionen bleiben dynamische Multiplayer-Daten.
3. **Räumliches Filtern:** Nur Objekte in Sicht- bzw. Spielnähe zeichnen; geeignete räumliche Indizes und Begrenzungsboxen verwenden.
4. **Level of Detail:** Entfernte Gebäude und Dekoration vereinfachen oder ausblenden.
5. **Keine Kartensynchronisation pro Frame:** Multiplayer teilt eine identische Datenversion bzw. Regionskennung; nicht die komplette Karte in jedem Update übertragen.
6. **Messbar optimieren:** Bildrate, Ladezeit, Speicherverbrauch und Netzwerklast vor/nach jeder Stufe vergleichen.

## 4. Multiplayer und Daten

- Alle Spieler einer Sitzung müssen dieselbe Karten-/Regionsversion verwenden.
- Statische Geodaten möglichst lokal cachen und über Versionskennung/Hash validieren.
- Bestehende Synchronisierung von Spielern und Fahrzeugen nicht durch große OSM-Payloads belasten.
- OSM-Daten korrekt attribuieren und Lizenzbedingungen (ODbL) beachten.
- Höhenmodell/Relief separat prüfen: OSM allein liefert kein flächendeckendes digitales Geländemodell.

## 5. Vorgehensplan

### Phase A – Bestandsaufnahme
- Vorhandene WebGL-3D-Engine, Weltkoordinaten, Straßen-/Streckenmodell, Objektaufbau und Multiplayer-Nachrichten nachvollziehen.
- Datenquellen und aktuelle Performance-Baseline dokumentieren.
- Keine bestehende Funktion entfernen oder großflächig umbauen.

### Phase B – Kleiner Pilot
- Ein klar begrenztes Testgebiet um Meckenbeuren verwenden.
- OSM-Straßen, Bahnlinien, Gebäudeumrisse und relevante Flächen zunächst als getrennte, normalisierte Geodaten einlesen.
- Eine Übersetzung in die bestehende Weltkoordinaten- und Darstellungslogik prototypisch testen.
- Bestehende Welt als Fallback erhalten.

### Phase C – Geometrie und Details
- Straßen-/Gleisanschlüsse, Brücken und Bahnhofsbereiche korrigieren.
- Gebäude, Gehwege, Gärten, Geschäfte und Geländeübergänge ergänzen.
- Erst nach stabiler Geografie weitere Effekte und Sonderobjekte hinzufügen.

### Phase D – Skalierung und Multiplayer
- Weitere Regionen schrittweise ergänzen.
- Caching, Kachelgrenzen, LOD und Netzwerksynchronisierung unter Mehrspielerlast testen.

## 6. Schutzregeln

- Änderungen ausschließlich auf `feature/osm-realism`; `main` bleibt unangetastet.
- Keine Komplett-Neuentwicklung der Engine.
- Vor Eingriffen in große Bestandsdateien die betroffenen Funktionen und Datenflüsse vollständig prüfen.
- Kleine, überprüfbare Commits; nach jedem Schritt Syntax- und Funktionstests.
- Bestehende Fahrzeuge, Linien, Spielstände, Bedienung und Multiplayer-Funktionen erhalten.

## 7. Erste technische Beobachtung

Die aktuelle Hauptdatei enthält bereits eine eigene WebGL-3D-Engine und eine vorhandene Multiplayer-Verbindung. Eine OSM-basierte Kartenpipeline ist in den ersten Stichproben der Datei nicht erkennbar. Vor dem ersten Codeeingriff müssen deshalb Weltaufbau, Geometrieerzeugung, Routenmodell und Synchronisierung gezielt nachverfolgt werden.