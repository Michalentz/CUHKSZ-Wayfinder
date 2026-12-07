# AI Collaboration Log: CUHK-SZ Wayfinder

A record of how the project was developed with AI assistance, for the 2026 AI Vibe Coding Competition. Prompts are kept **verbatim** in [docs/prompts/](prompts/). This log records only what actually happened. No feedback or iterations have been invented.

**AI tool:** Claude Code (Anthropic), model Claude Opus 5.5, running in the VS Code extension on the developer's Windows laptop.

---

## Session 1: 2026-12-04

### Prompt 01: master brief
The owner pasted a detailed master development prompt (verbatim: [prompts/01-master-prompt.md](prompts/01-master-prompt.md)) and asked the AI to ask questions before proceeding.

### Clarifying questions from the AI, and the owner's answers
| Question asked by the AI | Owner's answer (verbatim) |
|---|---|
| How often should the AI stop for review across the 8 milestones? | "Stop after the audit (Recommended)" |
| Is there an Anthropic API key to test the AI assistant with? | "for now make it offline. Once this project is finished i have a domain to push this website. Make it both accesable for laptop users phone users and ipad users" |
| Is there permission to reuse assets from the official Campus VR site? | "Yes, I have permission" |
| Should git be set up with one commit per milestone? | "Yes, commit per milestone (Recommended)" |

**Decisions recorded:**
- The AI navigation assistant works **offline** (deterministic, no API calls) for now.
- The site must work on **laptops, phones and iPads**.
- It will be deployed later to the owner's own domain.
- Official VR material may be reused.
- One git commit per milestone.
- The AI stops after Milestone 1 for review.

### Milestone 1: source audit (done by the AI)
What the AI did:
1. Downloaded and read the official campus map pages (EN/ZH) and the full-resolution May 2026 map image, tiled so the labels could be read.
2. Downloaded the official shuttle timetable. It is now an image **effective 1 September 2026**, which is newer than the 23 August 2025 timetable described in the brief.
3. Retrieved the archived 2025 timetable from the Internet Archive and confirmed that the brief was written from that superseded version.
4. Tried the Tencent Lab secondary timetable: the domain does not resolve, there is no archived copy, and web search found nothing. Its contents remain unverified.
5. Read the Minerva College guide and found that it mixes two timetable generations.
6. Inspected the Campus VR tour. It is 294 cube-map 360° panoramas on 720yun/krpano, with no 3D models, so nothing can be imported as geometry despite the permission.
7. Queried OpenStreetMap via the Overpass API (several attempts, because of server 502 errors). Saved campus outlines, building footprints, roads and footpaths to `data-raw/osm/` and drew overview plots.
8. Fetched the 2026-27 academic calendar and the official State Council holiday notices for 2026 and 2027, for the service calendar.
9. Compared all sources and wrote [SOURCE_AUDIT.md](SOURCE_AUDIT.md) and [TRANSPORT_DATA_VERIFICATION.md](TRANSPORT_DATA_VERIFICATION.md).

Most important finding: the brief's route list (Lines 1, 2, 3 Express, 4 and 1A) no longer matches the official timetable (Lines 1, 1-Support, 2 and 3 Meet-Class; no Line 4). The decisions this raises were handed back to the owner for review before any app code was written.

### Prompt 02: owner's review of Milestone 1
Verbatim: [prompts/02-milestone-1-review.md](prompts/02-milestone-1-review.md). What changed as a result:
- **Owner's local knowledge resolved the biggest open question.** "Teaching D" is the part of the Zhang Ling Bin Building nearest Teaching C, so the 2025 "Teaching D" stop and the 2026 "Zhang Ling Bin Building" stop are the same place. No online source stated this.
- The owner confirmed that buses briefly leave the campus on University Drive, and accepted the scope.
- **The owner proposed marking stops with red dots on a 2D map.** The AI pointed out that the official illustrated map is not to scale. It generated a to-scale OSM map with no red in it, plus a script that turns red dots back into GPS coordinates, and self-tested the round trip (error under 0.5 m).
- The owner didn't pick a route set, so the AI applied its documented recommendation (the current official lines) and said so.
- Line 1-Support gets a lighter dashed blue.

### Milestone 2: 3D campus (done by the AI)
No new prompt from the owner. The work follows the master brief and the Prompt 02 decisions.

What the AI built:
1. **Geography pipeline.** `tools/fetch_dem_grid.py` fetched a 30 m SRTM elevation grid through the public OpenTopoData API. `tools/build_geography.py` combines it with the saved OSM extracts into `src/data/geography/campus.generated.json`: a local metre grid clipped to the three campus outlines, plus University Drive (D3). Tests enforce the scope rule: nothing outside the outlines except University Drive.
2. **Building catalogue** (`src/data/buildings/buildingCatalog.ts`) with English and Chinese names, aliases, and where each name and height comes from. "Teaching D" is an alias of the Zhang Ling Bin Building (D2). Three footprints were matched to official map labels by position and are flagged as such (SOURCE_AUDIT §7.1).
3. **3D scene** (React Three Fiber):
   - extruded buildings with window textures;
   - roads and footpaths draped over the terrain;
   - trees placed by a fixed seed, so every visitor sees the same campus;
   - labels drawn as HTML.

   There are no web fonts and no CDN assets, because those are often blocked in mainland China.
4. **Interface**:
   - search by English or Chinese name or alias;
   - a building card that shows the data sources;
   - campus-area quick jumps;
   - an EN/中文 toggle;
   - a compass that turns the map north-up.
5. **Laptop, iPad and phone layouts.** The camera frames whatever is asked for (whole campus, one area, one building) inside the part of the screen that panels leave free. On portrait screens the whole-campus view may turn to fit the campus better and the field of view widens. The compass shows which way north is.

How it was checked: 31 unit tests, plus `tools/screenshot.mjs`, which opens the production build in headless Edge at 1440×900 (laptop), 1024×1366 (iPad) and 390×844 (phone). It captures the overview, a selected building, north-up and whole-campus views, and fails on any console error.

Problems found by the AI's own review of those screenshots, and fixed:
- On phone and iPad portrait, the first overview showed only part of the campus next to a large flat khaki plane with a hard edge. Fixed with:
  - fitted camera framing;
  - a wider portrait field of view;
  - off-campus ground that fades out about 150 m beyond the campus (nothing outside the campus is modelled);
  - haze that scales with the view distance.
- On phones, the language button was pushed off-screen and the building card covered the Buildings button. Fixed with a two-row phone header and stacked bottom elements.
- On phones, the three area labels overlapped at overview distance. Fixed with short labels ("Upper 上园") on narrow screens.
- Ming Yuan's Chinese note was attached to Staff Residence 1. Fixed, and a test now checks that every English note has a Chinese one on the same building.

### Prompt 03: owner's reply to Milestone 2, with a route map
Verbatim: [prompts/03-milestone-2-review-and-route-map.md](prompts/03-milestone-2-review-and-route-map.md). The AI's follow-up questions and the owner's answers are there too.

