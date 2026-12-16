# Prompt 12: back to the project, Milestone 6 (2026-12-06)

After Milestone 5 was pushed, the owner used the same session for a different project. Then the owner wrote (verbatim, with the other project's name left out):

> my mistake. [the other project] is a different project. PLease continue with the campus VR project. Disregard anything about [the other project]

The other project is not part of this one, so its messages are not recorded here. The name is left out because it has nothing to do with this project.

## How the AI read it

- **"Continue with the campus VR project"** means the next milestone of the master brief (Part 22): Milestone 6, "Implement walking and shuttle route calculations. Add building search." Building search already existed from Milestone 2, so the work was the walking network, the route calculations and the Directions panel (Parts 15 and 17).
- **Branch.** Milestone 5 is on `milestone-5` and not yet merged; the owner merges. Milestone 6 was built on a new branch, `milestone-6`, made from `milestone-5`. Nothing was pushed to `main`.
- **No new questions.** Part 15 already gives the rules that matter (use the pedestrian network, Dijkstra or A*, no straight-line distances, no invented paths, label approximate routes), so the AI went ahead and recorded its own choices as AI choices (SOURCE_AUDIT §7.4).
