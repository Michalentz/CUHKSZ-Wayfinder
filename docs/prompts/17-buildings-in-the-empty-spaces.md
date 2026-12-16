# Prompt 17: buildings in the empty spaces (2026-12-07)

The owner wrote (verbatim):

> Please generate the buildings in the empty spaces based of the information from the internet. Make sure the terrain, high, and details are throughly accurate. Ask questions before proceeding

## The AI's questions and the owner's answers

The AI asked four questions before starting. They are quoted as asked, with the option the owner chose.

1. "Which empty spaces should get buildings? (Right now only campus buildings from OpenStreetMap are drawn; the project rule says no off-campus buildings, which I'd change if you pick an off-campus option.)"
   Options: "Around the campus", "Inside the campus only", "Both" ("Missing campus buildings plus the real buildings round the campus.").
   **Owner: "Both"**
2. "Which sources may I use for the buildings and their heights? Honest limit: OpenStreetMap has heights for very few buildings here (2 of 87 on campus have a height, 34 have a floor count), so most heights must be estimated from floor counts or building type. Commercial maps (Baidu, Amap) can't be used: their licences forbid it."
   Options: "Open data + estimates (Recommended)" ("OpenStreetMap footprints, plus open machine-mapped footprints (e.g. Overture/Microsoft) where OSM has gaps. Heights from tags or floors × 3.2 m; otherwise estimated by type and recorded as estimates."), "OpenStreetMap only", "Also trace from photos/maps".
   **Owner: "Open data + estimates (Recommended)"**
3. "How detailed should the new buildings look? (More detail costs frame rate on phones, especially with thousands of buildings off campus.)"
   Options: "Simple, muted blocks (Recommended)" ("Pale blocks with flat roofs, fading into the haze, so the campus stays the focus and phones stay fast. Campus additions get the full campus style."), "Full campus style everywhere", "Landmarks detailed, rest simple".
   **Owner: "Simple, muted blocks (Recommended)"**
4. "For accurate terrain and heights: the hills away from the campus are currently drawn up to 2.4× taller (your 'visible mountain' request). Real-height buildings on stretched hills would look wrong. What should I do?"
   Options: "True heights near buildings (Recommended)" ("Keep the taller mountain where there are no buildings, but use the real, measured ground (SRTM 30 m, the best free elevation data here) wherever buildings stand, levelling the ground under each one."), "True heights everywhere", "Keep the stretched hills".
   **Owner: "True heights near buildings (Recommended)"**

## How the AI read it

"The empty spaces" are the land round the campus, where only roads, water and hills were drawn, and the places on the campus where something stands that the 3D map left out. "Based of the information from the internet" was read with answer 2: only open data that may be redistributed, and nothing drawn from a commercial map or traced by eye. "Throughly accurate" was read as: every footprint is mapped by someone, every height says where it came from, and the best open height source is used before any guess.

What was done (decisions D40-D42 in `docs/SOURCE_AUDIT.md`):

- **Round the campus:** every OSM building inside the clear area, and the footprints of the East Asian building dataset (EABD, via Overture Maps) where OSM has none. Heights come from OSM `height`, else OSM floors × 3.2 m, else the CNBH-10m satellite height estimate (an open dataset the AI added under "open data": it measures this place, where a type is only a guess), else the typical height of that type here, else two storeys. The AI checked CNBH against the 309 buildings round the campus that OSM tags with a height: it is good between 15 and 30 m but rarely goes above about 35 m, so here it makes 30-storey towers a third of their height. A tower-sized footprint that CNBH shows as tall, among tagged towers, therefore takes their median height instead; tried on the tagged buildings with their own heights hidden, this cut the mean error from 44.5 m to 20.6 m. They are pale, flat-roofed blocks that fade into the haze, never selectable or searchable.
- **On the campus:** OSM maps some campus buildings in sections of different heights ("building parts"): the Teaching Complex, Teaching A, the Eighth College and the tall block beside it. They are now drawn as their sections, with the bridges between them. Covered ways between the Lower Campus buildings that OSM maps on their own are drawn, raised over the footpaths that run under them. Small buildings on the campus that only the machine-mapped data shows are drawn in the campus style too, at two storeys (CNBH's cells there mostly measure the larger buildings beside them), but are not selectable or searchable.
- **Terrain:** the hills stay drawn taller where nothing stands; within 25 m of the buildings round the campus the ground is the measured SRTM ground, easing back to the taller hills by 250 m, as it already did round the campus. A lone building, such as a hut on a hill, stands on the drawn hill instead, so that one small footprint does not flatten a hill. Each building stands on the lowest ground under it, as the campus buildings do. The terrain is not reshaped under each footprint: the scenery's ground is measured every 75 m and drawn as a 30 m mesh, coarser than most of these buildings, so levelling it per building would change nothing visible. That is the AI's reading of "levelling the ground under each one" in the answer the owner chose.
- **Cloud:** the sea of cloud now clears round the buildings, so they are not buried in it.