- The owner confirmed that the Seventh College is the Duan Family College. They also sent crops of the official map for Teaching A and the School of Music. The AI compared both with the OSM footprints: Teaching A matches. For the School of Music, the label sits on the violin-shaped building, which OSM tags as a library. The owner chose to keep the current names.
- **Instead of the red-dot method, the owner drew the bus routes on the official map:** black for the shared route, green for Line 2's branch, blue and red marks for stops. The AI read the drawing at high zoom. It matched each mark to a stop name in the official timetable, then asked about the four points the drawing left open: where Line 2 ends, the three red dots against the two stops in the timetable, stop sides, and the School of Music names.
- **The owner's answer about the Student Centre / Shaw College stop contradicts the official timetable's "Return Only".** The AI recorded this as conflict C12 rather than silently picking one side. It follows the owner in the simulation and shows both statements in the app.
- Decisions D6–D11 are in [SOURCE_AUDIT.md](SOURCE_AUDIT.md) §7.0.

### Milestone 3: shuttle data, routes and stops (done by the AI)
No new prompt from the owner. The work follows the master brief and the Prompt 03 decisions (D6–D11).

What the AI built:
1. **Route geometry from the owner's drawing.**
   - `tools/road_graph.py` builds a drivable road graph from the raw OpenStreetMap extracts.
   - `tools/build_routes.py` routes the shared road and Line 2's branch through landmark points read from the drawing, in both directions. It places each stop as a pair of platforms, one on each side of the road (D8), or as two separate places for Student Centre / Shaw College (D9).
   - Output: `src/data/transport/routeNetwork.generated.json`.
   - A to-scale check map for the owner: `survey/route-interpretation.png`.
2. **Transport data** (`src/data/transport/`):
   - the ten stops of the current timetable, with statuses and sources;
   - every line, including Line 3, plus Line 4, Line 3 Express and Line 1A as records that never run in the app;
   - the timetable as printed;
   - the 2026 and 2027 public-holiday and make-up-day calendar, and the 2026–27 academic calendar.
3. **Timetable logic** (`src/services/`):
   - campus time is always Shanghai time, whatever the visitor's timezone;
   - the service-day rules choose which printed timetable applies and disclose any unverified case;
   - line status gives the next departure, or the current service period for lines without fixed times.

   No arrival time is estimated yet; that needs journey times, which come with the bus simulation in Milestone 4.
4. **Map and interface:**
   - **Map:** coloured route lines drawn side by side on shared roads. Their spacing is in screen pixels, so they stay readable from the whole-campus view down to street level. Line 1-Support is dashed.
   - **Stops:** a small shelter at every platform and a tappable stop badge.
   - **Stop card:** which lines call and towards where, with notes, nearby buildings and sources.
   - **Shuttles tab:**
     - today's timetable type, with holiday and break disclosures, and campus time;
     - every line with "running / not running" and its next departure;
     - the stops in order, with "Return only" and "Sources disagree" marks;
     - "Show on map";
     - a collapsed list of old and unverified lines and stop names;
     - the sources.

How it was checked:
- 77 unit tests. They cover:
  - the stops and lines rules from the brief;
  - every stop call having a platform on the right path, in travel order;
  - the calendar rules, with real 2026–27 dates;
  - the timetable texts in both languages;
  - the camera framing.
- The screenshot run now also opens the Shuttles tab, shows Line 2 on the map, and taps a stop, at laptop, iPad and phone sizes.

Problems found by the AI's own tests and screenshot review, and fixed:
- **Buses off the drawn road.** A test found bus paths running up to 26 m from any drawn road. Six unnamed one-way junction ways on University Drive (roundabout halves, slip roads) were missing from the 3D map, because the corridor filter kept only ways named 大学道. The geography build now includes them (D3 updated). A test checks that every 2 m of every bus path lies on a drawn road.
- **Student Centre badge missing.** The HTML overlay mounted together with the 3D canvas came out empty, so the Student Centre stop badge never appeared. Overlay layers now mount one frame later, and all 11 stop badges were checked in the page.
- **Stop tap cleared itself.** Tapping a stop badge also reached the 3D scene underneath, which treated it as a tap on empty ground and cleared the selection. The badge now stops the tap.
- **Phone camera stayed zoomed out.** When a tall card left only a strip of map at the top, the camera never framed the stop. The fit now re-centres at every distance it tries; a regression test covers the phone case.
- **Label under a stop badge.** The "Lower Campus" label sat under a stop badge. Area labels now go at the point inside each campus furthest from its edges and from the stops.
- **"Show on map" on portrait screens.** On an iPad it left most of the screen empty. It now uses the same turn-to-fit framing as the whole-campus view.

### Prompt 04: owner's reply to Milestone 3
Verbatim, with the AI's follow-up questions and the owner's answers: [prompts/04-milestone-3-review.md](prompts/04-milestone-3-review.md).

- **Line 3 drives Line 1's whole road.** The owner corrected the AI's assumption that Line 3 turns round after Zhang Ling Bin Building, so the assumed turnaround was removed.
- **Line 3's return stops.** The AI asked where Line 3 stops, because the timetable lists only four stops. The owner: going down, the timetable's stops; going up, every Line 1 stop. The extra up stops contradict the timetable, so the AI recorded them as conflict C13, like C12, instead of overriding the timetable silently.
- **Owner-reported stops can be switched off.** While recording C13, the AI noticed that C12 promised a setting to switch back to the official reading, which didn't exist yet. Now each owner-reported stop is tagged `disputed` in the line data. The app marks those stops "Sources disagree", and `CONFIG.transport.followOwnerReports` drops them; tests cover both settings.
- **Other answers:** Line 2's loop is confirmed as modelled, Line 1-Support still runs, Line 3 stops at both Staff Residence and College, and the stop positions on the check map are right.
- **Trip time for Milestone 4:** Line 1 takes about 10 minutes from Staff Residence to Conference Complex. This is stored as calibration data for the bus simulation.
- Decisions D12–D17 are in [SOURCE_AUDIT.md](SOURCE_AUDIT.md) §7.0. Tests: 80.

### Prompt 05: School of Music stops before the entrance
Verbatim, with the AI's three follow-up questions and the owner's answers: [prompts/05-school-of-music-stops.md](prompts/05-school-of-music-stops.md).

- **The owner's correction:** the Middle Campus stops should come before the School of Music entrance, not after it.
- **Finding the entrance took three questions.** The AI called the entrance by its OpenStreetMap name, North Gate (北门). The official map uses that label for a gate on Upper Campus, so the owner answered "A different entrance". In its next question the AI wrongly said OpenStreetMap had no other entrance there. The owner's answer, "the school of music and eight college have the same entrance", settled it. The official map shows one road into the plaza between the two, and the Campus VR tour calls it "North Gate of MUS & The Eighth College". It is the same gate.
- **The fix:** "before" applies in both directions. Each stop now stands 25 m before the gate road in its own direction of travel, so the two stops no longer face each other. The 25 m is the AI's assumption.
- **The rule is in the data, not a hand-placed point.** In the route input, a stop can now be placed a given distance `"before"` a road junction. The builder places it in each direction separately. A test checks that both platforms come before the junction and no more than 40 m from it. The check map now shows the entrance.
- Decision D18 is in [SOURCE_AUDIT.md](SOURCE_AUDIT.md) §7.0. Tests: 81.

