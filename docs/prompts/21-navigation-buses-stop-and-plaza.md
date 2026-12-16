# Prompt 21: buses going your way during navigation, the Teaching Complex stop, and the paved slope by Liwen Hall (2026-12-16)

After Prompt 20, the owner wrote (verbatim):

> I want you to show busses that are also travelling the same direction so the user can also choose when they are in the menu after they press start navigation

While the AI was working on it, the owner added (verbatim, with a screenshot of the map near the Teaching Complex, a point marked on the road):

> once you are done with that, theres a slight adjustment. The teaching complex station should be in the position where i marked

and then (verbatim):

> Once all of this is done, push to git

Before the push, the owner added (verbatim, with a screenshot of the zig-zag path between Liwen Hall and the Teaching Complex):

> one last thing before you push to git, this pathway is filled, not zip zagged and theres the CUHK logo on the ground carved

and (verbatim):

> https://github.com/Michalentz/CUHKSZ-Wayfinder
>
> this is the repository btw

The AI asked no questions.

## How the AI read it

### "Show busses that are also travelling the same direction … after they press start navigation"

- **"Travelling the same direction":** buses that go from a stop near you towards your destination. These are the bus options the Directions panel already lists under "Ways to go" (D27): published departures only, at most three, none arriving more than 10 minutes after walking would. The navigation view uses the same list, so the two always agree.
- **"So the user can also choose":** a row of choices in the navigation panel, under the time to arrival, headed "Buses going your way". It shows **Walk** first, then one choice per bus: line, time at the stop, the stop and the arrival time. The fastest is tagged. Picking one changes the route being followed at once, without moving the camera. Lines that run now but publish no times (Line 3, and Line 1-Support) are shown at the end of the row with "Running · no times". They cannot be chosen, because there is no time to plan with, but they are never left out.
- **AI choices** (SOURCE_AUDIT §7.9):
  - the row scrolls sideways on a phone;
  - it is hidden while you are on the bus and once you have arrived;
  - the choices follow the clock: every 30 s while walking, and once a chosen bus has left its stop, the trip is planned again. While you are on your way to a chosen bus or waiting for it, the choice is not re-planned, so its departure does not change under you.

### "The teaching complex station should be in the position where i marked"

The screenshot marks the road just past the bend at the east corner of the Teaching Complex, on the stretch towards the East Gate. The stop had been on the road along the building's south-east side. Both platforms now face each other on the north-east side, about 12 m past the end of the bend, about 75 m along the road from where they were. The exact point is the AI's reading of the mark (D46).

### "This pathway is filled, not zig zagged and theres the CUHK logo on the ground carved"

- **The pathway:** the screenshot shows the slope between Liwen Hall and the Teaching Complex. OpenStreetMap maps a zig-zag wheelchair ramp there (way 732726584, `incline=down`), with a straight flight of steps (way 1551981934) through its corners. The map drew both as thin paths on grass. The owner reports that the ground there is paved all over. The map now draws **one paved area**, the convex hull of the points of the ramp and the steps, and no longer draws the two as separate paths (D47).
- **Walking directions are unchanged.** They still use the ramp and the steps as OpenStreetMap maps them, because the network never contains a path OSM does not map (D25). The ramp may well still zig-zag inside the paving, as a switchback built into the slope.
- **The carving:** a carved medallion in the middle of the paved area. It carries "CUHK", "SHENZHEN", "THE CHINESE UNIVERSITY OF HONG KONG" and "香港中文大學（深圳）", cut into the paving. **It is not a copy of the university's emblem artwork.** The project is an independent prototype and does not reproduce the emblem. The medallion stands for the carving the owner describes. Its exact place, size and lettering are the AI's (§7.9).

### "Push to git"

Everything is committed on `milestone-6` and pushed to the repository the owner named, which is this checkout's `origin`. Nothing is pushed to `main`.
