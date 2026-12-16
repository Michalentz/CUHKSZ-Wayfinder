# Prompt 13: my location, the scenery round the campus, and the East Gate (2026-12-06)

After Milestone 6 was committed on `milestone-6`, the owner wrote (verbatim):

> I want you to add a location feature where it will know where you are and point you to the correct destination.
>
> https://www.cuhk.edu.cn/en/page/4908
>
> I also want you to add the terrain nearby, like the mountains and other roads. It doesnt have to lead anywhere. If the picture doesnt have enough information you can lead the road into a cloudy space. Like in games where an area hasnt been unlocked and clouded with fog.
>
> Also to add the east gate is in between liwen hall and the conference complex but it is closer to the road.

While the AI was working on it, the owner wrote (verbatim):

> immediately continue once credits are back
> continue, also update me on the progress

The owner did not answer the question at the end of Prompt 12 (whether to push `milestone-6`), so nothing was pushed.

## How the AI read it

- **The link** is the official campus map page (S2). Its map is the May 2026 edition the project already uses (`research/snapshots/official_campus_map_2026-05.jpg`). The page also says which city bus stops serve the East, South and New South Gates; the app does not model city buses.
- **"Know where you are and point you to the correct destination"** became "My location" (D30): the browser's position as the start of a route, planned again as you walk, with an arrow and the next instruction. Away from the campus paths the app points to the nearest gate in a straight line and says so, because the roads outside are not mapped for walking (D25).
- **"The terrain nearby, like the mountains and other roads"** became scenery (D28): real hills from SRTM and roads, rivers and lakes from OpenStreetMap, about 2.7 km round the campus. "The picture" was taken to be the official map, which shows hills and roads round the campus but not to scale; the AI used the measured data instead and let it run into a ring of cloud and haze, as the owner suggested. This widens the scope rule D3; the AI changed the "Campus only" rule in `CLAUDE.md` to match.
- **"The east gate is in between liwen hall and the conference complex but it is closer to the road"** (D29): the official map draws the East Gate on the road east of Liwen Hall, and OpenStreetMap has an unnamed gate exactly there, on the road between Liwen Hall and the Teaching Complex. The AI named that gate. The official map shows Teaching Complex D, not a conference building, on the gate's other side; the AI noted this rather than asking, because there is only one gate on that stretch of road.
- **Branch.** The work went on `milestone-6`, as additions to Milestone 6 (Navigation).