### Prompt 06: a road by Shaw College that doesn't exist
Verbatim, with the owner's screenshot from the app demo: [prompts/06-shaw-le-tian-road.md](prompts/06-shaw-le-tian-road.md).

- **The owner's report:** the road from Shaw College to Le Tian Building isn't there, so Line 2 can only turn right at that junction. The message says "does exist". The AI read it as "doesn't exist", because only that fits "so there's only the turn right option", and wrote the reading down for the owner to check.
- **The fix is the smallest that matches the report.** OpenStreetMap has the road as a service road (way/732726574). The AI cut only its first link, the 52 m from the junction to the road loop by Le Tian Building. The rest of the way joins two other roads, so it was kept.
- **One corrections file for every build tool.** The OSM downloads stay untouched. The cut is listed in `data-raw/osm/owner_corrections.json`, and both the 3D map build and the bus route build apply it, so the two can't drift apart. If a future OSM download no longer fits a correction, the build stops instead of guessing.
- **Checked:** the geography changed in that one road only, and the bus route output is byte-for-byte the same. A test keeps the link out. Decision D19 and conflict C14 are in [SOURCE_AUDIT.md](SOURCE_AUDIT.md). Tests: 82.

### Prompt 07: what the AI needs, and photos of the bus and shelter
Verbatim, with the AI's five questions and a description of the photos: [prompts/07-bus-and-shelter-photos.md](prompts/07-bus-and-shelter-photos.md).

- **The AI asked only what no source answers:** Line 3's and Line 1-Support's intervals, the speed coming back up, the time at each stop, and what the buses look like. Each question came with a default.
- **The owner answered with photos** of the real bus and stop shelter, and didn't answer the other four questions. The AI used its stated defaults and recorded them as decision D20, without asking again.
- **Kept out of the repository:** the photos show bystanders and a number plate, so they stay in the git-ignored research folder. The models leave out the crest, the lettering and the painted campus scene (D21).

### Milestone 4: buses and stop markers (done by the AI)

- **A deterministic simulation.** Each bus's position is calculated from the campus clock alone, so buses keep moving whatever the user does, and every device shows the same buses at the same moment. Line 1, Line 1 late and Line 2 run to the printed departure times. Line 1-Support and Line 3 have no printed times, so their trips are illustrative and the app marks them so.
- **Calibrated to the owner's 10 minutes.** The cruise speed is solved so that Line 1 takes exactly 10 minutes from Staff Residence to Conference Complex, stops included: 28.5 km/h. A test holds it there. One of the owner's photos shows a 20 km/h sign; the average speed over that trip is about 20 km/h, so the AI recorded the comparison rather than changing the calibration.
- **Simulation IDs, never fleet numbers.** Each line gets the fewest buses that can run its timetable, named like L1-SIM-03. The bus card says "not the real bus number", and the required simulation notice appears on the bus card, the stop card, the Shuttles panel and the footer.
- **What the user sees:** 3D buses and shelters modelled on the owner's photos; a floating line badge over each bus; a bus card with its direction, next stop, coming-up stops with estimated times and "Sources disagree" chips; next-bus times on stop cards; a count of buses on the road for each line; and a Follow mode in which the camera rides along with a bus.
- **A demo clock for testing.** `?at=2026-12-07T08:13` starts the clock at that campus time, so screenshots and demos can show rush hour at any hour. The app says "Demo time" wherever the clock is shown, so a set clock can't pass for the real one.

Problems found and fixed during checking:
- **Buses drawn on top of each other.** At Staff Residence, Line 3's illustrative departures fell in the same minutes as Line 1's. Illustrative departures now move a minute later when they would clash, and buses waiting at one platform queue 13 m apart, at most two on the road at once (§7.2, M4-3 and M4-4). A test checks every 15 seconds of a working day.
- **Screenshots took 35 seconds each** when the browser's clock was faked. The demo clock replaced that, which also made it a feature for presentations.
- **The scene slid away.** Scrolling an off-screen bus badge into view scrolled the 3D view's container sideways, leaving only sky. The container's scroll is now pinned, and off-screen badges are hidden, which also keeps them out of the keyboard Tab order.
- **Following a bus on a phone** put the bus behind the bus card. Follow mode now keeps the bus in the middle of the space the cards leave free.
- **Bus badges covered stop badges**, so the busiest stop couldn't be tapped from the overview. Stop badges now always sit above bus badges, except the badge of the selected bus.
- **The footer notice showed through the cards**, so it now hides while a card is open.
- **One stop listed twice.** At its turn-round, Line 2 calls at both platforms of the University Library, which the bus card showed as two rows. It now lists the stop once.

Checked on laptop, iPad and phone sizes with the smoke script (`tools/screenshot.mjs`, which now also opens and follows a bus): no console errors. Tests: 102.

## Session 2: 2026-12-05 to 2026-12-06

### After Milestone 4: "run the current progress for me"
Verbatim in [prompts/08-visual-quality-and-milestone-5.md](prompts/08-visual-quality-and-milestone-5.md). The AI started the preview build and opened it at a demo time, so that buses were running.

### Prompt 08: textures, lighting and Milestone 5
Verbatim, with how the AI read it: [prompts/08-visual-quality-and-milestone-5.md](prompts/08-visual-quality-and-milestone-5.md).

- **The owner asked for** textures, clarity, base colours, shaders, proper shadows and lighting, and the next phase, which is Milestone 5: real-time day and night lighting and passive animations.
- **The AI read it as one piece of work.** The new materials and lights had to work at every hour of the day, so the visual upgrade and Milestone 5 were built together.

### Prompt 09: School of Music stops on one side
Verbatim, with how the AI read it: [prompts/09-school-of-music-same-side.md](prompts/09-school-of-music-same-side.md).

- **The owner's correction:** both stops should come before the road into the School of Music, not one on each side of it.
- **The fix:** the two platforms now face each other across University Drive, 25 m before the gate road as seen going down, on the Upper Campus side. The route input's `"before"` rule takes a new `"side"` option, so the rule stays in the data. "Before" is read in the down direction, the timetable's order; that reading is the AI's and is a one-word change if wrong. Decision D22. The stop test was rewritten: both platforms must share one road point, stand under 12 m apart, and be within 40 m of the junction on its Upper Campus side.

### Prompts 10 and 11: working hours and the cloud
Verbatim: [prompts/08-visual-quality-and-milestone-5.md](prompts/08-visual-quality-and-milestone-5.md).

- **Working hours (Prompt 10).** The AI worked until the usage limit, resumed once after the 12:10 reset, and stopped at 17:00 so that no work ran after the 17:10 reset. It saved the work as a work-in-progress commit, reported, and waited.
- **The cloud (Prompt 11).** The AI pushed the project to the owner's private GitHub repository, with Milestone 5 on a branch `milestone-5`, and wrote `CLAUDE.md` and `HANDOFF.md` so that a cloud session could continue. Starting a cloud session from the editor failed, so the AI told the owner it has to be started from claude.ai/code. The owner's handoff prompt was pasted into the session on the computer, which carried on there.
- **Answers and go-ahead.** At 17:21 the owner answered the open questions: no flags for now (D24), and the four Prompt 07 defaults are accepted (D20). The AI didn't take that as a go-ahead and asked; the owner replied "continue", then "I need you to continue till you finish".

