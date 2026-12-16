# Prompt 09: owner's second correction to the School of Music stops (2026-12-06)

The owner sent this while the AI was working on Prompt 08 (the visual upgrade and Milestone 5), with a screenshot from the app (verbatim):

> there is also a problem here, Both stations should be before the path to the school of music. Please fix it

The screenshot is a close view of University Drive at the School of Music marker. The left shelter is the down platform. It stands on the Upper Campus side of the road into the North Gate of MUS & The Eighth College. The right shelter is the up platform, east of that road. The road itself leaves University Drive between the two shelters. The image was pasted into the conversation and is not stored in the repository.

## How the AI read it

- **"The path to the school of music"** is the road into the North Gate of MUS & The Eighth College: OSM way/1551689201, meeting University Drive at node/14114498107. It is the only road leaving University Drive in the screenshot.
- **"Both stations should be before" it** means both shelters on the same side of that road. After Prompt 05 the AI had read "before, in both directions" as "before in each bus's own direction of travel". That put the down platform on the Upper Campus side and the up platform on the Lower Campus side.
- **The side is the Upper Campus side.** The AI read "before" as "before" for a bus on its way down, which is the order the timetable lists the stops in (Staff Residence → College → School of Music → …). In the screenshot it is also the side of the shelter that was already before the road. This is the AI's reading, written down so the owner can correct it. The other side would be a one-word change in the route input (`"side": "up"`).

## What changed

- **Both platforms now face each other across University Drive**, 25 m before the gate road as seen going down. The down platform did not move. The up platform moved about 50 m, from east of the gate road to opposite the down platform (decision D22, replacing the side rule of D18).
- **The rule is in the data.** The route input's `"before"` rule takes a new `"side": "down"`, which measures "before" in the down direction for both platforms. `tools/build_routes.py` applies it, and the check map `survey/route-interpretation.png` was redrawn.
- **The test now checks** that the two platforms share one road point, stand under 12 m apart, and are within 40 m of the junction on its Upper Campus side.
