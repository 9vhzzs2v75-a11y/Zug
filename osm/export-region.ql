[out:json][timeout:180];
(
  way["highway"](47.55,9.30,47.90,9.75);
  way["railway"](47.55,9.30,47.90,9.75);
  way["building"](47.55,9.30,47.90,9.75);
  way["landuse"](47.55,9.30,47.90,9.75);
  way["natural"~"^(water|wood|scrub|wetland)$"](47.55,9.30,47.90,9.75);
  way["waterway"](47.55,9.30,47.90,9.75);
  node["railway"~"^(station|halt)$"](47.55,9.30,47.90,9.75);
  node["highway"="bus_stop"](47.55,9.30,47.90,9.75);
);
out geom;