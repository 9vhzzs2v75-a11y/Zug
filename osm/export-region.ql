[out:json][timeout:180];
(
  way["highway"](47.60,9.40,47.84,9.70);
  way["railway"](47.60,9.40,47.84,9.70);
  way["building"](47.60,9.40,47.84,9.70);
  node["railway"~"^(station|halt)$"](47.60,9.40,47.84,9.70);
  node["highway"="bus_stop"](47.60,9.40,47.84,9.70);
);
out geom;