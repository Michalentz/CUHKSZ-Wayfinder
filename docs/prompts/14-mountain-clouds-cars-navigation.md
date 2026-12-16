# Prompt 14: the mountain, clouds, cars, turn-by-turn navigation and "on the bus" (2026-12-06)

After the Prompt 13 additions were committed on `milestone-6`, the owner sent three screenshots of the app at night and wrote (verbatim):

> add a visible mountain in based of the position from the cuhksz map. As you can see in the blank area of the map. Fix roads that dont connect properly. after adding the mountain. the other areas not covered by roads and the mountains should be covered by clouds. And the roads outside the campus should have cars occasionaally drive by
>
> Add a feature that allows to start the maps process like in google maps, it follows your currect location and give the directions. Add the fact that if the location matches the bus then the app should say that you are on the bus.

The screenshots showed the whole campus, with the empty land between the three campus areas; a University Drive junction with a scenery road ending underneath it; and a close-up of the empty land, with scenery roads stopping short.

While the AI was working on it, the owner wrote these messages (verbatim, in order). Each of the first three came with a screenshot of the place meant:

> please have the option to remove the lines of the bus route, but by default it should be on

> please move the station in front of the research complex

> move the station a bit closer to zhang lin bin building

> I want you to add an option where once the user presses go navigate after inputting the locations of where to go and the starting locationi, it will use the location to constantly track where your position is like in google maps and help guide you step by step based of your current position. Make the system like in google maps where you can see the direction on top of the screen. Any questions?

The AI replied that it had no questions that blocked the work, and listed the defaults it would use: a Start button once a destination is set; a tilted, heading-up view that follows you; the next step in a banner across the top and time, distance and arrival along the bottom, with Exit and Re-centre; guidance planned from where you are even if another start was chosen; a step-by-step preview with Next and Back when the position is not available; for a bus trip, the walk to the stop, the "on the bus" message and where to get off; and spoken directions from the device's own offline voice, off until switched on. The owner did not object.

> there should be a track and field court here

This came with a screenshot of the striped sports ground next to the University Sports Hall.

> once you are done, continue with the navigation. Once that is done let me know

The owner still has not said whether to push `milestone-6`, so nothing was pushed.

## How the AI read it

- **"A visible mountain … from the cuhksz map … in the blank area"** (D33). The official map draws a wooded hill in the land between the Upper, Middle and Lower Campuses. The measured terrain (SRTM, S12) has a hill there too, but at the campus's 1.15 exaggeration it was too low to read as a mountain in the overview. The AI drew the hills **taller away from the campus** instead of adding an invented one: up to 2.4 times their height above the campus, starting 25 m from the campus outlines and roads and at full strength 250 m out. The campus ground, roads and buildings do not move. The hill in the empty area now rises about 237 m above the campus base instead of 99 m. The positions and shapes of the hills are still the measured ones; only the height is exaggerated.
- **"Fix roads that dont connect properly"** (D33). The scenery roads were cut 12 m outside the campus outlines, so they stopped short of the campus roads they meet. They now run up to the outline and carry on up to 45 m to the junction with the campus road. Bridges over University Drive and the campus roads are kept as bridges, with decks and piers. Roads that go into tunnels end at drawn tunnel mouths. Named greenways and a hill trail from OSM are also drawn.
- **"The other areas not covered by roads and the mountains should be covered by clouds"** (D33). A sea of low cloud now covers the land round the campus. It has clear lanes along the roads and a clearing round the campus, and the hills rise out of it.
- **"Cars occasionaally drive by"** (D33). Cars drive the scenery roads, a few at a time, through the tunnels and over the bridges. Like the buses, they are worked out from the clock alone. Nothing about them is measured: they are scenery.
- **"Start the maps process like in google maps"** and the follow-up message (D34). This became turn-by-turn navigation, with the defaults the AI listed above.
- **"If the location matches the bus then the app should say that you are on the bus"** (D34). The buses in the app are simulated, so a match means you are moving with a simulated bus, never that a real bus was seen. The message says so, with the simulation notice.
- **"Track and field court"** (D35). OSM maps the sports ground next to the University Sports Hall as `soccer;athletics;running` but gives only its outline. The AI drew a standard 8-lane running track round it with a football pitch inside, and levelled the ground under all the sports pitches.
- **The route lines switch** (D36), **the Research Complex stops** (D31) and **the Zhang Ling Bin Building stops** (D32) were done first, as the owner's messages came in.
