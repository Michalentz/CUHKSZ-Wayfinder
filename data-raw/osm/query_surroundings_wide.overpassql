[out:json][timeout:180];
(
  way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link)$"](22.6640,114.1740,22.7180,114.2340);
  way["natural"="water"](22.6640,114.1740,22.7180,114.2340);
  rel["natural"="water"](22.6640,114.1740,22.7180,114.2340);
  way["waterway"~"^(river|canal|stream|riverbank)$"](22.6640,114.1740,22.7180,114.2340);
  rel["waterway"="riverbank"](22.6640,114.1740,22.7180,114.2340);
  way["landuse"](22.6640,114.1740,22.7180,114.2340);
  rel["landuse"](22.6640,114.1740,22.7180,114.2340);
  way["natural"~"^(wood|scrub|grassland)$"](22.6640,114.1740,22.7180,114.2340);
  rel["natural"~"^(wood|scrub|grassland)$"](22.6640,114.1740,22.7180,114.2340);
  way["leisure"~"^(park|golf_course)$"](22.6640,114.1740,22.7180,114.2340);
);
out geom;
