# AI Collaboration Log after the submission: CUHK-SZ Wayfinder

Work done from 7 December 2026, after the project was submitted to the 2026 AI Vibe Coding Competition on 6 December (the submitted version is commit `40d7f11`, pushed at 23:32 on 6 December). The log of the work up to the submission is [AI_COLLABORATION_LOG.md](AI_COLLABORATION_LOG.md). The same rules apply: prompts are kept **verbatim** in [docs/prompts/](prompts/), and this log records only what actually happened.

**AI tool:** Claude Code (Anthropic), model Claude Opus 5.5, running in the VS Code extension on the developer's Windows laptop.

---

## Session 3: 2026-12-07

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

## Session 4: 2026-12-14 and 2026-12-15

### Prompt 19: sound for the demo video, and an Android app to download
Verbatim, with the AI's questions and how the AI read it: [prompts/19-sound-and-android-app.md](prompts/19-sound-and-android-app.md).

- **The owner asked:** on 14 December, for a short demo video of the app for their portfolio, then for it to be cut to 10-15 seconds. On 15 December: "Please make the video demo have some sound and background music that suits the video. Then I want you to make a downloadable apk file on the web for users to download and use. Once you are done then you can push to git. Any questions?"
- **The AI asked three questions, and the owner chose the recommended option each time:** install Java and the Android tools on the laptop and build there; publish the APK as a GitHub Release with a download button in the web app; and music composed in code.
- **While the AI was working, the owner added:** "https://github.com/Michalentz/CUHKSZ-Wayfinder just to add this is the github link now".

### The demo video and its sound (done by the AI; the video is kept outside the repository)

- **Recording.** The built app ran in headless Edge on the laptop's graphics card and was recorded frame by frame at 60 frames a second: the page's clock, timers, animation frames and CSS animations were stepped by hand, so every frame is exactly 1/60 s after the last. The demo clock was set to 11:50 and 17:05 on Monday 14 December. Five scenes: the campus in 3D, searching for the library, following a simulated Line 2 bus, walking and bus directions, and "Play the day" into night. Only a pointer, a click ripple and short captions were drawn over the app. The app's notice that bus positions are simulated shows in the bus scene. There are two cuts, of 29 s and 13.35 s. The short one runs at double speed, except for the camera flights.
- **Sound.** An original track made in code with Python, NumPy and SciPy: about 108 beats a minute in D major, with soft chords, a plucked arpeggio with an echo, bass and light drums that drop out for the night scene. Clicks, key ticks and whooshes are placed on the frames where the video shows a click, a key or a camera flight. The track loops seamlessly with the picture. The AI cannot listen, so it checked the sound from a waveform and a spectrogram: the sounds line up with the video, and the peak is about −5 dBFS, with no clipping.

Problem found by the AI's own checks and fixed:
- **A jerky zoom.** A scan of the video for jumps found ten steps 0.1 s apart while the view zoomed in on the bus. The map control zooms a fixed 5 % for each mouse-wheel event, however small. For the recording only, the recorder gave the page it loaded a smaller step for each event, so the zoom is smooth. The app itself was not changed.

### Android app (done by the AI)

