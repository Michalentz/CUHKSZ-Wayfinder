# Prompt 18: the white spots become water, park and trees (2026-12-07)

The owner sent a screenshot of the map seen from above, with white patches of the cloud sea round the campus, and wrote (verbatim):

> for any white spots on the map. If they are buildings pls add them in, if not assume it is a park and add tress and nature. However if it is a body of water, then make it a body of water

While the work was under way, the owner added (verbatim):

> Once you are done. Update the ai log and readme. dont include any incomplete stuff. This should be the final thing that we edit

## How the AI read it

"White spots" are the sea of low cloud that Prompt 14 laid over the land round the campus that was neither road, campus nor hill (D33). Prompt 17 had already cleared it round every building. The AI did not ask questions this time: the prompt says what to do in each case, so it checked each case against open data before drawing anything.

- **Buildings:** every building footprint mapped round the campus was already drawn (Prompt 17). The AI checked Overture's buildings theme for any other open source in the area: it holds only OpenStreetMap (1,186) and EABD (8,251) footprints there, and both are already used. So there are no more mapped buildings to add, and none was invented.
- **Water:** the open land-cover map ESA WorldCover 2021 (10 m, CC BY 4.0) was read for the area. Of the 8.97 km² the cloud mask covered inside the frontier (before the app cleared the hills by height), WorldCover shows 8.6 % as water, nearly all of it lakes and rivers that OpenStreetMap maps and the app already drew under the cloud. They now show. WorldCover also shows three ponds that OSM does not map (4,728 m² in all); they are drawn as water too.
- **Everything else:** WorldCover shows 82 % of that land as trees, 4 % as grass or farmland, 2.8 % as built-up and 2.1 % as bare. Following "assume it is a park", open land with no mapped building within 40 m is drawn as park ground, and trees are placed where WorldCover shows tree cover, with fewer on the park land. Built-up land with no mapped building near it is treated as park too, as the prompt says.
- **The cloud:** it stays only towards the frontier, where the map fades out, as the owner asked in Prompt 13. Inside 84 % of the frontier radius there is none.

What was done is decision D43 in `docs/SOURCE_AUDIT.md`, with the AI's choices listed as P18-1 to P18-4.
