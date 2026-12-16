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

## Follow-up: fewer trees

After seeing the result, the owner wrote (verbatim):

> For the last prompt. Please make it so there are less trees, this is currently too much. I also want you to lessen it more on the mountain terrains

While that was under way, the owner added (verbatim), with the competition's call for submissions attached:

> Once you are done, make sure that the read me and ai logs meet the requirements. If it doesnt, tell me what parts before proceeding

**How the AI read it:** "less trees" everywhere, and fewer still on "the mountain terrains", meaning the hills, measured by the real (SRTM) ground height above the campus, not by the taller hills as drawn. Before the change, two-thirds of the trees (7,658 of 11,357) stood 20 m or more above the campus base. Now a tree stands in about half of the places WorldCover shows trees on low ground. On the hills that falls to 30 % of it, about 15 %. On park land it falls from 30 % to 20 %. There are 3,671 trees instead of 11,357. On the hills there are 1,794 instead of 7,658, 77 % fewer; on low ground 1,877 instead of 3,699, about half. Phones now draw 60 % of the trees instead of 40 %, because the list is much shorter; that is still fewer trees than phones drew before. The constants are P18-3 in `docs/SOURCE_AUDIT.md`.