### Milestone 5: real-time lighting, materials and passive animations (done by the AI)

- **Light from the real sky.** The sun and moon are computed with SunCalc at the campus coordinates from the campus clock, so every visitor sees the same sky at the same moment (D23). On 7 December 2026 the sun rises at 06:52, is highest at 12:16 (44.8° up) and sets at 17:40; tests check these against the campus position. One light casts the shadows: the sun by day, the moon at night when it is up.
- **Sky and colours.** A sky dome shows a gradient that warms towards the sun, the sun, the moon with its real phase, and stars that fade in after dusk. The colours and light levels for each height of the sun are the AI's artistic choice (§7.3, M5-1): long soft shadows in the morning, bright light at noon, orange and pink at sunset, dark blue at night. Changes are eased, so the light never jumps.
- **Materials.** Procedural textures, with no photos of the campus: grass, asphalt with a dashed centre line on the main two-way roads, paving on footpaths, roof gravel, striped pitches, and water with moving ripples that takes the sky's colour. Neutral tone mapping keeps the pastel base colours true.
- **Buildings.** Facades with a window style for each kind of building (ribbon windows for teaching and research, curtain walls for the library and sports buildings, paired windows for colleges and residences), windows that light up one by one at dusk, walls slightly darker near the ground, parapets and rooftop plant boxes on flat roofs, a soft contact shadow round each building, and a slight colour variation between buildings.
- **Night.** Street lamps switch on one by one as the sun sets, with pools of light on the ground and under the bus shelters; buses get headlights, tail lights and a beam on the road ahead. The lamp positions are decorative (M5-4).
- **Passive animation.** Clouds drift on a ring outside the campus, so they never hide a building; trees sway, each in its own rhythm; water ripples; a small flock of birds crosses now and then by day. Reduced motion stops all of these but the buses, and follows the device's own setting until changed in the app. Flags were left out (D24).
- **Clock and lighting control (top right).** A sun or moon icon with the campus time opens a panel with the campus time (Shenzhen, UTC+8), the device's own clock and time zone, the time of day, the sun's height, sunrise and sunset, a brightness slider, the lighting preview (morning, noon, sunset, night, with the note that buses and timetables stay on the real time), the reduced-motion switch, and the demo-time note when the clock was set by the link. English and Chinese. The button gets an amber ring while a preview is on.
- **Credits.** SunCalc (BSD-2-Clause) is credited in the About panel and in SOURCE_AUDIT §8.

Problems found by the AI's own checks and fixed:
- **No visible shadows.** The shadow map was being drawn: the AI read it back from the GPU and compared frames with shadows on and off. But the sky's fill light washed the shadows out, and at whole-campus zoom they were also blurred. The daytime fill light was lowered, the sun raised, the shadows made stronger and their edges narrower. Building and tree shadows now show at every zoom.
- **Muddy sunsets.** Orange light on green grass turned the campus brown. The fill light at sunset is now a cool lavender, so lit faces are warm and the shade is cool.
- **Dark clouds at sunset.** Clouds were lit like solid objects and went grey-brown. They now take a glow from the sky's colour: peach at sunset, slate blue at night.
- **Notices unreadable at night.** The footer's dark text vanished against the night sky, so it now has a light backing.
- **A jump in the sky colours.** A test found a sudden change in the sun's colour at −8°; the night keyframes were corrected.
- **Name hidden on phones.** The new clock button pushed the compass over the app name. The name now shortens instead.
- **A removed shadow type.** three.js r187 no longer has soft PCF shadows and warned in the console; the scene uses PCF shadows with a blur radius instead.

How it was checked:
- 124 unit tests, including the new sun, moon and palette tests and the lamp and roof-unit placement tests. `npm run build` passes.
- The smoke script at laptop, iPad and phone sizes at 12:20 and 21:00: no console errors. Extra screenshots at 08:20, 09:00, 10:30, 17:05, 17:25 and 21:00, of the sunset and night previews, and of the control panel in English and Chinese on a laptop and a phone. Reduced motion and brightness were checked in the browser, including that both are remembered.
- The screenshots ran in a headless browser with software rendering. The scene uses one 2048-pixel shadow map (1024 on small screens), instancing for trees, lamps and roof units, and the existing monitor that lowers the resolution when frames are slow.

### Prompt 12: back to the project
Verbatim, with how the AI read it: [prompts/12-milestone-6.md](prompts/12-milestone-6.md).

- **The owner's message:** the work in between was for a different project; continue with this one. The AI took that as Milestone 6 (walking and shuttle routes). Building search already existed.
- **Branch.** Milestone 6 is on a new branch, `milestone-6`, made from `milestone-5`, which the owner has not merged yet. Nothing was pushed to `main`.

### Milestone 6: walking and shuttle routes (done by the AI)

- **A walking network from OpenStreetMap only** (D25). `tools/build_walk_network.py` turns the OSM footways, paths, steps, cycleways and campus roads into a network that joins only where OSM ways share a node, so no path is added by hand. Ways tagged `foot=no` are left out. Between the campus areas, University Drive itself is tagged `foot=no`, so walks follow its mapped pavements and crossings. The owner's correction D19 applies here too. The result is one connected network of 15.8 km over all three campus areas. Ten small pieces that join nothing else in OSM are left out rather than joined by guesswork.
- **Routes by Dijkstra, timed by the terrain** (D26). Walking times use 4.5 km/h on the flat, slower uphill by Tobler's hiking function on the SRTM terrain, and slower on steps; every route also gives its length and how much it climbs and descends. Lengths run along the paths, never in a straight line. Buildings have no mapped entrances (G11), so a walk starts and ends at the nearest mapped stretch round the building; that short link is drawn dashed and called approximate. A trip plan takes a few milliseconds.
- **Walk, or walk + shuttle + walk** (D27). For each line with published times, the planner tries every pair of stops, finds the next departure the walker can catch, and adds the simulation's estimated ride time. It shows up to three bus options next to walking, each with when to leave, the bus time (printed at the first stop, an estimate elsewhere) and the arrival time, and marks the fastest. Lines without published times are never given times; while they run, the panel says they also serve the trip. A bus option that relies on a stop the printed timetable does not list carries the C12/C13 warning. The simulation notice is shown with every bus option.
- **Step-by-step directions.** Head south-west along the path, turn left along the campus road by Teaching B, cross University Drive, take the steps, arrive. Turns are announced only at junctions, with a nearby named building as a landmark. Tapping a step flies the camera there. English and Chinese.
- **Directions panel** (left panel, or bottom sheet on phones). From and To fields search buildings, bus stops and the two named gates in English or Chinese, by alias, or word by word ("muse a"). Swap and clear buttons. The building and stop cards get "Directions" and "From here" buttons.
- **Route on the map.** The walking part is violet with white dashes running in the walking direction (they stop with reduced motion), the bus part is in the line's colour, the unmapped links are dashed, and A and B pins mark the ends, with line badges where you get on and off. The camera frames the whole route beside the panel. Bus options are worked out again every 30 seconds as the clock moves on.