- **Tools (installed in the owner's user folder, with no admin rights):** the Microsoft Build of OpenJDK 21, checked against its published SHA-256, and Google's Android command-line tools, checked against their SHA-1, with Android platform 37 and build tools 37.0.0. Installing them accepted Google's Android SDK licence. Google has replaced `sdkmanager` with a new `android` command, which the AI used.
- **The app (D44).** Capacitor 9.2 puts the same built web app inside the APK and shows it in Android's WebView, so it works offline and sends nothing anywhere. "My location" asks for Android's location permission only when tapped, and the position stays on the phone. The APK is version 1.0.0, for Android 8.0 and newer, 2.1 MB, and asks only for internet and location. The icon and launch screen use the website's pin. The AI's choices are P19-1 to P19-6 in `docs/SOURCE_AUDIT.md`.
- **Signing.** A new release key, kept by the owner outside the repository. Gradle builds the APK unsigned and `apksigner` signs it, so no key or password is written into the Android project.
- **Download button.** The About panel of the web app has an "Android app" card with **Download the APK** (安卓应用, 下载 APK), linking to the file in the newest GitHub Release. It is hidden inside the Android app.
- **Published.** After the push, the AI published the APK as the public GitHub Release `android-v1.0.0`, through GitHub's API with the login git uses (the `gh` tool is not installed). The release notes carry the bus notice and the prototype notice. The button's link, downloaded without logging in, gave back the same file (same SHA-256).
- **Line endings.** `.gitattributes` stores every file with Unix line endings, which can break Windows batch files such as `android/gradlew.bat`, so `*.bat` and `*.cmd` now check out with Windows line endings.
- **The renamed repository.** The local copy still pointed at the old name, CUHK-VR; its address was changed to CUHKSZ-Wayfinder (the old one redirects). GitHub had one commit the local copy did not: the owner's "Correction", which removed the "Session 3" heading from the main log. The split of the log had already moved that heading here, so the AI replayed its six unpushed commits on top of the owner's commit, and the files came out exactly as before.

How it was checked:
- 208 unit tests pass. `npm run build` passes. The smoke script at laptop, iPad and phone sizes: no console errors. Headless screenshots of the About panel on a laptop in English and on a phone in Chinese show the card and the right link, with no console errors.
- The APK: `apksigner` verifies the signature (schemes v2 and v3), `aapt2` shows the package name, version, minimum Android version and the three permissions, and the listing shows the web app's files inside. **The APK was not run on a phone or an emulator,** because the laptop has neither.

### Prompt 20: navigation from your location, and an outro, in the demo video
Verbatim, with the AI's questions and how the AI read it: [prompts/20-demo-navigation-and-outro.md](prompts/20-demo-navigation-and-outro.md).

- **The owner asked:** "for the demo video i want you to continue and show the process of the google maps like feature where when you press go it depends on your location. Then once the video ends, please make an motion graphic outro of cuhksz wayfinder. Any questions?"
- **The AI asked two questions.** The owner chose to add both to both videos, making them longer (the AI's recommendation), and an outro with only the name and the logo (not the AI's recommendation, which added a tagline).

### The navigation scene and the outro (done by the AI; the video is kept outside the repository)

- **Navigation scene.** Recorded the same way as the other scenes, at 11:50 on Monday 14 December. It uses the app's labelled demo location, on the lawn between the Student Centre and the Zhang Ling Bin Building, with Teaching C as the destination. The app filled in "My location" as the start by itself. The scene shows pressing **Start navigation**, the view turning to face along the route, and **Demo: walk the route**. The directions change at the right turn and the left turn, and the scene ends on "You have arrived at Teaching C". The app's notices stay on screen: the demo location, the demo walk at about four times walking speed, and the bus notice. In the videos the walk is also time-lapsed, eight times in the long video and sixteen times in the short one, with short ramps in speed. The scene comes after the directions scene and before the night scene.
- **A change for the recording only.** The demo walk moves the dot 3 m every half second, so in a video it hops. For the recording, the page was given steps of 0.1 m every sixtieth of a second. The speed is the same, but the dot glides. The app itself was not changed, as with the zoom fix.
- **Outro.** An animation written in HTML and SVG and drawn frame by frame at 60 frames a second, on a night-blue background:
  - The campus map draws itself outwards from the blue dot. Its paths, roads, buildings and water are the app's own OpenStreetMap-based map data.
  - The route from the scene is traced to Teaching C. The AI ran the app's own route planner outside the repository to get it: 231 m, against the app's "230 m".
  - The destination turns into the app's pin, which moves aside for "CUHK-SZ Wayfinder".
  - It lasts 5 s in the long video. In the short one it lasts 3.95 s and plays 1.25 times as fast.
- **Sound.** A soft chime when the directions change and a three-note chime on arrival. The music's bars are now timed to the moment the pin lands in the outro: two bars build into it (ii–V in D major), a bell chord and a soft low boom land with the pin, the music stays calm under the name, and the drums come back as the video loops to its start.
- **Lengths.** The short video went from 13.35 s to 22.98 s, and the long one from 29.12 s to 43.63 s. Both are a little longer than the AI's estimates of about 20 s and 40 s.

Problems found by the AI's own checks and fixed:
- **A caption too short to read.** In the short video, "Navigate from where you are" showed for about 0.3 s, so that part now plays at normal speed.
- **A name shown too briefly.** In the short video the complete name showed for about half a second before the loop, so the short outro plays faster and holds the name for about a second.

How it was checked:
- A scan of both videos for jumps and stalls. The only new jump is the app closing its panel when **Start navigation** is pressed. The rest are panel and dialog changes, as before, and the first frame of the loop's dissolve.
- Contact sheets of the new scene and the outro.
- Each audio track checked by section: −19.5 to −21 dBFS on average, peaks −4.4 and −4.6 dBFS. A spectrogram shows the build and the bell landing with the pin. The AI cannot listen, so the sound was checked only by measurement.

### Prompt 20 follow-up: the ending repeated
Verbatim, with how the AI read it: the "Follow-up" section of [prompts/20-demo-navigation-and-outro.md](prompts/20-demo-navigation-and-outro.md).

- **The owner's feedback:** "fix the ending of the video, for some reason it repeats".
- **What the AI found:** both videos were built to loop without a seam. In the last 0.5 s (short video) or 0.7 s (long video), the outro dissolved back into the opening shot, with its caption "Explore the whole campus in 3D". The music was rendered round a loop, so its drums came back over that dissolve. Watched once, the end looked like the video starting over.
- **The change:**
  - Each video now starts on the first frame of the opening shot and ends on the name. The complete name stays on screen for about 1.5 s in the short video and 2 s in the long one.
  - The music starts on a downbeat at the first frame, and the pin still lands on a downbeat. After that, the last D major chord rings under the name and fades to silence over the final 0.7 s. The echo and reverb no longer wrap round from the end to the start.
  - The videos are now 23.48 s and 44.33 s long.

How it was checked:
- The first and last frames of all four files: the opening shot and the name.
- The last 10 ms of each soundtrack are below −80 dBFS.
- A scan for jumps finds only the same panel and dialog changes as before.

## Session 5: 2026-12-16

### Prompt 21: buses going your way during navigation, the Teaching Complex stop, and the paved slope by Liwen Hall
Verbatim, with how the AI read it: [prompts/21-navigation-buses-stop-and-plaza.md](prompts/21-navigation-buses-stop-and-plaza.md).

- **The owner asked:** "I want you to show busses that are also travelling the same direction so the user can also choose when they are in the menu after they press start navigation".
- **While the AI was working, the owner added,** with a marked screenshot: "once you are done with that, theres a slight adjustment. The teaching complex station should be in the position where i marked". Then: "Once all of this is done, push to git".
- **Before the push, the owner added,** with a screenshot: "one last thing before you push to git, this pathway is filled, not zip zagged and theres the CUHK logo on the ground carved". The owner also gave the repository's address, which is this checkout's `origin`.
- The AI asked no questions.

### Buses going your way (done by the AI)

- **The navigation panel** has a new row, "Buses going your way" (同方向的校巴). It shows **Walk**, then the same bus options as "Ways to go" in the Directions panel (D27). Each card gives the line, the time at the stop, the stop and the arrival time, and the fastest is tagged. Picking a card changes the route being followed at once and leaves the camera as it is. Lines running now with no published times, such as Line 3, are dashed cards that read "Running · no times" and cannot be picked. The row is hidden on the bus and on arrival (D45).
- **Following the clock.** The Directions panel, which planned the trip again every 30 s, is closed during navigation. The navigation view now does this itself: every 30 s while walking, and once a chosen bus has left its stop, but not while you are going to a chosen bus or waiting for it (`clockReplanDue` in `src/services/routeView.ts`, with a unit test).
- **No new transport data.** The options come from the trip planner that was already there.

### The Teaching Complex stop (done by the AI)

- The stop's anchor in `data-raw/routes/owner_route_map_2026-12-04.json` moved to the point the owner marked: just past the bend at the Teaching Complex's east corner, towards the East Gate, about 75 m along the road from where it was. `tools/build_routes.py` rebuilt the stops. A programmatic comparison showed that only the two Teaching Complex platforms changed (D46).

### The paved slope and its carving (done by the AI)

- **What OSM maps there:** a zig-zag wheelchair ramp (way 732726584) with a straight flight of steps (way 1551981934) through its corners. Both were drawn as thin paths on grass.
- **The change:** a new kind of owner correction, `pavedAreas` in `data-raw/osm/owner_corrections.json`, read by `tools/osm_corrections.py` and `tools/build_geography.py`. The map now draws the convex hull of the ramp's and the steps' points as one paved area, and no longer draws the two as paths. The paving follows the slope inside the area, not only along its edge (D47).
- **Walking directions are unchanged.** They still follow the ramp and the steps as OSM maps them (D25). The later build steps were re-run: the walking network came out identical, and the building and scenery outputs differed only in their dates, so those files were left as committed.
- **The carving:** a medallion 14.6 m across in the middle of the paved area, drawn on a canvas at start-up. It reads "CUHK" and "SHENZHEN", with "THE CHINESE UNIVERSITY OF HONG KONG" and "香港中文大學（深圳）" round the band, cut into the paving. It is the university's name, not a copy of its emblem artwork. Its place, size and lettering are the AI's (§7.9, P21-5). It is never selectable or searchable.

Problems found by the AI's own checks and fixed:
- **A class that does nothing.** The dashed outline of the untimed cards first used `ring-dashed`, which is not a Tailwind class. It became a dashed border.
- **Overlapping inscriptions.** At first the English inscription was longer than half the ring and ran into the Chinese one on both sides. Each now shrinks to fit its half of the ring, with a small diamond in each gap.

How it was checked:
- **Navigation, demo time 10:00 on Tuesday 15 December**, from a demo location near the colleges to the University Library, on a laptop (1280 × 800) and a phone (390 × 844). The row showed:
  - Walk, arriving 10:25;
  - Line 2 from College at 10:04, arriving 10:10 (chosen, fastest);
  - Line 1 from College at 10:06, arriving 10:17;
  - Line 3 as running with no times.

  Picking Walk changed the banner to the walking route. The row scrolls sideways on the phone. No console errors.
- **The same in Chinese** on the laptop. The script could not find the language switch in the phone layout, so Chinese was checked only at laptop size.
- **Screenshots of the map:** the Teaching Complex stop on the stretch past the bend, and the paved area at 11:00, 15:30 and 19:30. Enlarged, the carving reads the right way round, upright looking up the steps.
- **Tests and builds:** 211 unit tests pass, including new ones for the paved area, the walking network and the re-planning rule. `npm run build` passes. The smoke script at laptop, iPad and phone sizes: no console errors.

## Session 6: 2026-12-17

### Prompt 22: the WeChat Mini Program
Verbatim: [prompts/22-wechat-mini-program.md](prompts/22-wechat-mini-program.md). The AI asked no questions.

### What the AI did
- Copied the project (from its last commit) to a separate folder and worked only there.
- Added `wechat/`: a native Mini Program without `<web-view>` that reuses the website's scene, UI components, data, simulation and trip planner. A small React renderer draws the UI through WXML; Tailwind is compiled to WXSS; three.js r162 runs on WeChat's WebGL 1 canvas; the scenery is a subpackage. Browser APIs are replaced in `wechat/src/platform.ts` (the table is in `wechat/README.md`).
- Changed shared code only where WeChat needed it: platform functions for timers, portals, document listeners, focus and speech, and a `transpose` written out for WebGL 1. No transport data changed.
- Added WeChat's privacy consent sheet and the location permission flow.

### How it was checked
- An end-to-end harness (`wechat/test/run.mjs`) runs the minified build with browser globals removed: phone, directions and navigation, iPad portrait in Chinese, iPad landscape. All checks pass. It caught and the AI fixed: lost focus in the directions field, a stale tap timing, data sent for unchanged fields.
- 21 unit tests for the Mini Program code, the website's 211 tests, both type checks, the web build and the website smoke test pass.
- Not checked by the AI: WeChat Developer Tools or a real phone.

### In WeChat Developer Tools
The owner opened the project in DevTools and reported three problems (verbatim prompts in the same file). The AI found the causes with the owner's screenshots and by reading DevTools' installed scripts:
- "app.json not found": the owner imported the project's root folder. The AI added a `project.config.json` there that points to `wechat/miniprogram/`.
- The scenery was missing: DevTools' "ignore unused files" left out the scenery data, which is loaded at run time. The AI turned that setting off and made the scenery page require its data.
- The UI was hidden: in DevTools every canvas is a browser canvas in a window laid over the simulated page. The AI's first fix copied the frames onto a 2D canvas; the owner's next screenshot showed it failed, and DevTools' scripts showed that 2D canvases are drawn over the page too. The second fix, used in the simulator only, draws the scene off screen and sends about 12 frames a second to an `<image>` under the UI (`wechat/src/scene/frames.ts`). Phones keep the WebGL canvas.
- The harness got a simulator scenario that works the way DevTools' scripts do (no canvas on the page, frames to an image). It checks that the image shows the map, that the UI is on top, and that a drag pans the map. All 60 checks pass. The second fix has not yet been confirmed in DevTools.

### The folder is lost and rebuilt
- The owner deleted the project in DevTools and imported the folder again. The delete removed the folder's files (they were not in the Recycle Bin), and DevTools filled the empty folder with its starter project.
- At the owner's request the AI rebuilt the copy in the same folder. The folder is now a git worktree of the website repository on a new branch, `wechat-mini-program`, at the commit the copy was made from (57924a9). The AI replayed, in order, the file changes it had recorded in the session (the files it wrote, its edits and its scripted changes), with test runs left out. The first replay passed commands to Git Bash as arguments, and Windows' quoting dropped backslashes, so the AI reset the folder and replayed again with each command run from a file. Every build in the second replay gave the same package sizes as the first time.
- The checks after the rebuild: the website's 211 tests, the 21 Mini Program unit tests, both type checks and the build (core.js 1661 KB, main package 1791 KB of 2048 KB) give the same results as before. The end-to-end harness passed 59 of 60 checks in each full run. The check that failed was a different one each time: the simulator's drag, the simulator's frame count, the iPad's frame count. All three are frame-rate thresholds, and the harness drew slowly while the computer was busy. Run alone, each scenario passed. The AI made the two simulator checks wait for the slow frames instead of using a fixed wait or minimum.
- The owner chose the branch: when asked where to push, they picked a new branch in the website repository.
