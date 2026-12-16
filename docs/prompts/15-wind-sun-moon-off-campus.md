# Prompt 15: wind, small 3D details, the sun and moon, and "my location" off the campus (2026-12-07)

The owner had submitted the project to the competition, and then wrote (verbatim):

> okay ive submitted it so no worries, but i want you to add some stuff to the current project. I want you to add lively winds and small 3d elemtes as well as the sun and moon that follow the time so the position keeps changing. Include the shaders aswell when making these.
>
> Also i want you to add when the users location is out of the campus and they choose my location as thr starting point it will tell them that they arent in the campus and should choose a starting point in the campus

While the AI was checking the work, the owner sent a screenshot of the Research Complex - University Sports Hall stop, opposite a flat-roofed building on University Drive, and wrote (verbatim):

> Once you are done, please move tthis bus station to in betwen the research complex and university sports hall

## How the AI read it

- **"Lively winds"** (D37). The app has no weather feed and works offline, so the wind is illustrative, not measured. It comes from the clock alone, like the buses, so every visitor sees the same breeze. It blows from the north-east in the cool months and from the south-east in the warm ones (the usual monsoon directions on this coast), swings slowly round that over the hours, and comes in gusts that roll across the campus. It moves the trees, the grass and flowers, falling leaves, the sea of cloud, and white wind streaks that curl over the campus in the cartoon way.
- **"Small 3d elemtes"** (D37). Grass tufts round the trees and across the open ground, beds of flowers beside the buildings, leaves blowing off the trees near where you are looking, butterflies over the flower beds by day and fireflies round the trees at night. They are decoration only: no source maps them, they grow only on free ground inside the campus outlines, and they cannot be selected, searched or routed to.
- **"The sun and moon that follow the time so the position keeps changing"** (D37). The light already followed the real sun and moon (SunCalc, D23), but the bodies themselves were not drawn. They now are, where they really are for the campus at the time shown, and they move with the clock; the moon shows its real phase. They are drawn far larger than life so they can be seen. To watch them move, "Play the day" runs the light through a whole day in 90 seconds (the buses keep the real time), and "Look at the sun" / "Look at the moon" turn the view to the sky.
- **"Include the shaders aswell"**. Each part is drawn by its own GPU shader: the sun (a boiling disc, a corona and turning rays, orange near the horizon), the moon (the phase, seas, craters, earthshine and a halo at night), the wind streaks, the leaves, the butterflies' wings, the fireflies, and the sway added to the trees, grass, flowers and cloud.
- **"Out of the campus … tell them that they arent in the campus and should choose a starting point in the campus"** (D38). When "My location" is the start and the position is off the campus, the Directions panel no longer plans a route. It says "You are not on the campus", how far away the position is, and to choose a starting point on the campus, with a button that clears the start and puts the cursor in it, and another for directions from the nearest gate. The same applies if "My location" is the destination. Navigation that was following the position says the same if the user leaves the campus.
- **"Move tthis bus station to in betwen the research complex and university sports hall"** (D39). The screenshot showed the stop opposite the Sports Complex, not the University Sports Hall: after the earlier move (D31) it stood at the middle of the Research Complex's frontage, which faces the Sports Complex across the road. Along University Drive the Research Complex is on the north side and the University Sports Hall on the south side, and their frontages do not overlap: there is a 10 m gap between the east end of one and the west end of the other. Both platforms now stand in that gap, facing each other across the road, about 58 m east of where they were. The name is unchanged.

After the work was committed, the owner wrote (verbatim):

> no need to add after submission, just push to git and update it. Remove any writing on unfinished parts

The AI read this as: no separate branch for this work, so it went onto `milestone-6`, which was pushed; and the "Still open" lists of unfinished work were taken out of the collaboration log, with the other mentions of unbuilt parts. Data conflicts and uncertainties stay recorded in SOURCE_AUDIT.md, as the project rules require.