Problems found by the AI's own checks and fixed:
- **The route line was hidden under its own white outline**: transparent lines are drawn after opaque ones whatever their order. Both are now transparent, so the order holds.
- **The camera kept following a bus** after a route was chosen. Choosing a route now stops following and closes any open card.
- **The end pin was hidden under the University Library bus-stop marker.** The route pins now sit above the stop markers.
- **The route was framed edge to edge**, so its ends touched the screen border. The camera now keeps a margin round the route.
- **The walking line and the Line 1 line were both blue.** Walking is now violet, a colour no line uses.
- **Lines without times were mentioned at 23:40**, when they do not run. They are now mentioned only during their printed service periods.
- **"harmonia college a" found nothing**, because the official name is "Harmonia College Block A". The search now also matches word by word.
- **Wording:** a walk that starts on a crossing read "Head east along the crossing" (now "Cross the road"), and the note about the unmapped link said "from the building" even when the walk starts at a bus stop (now neutral).

How it was checked:
- 143 unit tests, 19 of them new: the network is one piece and reaches all three areas, keeps the removed Shaw College road out and never uses University Drive's road surface; every place meets the network within 60 m; routes are never shorter than the straight line, run at a walking pace, are the same length both ways and take longer uphill; directions add up to the route; bus options use real departures only, in time order, and are the same every time for the same moment. `npm run build` passes.
- The smoke script, extended with a Directions run, at laptop, iPad and phone sizes at 10:00: no console errors. Extra screenshots at 23:40 and in Chinese.

### Prompt 13: my location, the scenery round the campus, and the East Gate
Verbatim, with how the AI read it: [prompts/13-location-scenery-east-gate.md](prompts/13-location-scenery-east-gate.md).

- **The owner asked for three things:** a location feature that knows where you are and points you to your destination; the terrain round the campus, "like the mountains and other roads", running into cloud where the information runs out; and the East Gate, "in between liwen hall and the conference complex but it is closer to the road". The owner linked the official campus map page.
- **Midway, the owner wrote** "immediately continue once credits are back" / "continue, also update me on the progress". The AI kept going and posted short progress notes.

### Milestone 6 additions: my location, scenery, East Gate (done by the AI)

- **East Gate (D29).** The official map draws 东门 East Gate on the road east of Liwen Hall. OpenStreetMap has an unnamed gate at exactly that spot (wheelchair-accessible, on the campus edge by the road), so the AI named it in a new gate catalogue (`src/data/gates.ts`). It is a dark label on the map and a place in the directions search, in English and Chinese. The owner wrote "conference complex" where the official map shows Teaching Complex D next to the gate; that is recorded, not changed.
- **Two other gates renamed (C15).** OSM calls two School of Music gates "North Gate" and "South Gate", but the official map's North Gate is on the Upper Campus. They are now "School of Music North Gate / South Gate", so a search for the North Gate cannot send anyone to the wrong campus.
- **Scenery round the campus (D28).** New SRTM elevation every 75 m and a wider OpenStreetMap extract (roads, rivers, lakes, land use) about 3 km round the campus. `tools/build_surroundings.py` turns them into hills coloured by land use, plain grey roads, lakes and rivers. Everything fades into the sky's haze from about 1.6 km out, and a slow ring of low cloud marks the edge, like an unexplored part of a game map. Nothing outside the campus is selectable or routable, and no off-campus buildings are drawn. The campus ground is unchanged: the new terrain takes over only beyond the campus grid's edge, and a test checks that no campus height moved. The hills keep the campus's 1.15 exaggeration, so they are close to their real size rather than dramatic.
- **My location (D30).** A location button in the top bar (on phones, at the end of the area row). The first tap asks the browser for the position (and, on iPhones, for the compass), shows a blue dot with the accuracy as a pale circle, and keeps it in view; a beam shows which way the phone faces. "My location" is the first choice in the From and To fields, and with the position known, choosing just a destination starts from it. A guidance card shows a big arrow (by the phone's compass when it has one, otherwise matching the map on screen), the next instruction and what follows, and the distance and time left. The route is planned again after every 10 m. More than 250 m from every mapped path there is no walking route; the app gives the straight-line distance and direction to the nearest gate, says that it is a straight line, and offers directions from that gate. The position never leaves the device; the app says so when location starts and in the About panel. `?loc=LAT,LON` sets a labelled demonstration position.

Problems found by the AI's own checks and fixed:
- **The compass never turned (an older bug, from Milestone 2).** It compared the heading with a starting value of "not a number", and every such comparison is false, so the needle always showed north up, even on phones, where the first view is turned 110° to fit the screen. Found because the new arrow pointed the wrong way in a phone screenshot. Fixed; the compass and the arrow now follow the map.
- **The green "A" pin covered the blue dot** when a route started at "my location". The dot now marks the start on its own.
- **The location button crowded the phone's top bar**, cutting the app name to "CUH…". On phones it moved to the end of the area row.
- **East Gate counted as part of no campus area**, because it stands on the outline itself. Places on an outline now take the nearest area within 30 m.
- **The view could not reach a position off campus**: it was held within 250 m of the campus. It may now roam 700 m out, into the scenery but not into the cloud.
- **The first scenery colours were dark and olive** and competed with the campus; they were lightened, and the off-campus roads made plain grey.

How it was checked:
- 160 unit tests, 17 of them new: positions convert to the campus frame; the demo link accepts only points near the campus; a route from "my location" starts where the walker is and gets shorter as they walk towards the destination; far away there is no route, only the nearest gate (East Gate from the north-east); the arrow and compass maths; the campus ground is unchanged and meets the scenery without a step; the two elevation grids agree; no scenery road or river crosses the campus; every scenery road carries its OSM id; nothing over the campus is clouded; East Gate sits east of Liwen Hall and the Teaching Complex and between them north to south, and is found by "east gate" and "东门". `npm run build` passes.
- The smoke script now also grants a simulated GPS position on the Lower Campus, taps the location button, picks a destination and checks that the route starts at "My location": no console errors at laptop, iPad and phone sizes. Extra screenshots: walking 40 m with the route re-planned, a demonstration position 1.1 km off campus, the scenery from above and from a low angle.

### Prompt 14: the mountain, clouds, cars, turn-by-turn navigation and "on the bus"
Verbatim, with how the AI read it: [prompts/14-mountain-clouds-cars-navigation.md](prompts/14-mountain-clouds-cars-navigation.md).

- **The owner asked for:** a visible mountain where the official map draws one, in the empty land between the campus areas; scenery roads that join up properly; cloud over everything that is not road or mountain; cars passing now and then on the roads outside the campus; navigation "like in google maps" that follows your position; and the app saying when your position matches a bus. Three screenshots of the app at night showed the empty land and roads stopping short.
- **While the AI worked, the owner added:** a switch to hide the bus route lines (on by default); the Research Complex stop moved in front of the building; the Zhang Ling Bin Building stop moved a bit closer to the building; a fuller description of the navigation ("the direction on top of the screen", "Any questions?"); a track and field ground; and "once you are done, continue with the navigation. Once that is done let me know".
- **The AI's answer to "Any questions?"** was that nothing blocked the work, with the defaults it would use (listed in the prompt file). The owner did not change them.

### Milestone 6 additions 2: mountain, clouds, cars, navigation, track (done by the AI)

- **Route lines switch (D36).** "Route lines on the map" in the Shuttles panel, on by default. When it is off, a line picked in the panel is still drawn.
- **Two stops moved (D31, D32).** Research Complex - University Sports Hall now stands at the middle of the Research Complex's frontage, about 100 m west; Zhang Ling Bin Building now stands opposite the wing nearest Teaching C, about 50 m south-west. Both platforms of each pair moved, and the bus paths were rebuilt.
- **The mountain (D33).** No hill was invented. The measured hills are drawn up to 2.4 times taller above the campus base, starting 25 m from the campus and at full strength 250 m out, so the campus ground does not move. The hill in the empty land between the campus areas now rises about 237 m above the campus base instead of 99 m.
- **Roads that join up (D33).** Scenery roads used to stop 12 m outside the campus outlines. They now reach the outline and carry on, up to 45 m along their own OSM way, to the campus road they meet. Bridges keep a deck and piers above the ground (and 6 m clear of a campus road below), roads into tunnels end at drawn tunnel mouths, and the named greenways and hill trail from OSM are drawn.
- **The cloud (D33).** A sea of soft, drifting cloud covers the land round the campus, with clear lanes along the roads, a clearing round the campus, and the hills rising out of it. It is white by day and takes the colour of the haze at dusk and at night.
- **Cars (D33).** Up to a few hundred small cars drive the scenery roads, on the right, through the tunnels and over the bridges, with headlights at night. They are worked out from the clock alone, like the buses, and are the same for every visitor. Nothing about them is measured. Reduced motion stops them.
- **Turn-by-turn navigation (D34).** "Start navigation" in the Directions panel follows your position in a tilted view that turns with the route. The next instruction, its distance and what follows are across the top; the time, distance and arrival, Re-centre, a voice switch and Exit are along the bottom. A start chosen elsewhere is replaced by "My location" and comes back on Exit. Without a position it becomes a step-by-step preview with Back and Next, each step shown on the map. Spoken directions use the device's own voice and are off until switched on. The top bar, side panel and footer step aside while navigating.
- **"On the bus" (D34).** Your position is compared with the simulated buses. Moving faster than a walk and staying with the same bus gives "You seem to be on Line N (simulated bus ID)", with the stop to get off at or the next stop, the note that it is matched with the simulation and not a real bus, and the simulation notice. The positions used for the speed stay in memory on the device. `?loc=bus:L2` demonstrates it by riding along with a simulated Line 2 bus; with `?loc=LAT,LON`, "Demo: walk the route" walks the route at about four times walking speed. Both are labelled.
- **Track and field ground (D35).** The OSM sports ground next to the University Sports Hall is drawn as an 8-lane red running track with a grass infield and football pitch markings. The ground under every sports pitch is now level.

Problems found by the AI's own checks and fixed:
- **Scenery roads still stopped short at the Upper Campus north junction** after the first fix, because the cut still kept a 12 m margin round the campus. The margin was removed, and a cut road now carries on to the junction.
- **Instanced meshes (the cars) did not fade into the haze at the edge**: the fade only knew plain meshes. It now handles instances too.
- **A tunnel mouth's arch was turned the wrong way**, and **bridge decks were slow to build** (the ground below was sampled again for every point). Both fixed.
- **Side-by-side courts were not flat**: a point on one court near the next took the next court's slope. Being on a court now always wins.
- **The navigation view faced 60° away from the first step.** The route starts with a 13 m unmapped link heading south-east before the path turns north-east, and the view looked only 20 m ahead from you. It now turns to the route from 8 m to 35 m beyond your nearest point on it.
- **The demonstration walk stood still**, and **the distance to the next turn did not count down** between re-plans (every 10 m). Both now count from your nearest point on the route.
- **The step-by-step preview never appeared when location was refused.** The refusal had already taken "My location" off the route, so the check waiting for it never ran. It now runs on the refusal itself.
- **The "on the bus" heading filled four lines on a phone.** It now reads "On the bus", with the sentence and the next stop below. The walking demonstration is no longer offered while riding along with a bus.

How it was checked:
- 173 unit tests, 13 of them new: cars come from the clock alone, the same every time, always moving forward, on decks over bridges and under the ground in tunnels; "on the bus" needs speed and the same bus twice, ignores waiting buses, lets go after three misses, and reads `?loc=bus:L2`; the hills are taller away from the campus and never on it; the pitches are level; and progress along a route and the navigation heading. The campus ground is unchanged except under the pitches. `npm run build` passes.
- The smoke script at laptop, iPad and phone sizes at 18:30: no console errors. Extra headless runs, all without console errors: the track from close up; navigation with a demonstration position, before and after 20 s of the demonstration walk (410 m left → 310 m, "In 10 m, turn right"), on a laptop and a phone; the preview with location refused (Step 2 of 4, Back and Next); and the ride-along on Line 2 ("On the bus … Next stop: College").

### Between the sessions: README and submission
- The AI wrote the bilingual README the competition asks for (target users, the problem, how to use it, the AI tools used, feedback from real users and the improvements made). Its feedback table holds only feedback the owner supplied: the owner's own requests from testing on campus, and a tester's comment the owner passed on.
- At the owner's request ("please push to github all these updates") the AI pushed `milestone-6`, and the owner submitted it.

### Prompt 15: wind, small 3D details, the sun and moon, and "my location" off the campus
Verbatim, with how the AI read it: [prompts/15-wind-sun-moon-off-campus.md](prompts/15-wind-sun-moon-off-campus.md).

- **The owner asked for:** lively wind; small 3D details; the sun and the moon drawn where they are for the time, so they move; shaders for all of them; and, when "My location" is the start and the user is off the campus, a message saying so and asking for a starting point on the campus.
- **While the AI was checking the work, the owner added:** the Research Complex - University Sports Hall stop moved to between the Research Complex and the University Sports Hall, with a screenshot.

### Wind, small details, sun and moon, off campus (done by the AI)

- **Wind (D37).** An illustrative breeze worked out from the clock alone, like the buses: from the north-east in the cool months, from the south-east in the warm ones, swinging slowly over the hours, with gusts that roll across the campus. The trees lean and flutter as each gust passes, the grass and flowers bend, leaves blow off the trees near where you are looking, the sea of cloud drifts with it, and white streaks curl over the campus like wind in a cartoon. It is not weather data; the app has no weather feed and works offline.
- **Small 3D details (D37).** 5000 grass tufts round the trees and over the open ground, 150 flower beds beside the buildings, butterflies over the flower beds by day and fireflies round the trees at night. They grow only on free ground inside the campus outlines and are the same for every visitor. They cannot be selected, searched or routed to.
- **The sun and the moon (D37).** Both are now drawn in the sky where SunCalc puts them for the campus at the time shown, larger than life, and they move with the clock. The sun has a soft boiling disc, a corona and slowly turning rays, and turns orange as it sets. The moon shows its real phase, with seas, craters, earthshine and a halo at night. The Time and lighting panel has **Play the day**, which runs the light through a day in 90 s (the buses keep the real time), and **Look at the sun / Look at the moon**, which lift the view 80 m and turn it to the sky. A bar shows what is being shown, with **Back to the map**.
- **Shaders.** Each part has its own GPU shader: the sun, the moon, the wind streaks (built along a curve on the GPU and drawn like a brush stroke), the tumbling leaves, the butterflies' flapping wings, the blinking fireflies, and the wind added to the tree, grass, flower and cloud shaders.
- **"My location" off the campus (D38).** With "My location" as the start and the position more than 50 m outside the campus and more than 20 m from a mapped path, no route is planned. The Directions panel says "You are not on the campus", how far away the position is, and to choose a starting point on the campus. A button clears the start and puts the cursor in it, and another gives directions from the nearest gate. Start navigation is not offered. The same happens if "My location" is the destination. If navigation is following you and you leave the campus, the banner says so and points to the nearest gate. The position still stays on the device.
- **Research Complex stops moved again (D39).** After the earlier move (D31) the stop faced the Sports Complex, not the University Sports Hall. Along University Drive the Research Complex is on the north side and the University Sports Hall on the south side, with a 10 m gap between the end of one and the start of the other. Both platforms now stand in that gap, facing each other, about 58 m east of where they were. The bus paths were rebuilt.

Problems found by the AI's own checks and fixed:
- **The sun did not draw.** Its shader would not link: "Types of uniform 'uUp' differ between VERTEX and FRAGMENT shaders". The name `uUp` was used for the camera's up direction in the shared vertex shader and for how far the sun had risen in the sun's fragment shader. The second was renamed. Found from the console error in a headless check of the sky view.
- **The sky bar covered the notices on laptops and the "Buildings" button on phones, and the side panel covered part of the sky.** The side panel now steps aside in the sky view, as it does while navigating; the bar sits above the notices on wide screens and under the top bar on phones.

How it was checked:
- 181 unit tests, 8 of them new: the wind comes from the clock alone, blows from the north-east in the cool months and the south-east in the warm ones, changes only slowly, and comes in gusts that roll downwind at the set speed; the plants are the same every time, quick to place, numerous enough, and all on free campus ground; and positions near the campus outline count as on the campus, while points 100-200 m out (though within 250 m of a path) do not. `npm run build` passes.
- The smoke script at laptop, iPad and phone sizes: no console errors. Extra headless runs (software rendering), all without console errors: the sky view of the sun at 16:40 and during the time-lapse (a low orange sun at 17:12); the moon at 21:00 on 24 December; the plants and a flower bed from above by day; the campus at night; the off-campus card on a laptop and a phone (a demonstration position about 760 m from the campus, East Gate about 780 m in a straight line); and the moved stop from above and from a low angle.

### Prompt 16: colliding tunnel portals
Verbatim, with how the AI read it: [prompts/16-colliding-tunnels.md](prompts/16-colliding-tunnels.md).

- **The owner asked:** "fix these colliding tunnels", with two screenshots of tunnel portals on the dual-carriageway roads round the campus.
- **What the AI found:** each end of each tunnel had its own headwall. Where two one-way bores run side by side, the headwalls overlapped, and where OSM ends the bores a few metres apart, one stood in front of the other. Six pairs of portals collided; two more nearly touched.
- **The fix (M6-10):** twin bores now share one headwall at the deeper mouth, with a concrete pillar of at least 1.2 m between the arches; a bore that ends short of it gets a concrete hood out to its own mouth. The layout is a pure function (`src/services/tunnelPortals.ts`), and the scene draws from it.

How it was checked:
- 187 unit tests, 6 of them new: every tunnel end has one mouth; twin bores are joined; no two portals cut through each other, and no headwall stands in front of another facing the same way; arches keep their pillar and stay within the headwall; a lone tunnel end is laid out as before. The old layout fails the last two checks (4 pairs of headwalls cut through each other, 6 pairs overlapped side to side). `npm run build` passes.
- Headless screenshots of the twin tunnel north of the Lower Campus, from the front and from the hill behind, and of a staggered pair farther out, where the hood now carries the shorter bore out to its mouth. No console errors.

### Prompt 17: buildings in the empty spaces
Verbatim, with the AI's four questions, the owner's answers and how the AI read them: [prompts/17-buildings-in-the-empty-spaces.md](prompts/17-buildings-in-the-empty-spaces.md).

- **The owner asked for:** buildings in the empty spaces, from information on the internet, with the terrain, heights and details "throughly accurate", and questions first.
- **The AI asked four questions, and the owner chose:** buildings both on the campus and round it; open data plus estimates recorded as estimates; simple, muted blocks round the campus and the campus style on it; and the true ground near buildings, keeping the taller mountain elsewhere.

### Buildings round the campus, campus buildings in sections, true ground (done by the AI)

- **Data (D40).** All OSM buildings and building parts in the scenery box (1,246 objects). Where OSM has none, the footprints of the East Asian building dataset (EABD, CC BY 4.0), read from the Overture Maps buildings theme with DuckDB (the Overture command-line tool failed on a network error). For heights, the CNBH-10m building-height map (CC BY 4.0) was downloaded from Zenodo and checked against its published md5. The AI first fetched the wrong tile (X113Y23 ends at about 114.0° E) before finding the right one (X115Y23). Commercial maps were not used.
- **Round the campus (D40).** 4,888 buildings as pale, flat-roofed blocks inside the clear area, fading into the haze: 632 from OSM and 4,256 from EABD. Each records where its height came from: OSM height (7), OSM floors × 3.2 m (320), CNBH-10m (3,471), the tagged towers round it (37) or an estimate by type (1,053). They are one mesh, loaded as a separate file after the first frame (694 KB, 274 KB gzipped), with no shadows and no pointer handlers, so they are never selectable, searchable or routable.
- **On the campus (D41).** The Teaching Complex, Teaching A, the Eighth College and the block beside it are drawn as their OSM sections, with the bridges between them; the card says "up to … m" and "OpenStreetMap building parts". Their heights now differ from the catalogue's estimates; this is recorded as conflict C16. Teaching A's main section is itself named 教学楼A in OSM, which supports the earlier match by position. Also drawn in the campus style, but not selectable: 11 covered ways between the Lower Campus buildings, raised over the footpaths that run under them, and 18 small buildings that only EABD shows. Trees, plants and lamps keep clear of them.
- **Terrain and cloud (D42).** Within 25 m of the buildings round the campus the ground is the measured SRTM ground, easing back to the taller hills by 250 m; the mountain between the campus areas keeps its height. The sea of cloud is cleared round the buildings. Credits for OSM, Overture, EABD and CNBH are in the footer, the About panel and the README.

Problems found by the AI's own checks and fixed:
- **Underground metro stations** (`location=underground`) would have been drawn as blocks of up to 20,000 m² over the roads; they are left out.
- **A 3D-building relation** (an outline plus its parts) was read as a footprint, drawing the Eighth College twice; such relations are now read through their member ways.
- **The covered ways** would have stood as solid 9-12 m walls across the footpaths between the teaching buildings. They are drawn open beneath (P17-2), as the one tagged with a base is.
- **One 82 m² EABD footprint on the hill** between the campus areas flattened much of the hill: the existing test of the mountain's height failed. A lone building now stands on the drawn hill (P17-4).
- **CNBH-10m underestimates the towers here.** Checked against the 309 OSM-tagged buildings round the campus, it gives 29.2 m on average where OSM gives 68.3 m: it rarely goes above about 35 m, and it gives low buildings beside towers the towers' height. Two fixes:
  - **Towers.** A tower-sized footprint that CNBH shows as tall, with tagged towers round it, takes their median height (P17-3). With each tagged building's own height hidden, this cut the mean error from 44.5 m to 20.6 m.
  - **Small campus structures** would have stood 17-30 m tall beside the Library and the teaching buildings. They are now two storeys (P17-1).
- **The longer credits** wrapped to two lines in the footer. The footer now has a short version; the full one is in the About panel.

How it was checked:
- 200 unit tests, 13 of them new:
  - the buildings round the campus stand off the campus and inside the frontier, each with a mapped footprint and a height with its source;
  - 97 % or more of them stand on the measured ground;
  - campus parts lie on their buildings, and a building with parts is as tall as its tallest part;
  - every other building is still one block at its old height;
  - the structures on the campus stay out of buildings and off roads, and covered ways are raised;
  - the reading of the data files, and the merged geometry keeps roofs and walls apart.
- The existing test that the mountain stays tall still passes. A check found no point of the relief grid drawn taller than before. `npm run build` passes; the main download grew by 12 KB gzipped (the larger relief grid).
- The smoke script at laptop, iPad and phone sizes: no console errors. Extra headless screenshots, all without console errors:
  - the overview by day and at night;
  - close-ups of the Teaching Complex, the Eighth College, Teaching A, the University Sports Hall and Diligentia College;
  - a low view across the Lower Campus towards the towers beyond it;
  - the phone overview.

### Prompt 18: white spots on the map
Verbatim, with how the AI read it: [prompts/18-white-spots-water-parks-trees.md](prompts/18-white-spots-water-parks-trees.md).

- **The owner asked:** "for any white spots on the map. If they are buildings pls add them in, if not assume it is a park and add tress and nature. However if it is a body of water, then make it a body of water", with a screenshot of the overview showing the sea of cloud round the campus. While the work was under way: "Once you are done. Update the ai log and readme. dont include any incomplete stuff. This should be the final thing that we edit".
- **The AI asked no questions.** The prompt says what to do in each case, so the AI checked each case against open data before drawing anything.

### Water, park and trees round the campus (done by the AI)

- **Data (D43).** The open land-cover map ESA WorldCover 2021 (10 m, CC BY 4.0) was read for the scenery box straight from ESA's public bucket. Only the window was downloaded, about 38 KB. Of the land the cloud mask covered inside the frontier, WorldCover shows 82 % as trees, 8.6 % as water, 4 % as grass or farmland, 2.8 % as built-up and 2.1 % as bare.
- **Buildings: none to add.** Every mapped footprint round the campus was already drawn (Prompt 17). The AI checked Overture's buildings theme for any other open source in the box: it holds only OpenStreetMap (1,186) and EABD (8,251) footprints there. No building was invented.
- **Water.** The lakes and rivers that OSM maps were already drawn under the cloud, and now show. WorldCover adds three ponds that OSM does not map (4,728 m² in all), drawn as water.
- **Park and nature.** Open land with no mapped building within 40 m is drawn as park ground, or as woods where WorldCover shows trees there. 11,357 low-poly tree clumps stand round the campus: 10,872 where WorldCover shows tree cover, including the hills, and 485 on the park land. They are clear of roads, paths, water, buildings and the campus, and stand on the ground as drawn. Which ground has trees follows the data; each tree's exact place is illustrative. They are one file loaded after the first frame (139 KB, 58 KB gzipped), with no shadows and no pointer handlers, so they are never selectable, searchable or routable. Phones draw 40 % of them.
- **Cloud.** The cloud now lies only towards the edge of the map, as asked in Prompt 13, still parted by the roads. Credits for ESA WorldCover are in the footer, the About panel and the README.

Problems found by the AI's own checks and fixed:
- **Trees too close to roads.** The first placement used a 5 m grid, so 5 trees stood 2.4-4 m from a road edge, and one stood 8 m from the campus outline. Each tree is now checked exactly against the roads, paths, water, buildings and campus outlines. That check removed 159 trees.
- **A broken fetch script from Prompt 17.** The AI's Prompt 17 change to `tools/fetch_eabd_footprints.py` put a line break inside a string, so the script no longer ran. It was fixed, and every script in `tools/` was checked to parse.
- **The first version of the new road test** measured every sampled tree against every road and timed out. It now measures only the roads near each tree.

How it was checked:
- 207 unit tests, 7 of them new:
  - the cloud is gone inside the frontier;
  - the park class is drawn and coloured;
  - the ponds lie off the campus and apart from the OSM water;
  - the trees are mostly where WorldCover shows trees, and credit their sources;
  - a sample of every 7th tree lies off the campus, inside the frontier, and clear of roads, rivers, water and buildings;
  - the ground the trees stand on matches the drawn ground and never lies above it.
- `npm run build` passes. The smoke script at laptop, iPad and phone sizes: no console errors. Extra headless screenshots, all without console errors:
  - the overview by day;
  - a wider view with the panel closed;
  - the same view at night;
  - a low view of the hill behind the Research Complex, where the trees stand on the slope.

### Prompt 18 follow-up: fewer trees, fewer still on the hills
Verbatim, with how the AI read it: the "Follow-up" section of [prompts/18-white-spots-water-parks-trees.md](prompts/18-white-spots-water-parks-trees.md).

- **The owner's feedback:** "For the last prompt. Please make it so there are less trees, this is currently too much. I also want you to lessen it more on the mountain terrains".
- **What the AI found:** two-thirds of the 11,357 trees (7,658) stood on the hills, 20 m or more above the campus base. Every tree-covered cell had a tree.
- **The change (P18-3):** a tree now stands in about half the tree-covered cells on low ground. On the hills that falls to 30 % of it, by the measured ground height. Park land goes from 30 % to 20 %. There are 3,671 trees in all: 1,794 on the hills instead of 7,658, and 1,877 on low ground instead of 3,699. The trees file shrank from 139 KB to 45 KB (20 KB gzipped). Phones now draw 60 % of the shorter list, which is still fewer trees than they drew before.

How it was checked:
- 208 unit tests. The new one checks that the share of tree-covered ground with a tree on the hills is less than half of the share on low ground; the build measures 15 % on the hills and 46 % on low ground.
- `npm run build` passes. The smoke script at laptop, iPad and phone sizes: no console errors. Headless screenshots of the overview and of the hill behind the Research Complex show scattered trees on the hills.
