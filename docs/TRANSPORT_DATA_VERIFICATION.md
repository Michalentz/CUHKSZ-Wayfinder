# Transport Data Verification: CUHK-SZ Wayfinder

**Milestone 1 deliverable**, 2026-12-04. Companion to [SOURCE_AUDIT.md](SOURCE_AUDIT.md), which defines the source IDs (S1–S11) used here.

> Shuttle positions in this app are **simulated** from published schedules and estimated journey times. They are **not** live GPS locations. Simulation IDs such as `L1-SIM-01` are not official fleet numbers.

---

## 1. Status legend

| Status | Meaning |
|---|---|
| `VERIFIED_IN_PRIMARY_TIMETABLE` | Appears in the current central timetable S4 (effective 2026-09-01) |
| `VERIFIED_IN_SECONDARY_OFFICIAL_SOURCE` | Appears in another university source that could be retrieved, but not in S4 |
| `CONFLICTING_INFORMATION` | Retrieved sources disagree; the differences are listed below |
| `REQUIRES_MANUAL_CONFIRMATION` | Needs someone on campus, or the transport office, to confirm |
| `SUPERSEDED` *(added)* | Was in an earlier official timetable (S4a, effective 2025-08-23) but is absent from S4 |
| `SOURCE_UNREACHABLE` *(added)* | The cited source could not be retrieved; content is known only from the project brief |
| `TRIAL` *(added, informational)* | S4 itself labels the service a trial operation |

---

## 2. Current official timetable (S4, effective 1 September 2026), transcribed

Transcribed from the single bilingual image on https://www.cuhk.edu.cn/en/page/492 (identical on /zh-hans/page/492). `⇔` = both directions; `⇨` = one way.

### 2.1 Working & Exam Days (校园穿梭巴士工作及考试日服务时刻表)

| Line | Stops (EN) | Stops (ZH) | Frequency | Service hours | Departure times | First / Last |
|---|---|---|---|---|---|---|
| **1** | (Departure Stop) Staff Residence ⇔ College ⇔ School of Music ⇔ Research Complex - University Sports Hall ⇔ Dao Yuan Building East ⇔ Zhang Ling Bin Building ⇔ Teaching Complex ⇔ Conference Complex (Returning Stop) | （始发站）教职员宿舍 ⇔ 书院 ⇔ 音乐学院 ⇔ 科研楼·体育馆 ⇔ 道远楼东 ⇔ 张灵斌楼 ⇔ 综合教学楼 ⇔ 会议楼（返程站） | Every 5 min | 07:00–22:00 | :00, :05, :10, :15 … | 07:00 / 22:00 |
| **1** (late) | (One Way) Conference Complex ⇨ Teaching Complex ⇨ Zhang Ling Bin Building ⇨ Dao Yuan Building East ⇨ Research Complex - University Sports Hall ⇨ School of Music ⇨ College ⇨ Staff Residence (Terminal) | （单程）会议楼 ⇨ 综合教学楼 ⇨ 张灵斌楼 ⇨ 道远楼东 ⇨ 科研楼·体育馆 ⇨ 音乐学院 ⇨ 书院 ⇨ 教职员宿舍（终点站） | Every 15 min | 22:15–24:00 | 22:15, 22:30, 22:45, 23:00, 23:15, 23:30, 23:45, 24:00 | 22:15 / 24:00 |
| **1-Support / 1号支援** (trial from 7 Sep / 9月7日起试运行) | (Departure Stop) Staff Residence ⇔ College (Return Only) ⇔ School of Music ⇔ Research Complex - University Sports Hall ⇔ Dao Yuan Building East ⇔ Zhang Ling Bin Building ⇔ Teaching Complex ⇔ Conference Complex (Returning Stop) | （始发站）教职员宿舍 ⇔ 书院(仅返程) ⇔ 音乐学院 ⇔ 科研楼·体育馆 ⇔ 道远楼东 ⇔ 张灵斌楼 ⇔ 综合教学楼 ⇔ 会议楼（返程站） | Flexible, "approximately every 8 to 10 minutes" (约 8-10 分钟/班次) | 07:40–09:00, 09:30–10:30, 11:30–13:50, 14:30–15:30, 16:00–17:00, 17:30–19:30 | Not fixed (发车时间不固定) | n/a |
| **2** | (Departure Stop) Staff Residence ⇔ College ⇔ School of Music ⇔ Research Complex - University Sports Hall ⇔ Student Centre/Shaw College (Return Only) ⇔ University Library (Returning Stop) | （始发站）教职员宿舍 ⇔ 书院 ⇔ 音乐学院 ⇔ 科研楼·体育馆 ⇔ 学生中心/逸夫书院 (仅返程) ⇔ 大学图书馆（返程站） | Every 5 min | 07:03–23:58 | :03, :08, :13, :18 … | 07:03 / 23:58 |
| **3 Meet-Class Service / 高峰线** | (Departure Stop) Staff Residence/College ⇔ School of Music ⇔ Zhang Ling Bin Building (Returning Stop) | （始发站）教职员宿舍/书院 ⇔ 音乐学院 ⇔ 张灵斌楼（返程站） | Flexible, "depart when they are full" (坐满即走) | 07:40–09:00, 09:30–10:30, 11:30–13:50, 14:30–15:30, 16:00–17:00, 17:30–19:30 | Not fixed (发车时间不固定) | n/a |

### 2.2 Weekends & Public Holidays (校园穿梭巴士周末及法定节假日时刻表)

| Line | Stops | Frequency | Service hours | Departure times | First / Last |
|---|---|---|---|---|---|
| **1** | Same as working days | Every 5 min | 07:00–22:00 | :00, :05, :10, :15 … | 07:00 / 22:00 |
| **1** (late) | Same one-way sequence as working days | Every 15 min | 22:15–24:00 | 22:15 … 24:00 | 22:15 / 24:00 |
| **2** | Same as working days | Every 5 min | 07:03–23:58 | :03, :08, :13, :18 … | 07:03 / 23:58 |

**Not listed on weekends and public holidays:** Line 1-Support, Line 3.
**Not listed at all:** Line 4, Line 1A, any "Express" line.

---

## 3. Route-by-route comparison

Columns: **S4** = current central timetable (2026-09-01) · **S4a / brief** = archived central timetable (2025-08-23), which the brief copied · **S5 / brief** = Tencent Lab page, *unreachable*, contents known only from the brief · **S6** = Minerva guide (undated).

### 3.1 Line 1: Main Campus Route

| Aspect | S4 (current) | S4a / brief (2025) | S6 |
|---|---|---|---|
| Sequence | Staff Residence ⇔ College ⇔ **School of Music** ⇔ Research Complex - University Sports Hall ⇔ Dao Yuan Building East ⇔ **Zhang Ling Bin Building** ⇔ Teaching Complex ⇔ Conference Complex | Staff Residence ⇔ College ⇔ Research Complex - University Sports Hall ⇔ Dao Yuan Building East ⇔ **Teaching D** ⇔ Teaching Complex ⇔ Conference Complex | n/a |
| Working days | Every 5 min 07:00–22:00 | Every 5 min 07:00–22:00 | Same as S4 |
| Weekends / PH | **Every 5 min** 07:00–22:00 | Every 10 min 07:00–22:00 | "Same as weekdays" |
| Late one-way | **Every 15 min, 22:15–24:00** (8 trips) | Every 30 min, 22:30–24:00 (4 trips), "via School of Music" | Every 30 min 22:30–24:00 (matches 2025) |
| **Status** | `VERIFIED_IN_PRIMARY_TIMETABLE` | `SUPERSEDED` | `CONFLICTING_INFORMATION` (out of date) |

### 3.2 Line 1-Support (1号支援)

| Aspect | S4 (current) | Other sources |
|---|---|---|
| Sequence | Same as Line 1, except **College is Return Only** | Not mentioned anywhere else |
| Days | Working & exam days only | n/a |
| Departures | Flexible, about 8–10 min, during six peak periods | n/a |
| **Status** | `VERIFIED_IN_PRIMARY_TIMETABLE` + `TRIAL`; still running = `OWNER_CONFIRMED` (4 Dec 2026, D14) | |

### 3.3 Line 2: Library Route

| Aspect | S4 (current) | S4a / brief (2025) | S6 |
|---|---|---|---|
| Sequence | Staff Residence ⇔ College ⇔ **School of Music** ⇔ Research Complex - University Sports Hall ⇔ Student Centre/Shaw College (**Return Only**) ⇔ University Library | Same without School of Music; Student Centre/Shaw College return only | n/a |
| Working days | **Every 5 min, 07:03–23:58** (:03, :08 …) | Every 10 min, 07:05–23:55 (:05, :15 …) | Every 5 min 07:03–23:58 (matches S4) |
| Weekends / PH | **Every 5 min, 07:03–23:58** | Every 10 min, 07:05–23:55 | "Holidays: 07:05–22:05 every 10 min; 22:10–24:00 every 5 min" (matches neither) |
| **Status** | `VERIFIED_IN_PRIMARY_TIMETABLE` | `SUPERSEDED` | `CONFLICTING_INFORMATION` |

### 3.4 Line 3

The brief says Line 3 must not be omitted, and it isn't: it is in the **current primary** timetable. But the current Line 3 is a **different service** from the "Express Route" in the brief.

| Aspect | **S4 (current): Meet-Class Service / 高峰线** | S5 / brief: Express Route / 快线 | S6 |
|---|---|---|---|
| Sequence | **Staff Residence/College ⇔ School of Music ⇔ Zhang Ling Bin Building** | Staff Residence 2 ⇄ College Bus Station ⇄ Sports Hall ⇄ University Main Square | "departing from Staff Residence and returning to **Teaching Building D**" |
| Weekday periods | 07:40–09:00, 09:30–10:30, 11:30–13:50, 14:30–15:30, 16:00–17:00, 17:30–19:30 | 07:40–10:30 flexible (skips Staff Residence 2); **11:30–14:00 and 17:30–20:00 every 8 min** | 7:40–9:00, 9:30–10:30, 11:30–12:30, 12:50–13:50, 14:30–15:30, 17:30–19:00 |
| Departures | Flexible: "depart when they are full" | Flexible at peak, fixed 8-min intervals otherwise | "first-come-first-served" |
| Weekends / PH | **Not operated** | 08:00–00:00 every 8 min | "operates on teaching days" |
| **Status** | `VERIFIED_IN_PRIMARY_TIMETABLE` (route and periods; departures flexible) | `SOURCE_UNREACHABLE` + `CONFLICTING_INFORMATION` | `CONFLICTING_INFORMATION` |

**Owner, 4 Dec 2026 (D12, D15; conflict C13):** Line 3 drives Line 1's whole road. Going down it stops at Staff Residence, College (both: "Staff Residence/College" is two stops), School of Music and Zhang Ling Bin Building. Going up it stops at every Line 1 stop. The timetable lists only the four stops, so the extra up stops are marked as disputed and can be switched off.

App display rule (from the brief, still applies): during the S4 periods, show **"Flexible departure — buses depart when full."** No exact departure times and no exact ETAs. Any animated Line 3 bus is labelled *illustrative*.

### 3.5 Line 4: College South Route

| Aspect | S4 (current) | S4a / brief (2025) |
|---|---|---|
| Listed? | **No** | Yes |
| Sequence | n/a | Staff Residence ⇔ College South ⇔ School of Music ⇔ Research Complex - University Sports Hall ⇔ Dao Yuan Building East ⇔ Teaching D ⇔ Teaching Complex ⇔ Conference Complex |
| Schedule | n/a | Working days every 10 min 07:01–22:01 (:01, :11 …); weekends every 15 min 07:01–22:01 (:01, :16, :31, :46) |
| **Status** | n/a | **`SUPERSEDED`** |

Observation: everything Line 4 used to provide, except the College South stop, is now covered by Line 1, since Line 1 gained School of Music. That suggests Line 4 was merged into Line 1. **This is an inference, not stated by any source.**

### 3.6 Line 1A: Peak Service

| Aspect | S5 / brief |
|---|---|
| Sequence | College Bus Station / College Temporary Station ⇄ Sports Hall ⇄ University Main Square ⇄ Teaching D ⇄ Teaching B |
| Period | 07:40–10:30, flexible, departs when full |
| **Status** | `SOURCE_UNREACHABLE` + `REQUIRES_MANUAL_CONFIRMATION`. Stored as a separate supplementary record and **never shown as active** unless verified (per the brief). |

Note: Line 1-Support has the same "flexible peak" character and also starts at 07:40. It may be the official successor to Line 1A. **Unproven; do not merge.**

---

## 4. Stop inventory

**No stop has an official coordinate, and OpenStreetMap has no shuttle stops.** The *anchor building* columns give verified OSM footprint centroids (WGS-84), **not** stop positions. Stop coordinates will be provisional (`PROVISIONAL_DERIVED`: the nearest drivable road point to the anchor) until verified on site.

### 4.1 Stops in the current timetable (S4)

**Update after Prompt 03 (owner's route map):** every stop is a pair, one on each side of the road, and each direction uses the stop on its right. Stop positions are now derived from the owner's drawing on the official map. Each is snapped to the matching OSM road at the landmark the owner marked, on the right-hand side for its direction, with `coordinateConfidence: "OWNER_ROUTE_MAP_SNAPPED_TO_OSM"`. The official map is not to scale, so positions along the road are approximate (roughly ±20 m). The route itself follows OSM roads.

| Stop ID | EN (S4) | ZH (S4) | Served by (direction) | Anchor (OSM) | Anchor centroid lat, lon | Location notes |
|---|---|---|---|---|---|---|
| `staff-residence` | Staff Residence | 教职员宿舍 | L1 ⇔ origin; L1-late terminal; L1S origin; L2 origin; L3 origin (as "Staff Residence/College") | Staff Residence 1–5: way/654203144, 654203143, 654203142, 654203141, 1280431226 | SR2: 22.694313, 114.195655 | S6: Minerva residents walk "through the Seventh College" (way/1280431228, 22.694633, 114.196704) from this stop |
| `college` | College | 书院 | L1 ⇔; L1-late; **L1S return only**; L2 ⇔; L3 (combined with Staff Residence) | No single building | n/a | **Ambiguous (G2):** VR scene "Roundabout at College Station" vs S6 "College Stop … lift from B3 to Level 1 of Minerva College" |
| `school-of-music` | School of Music | 音乐学院 | L1 ⇔; L1-late; L1S ⇔; L2 ⇔; L3 ⇔ | Eighth College way/1551687665; Middle Campus North Gate node/14114486461 | 22.687870, 114.200748; gate 22.687823, 114.201251 | Official map paints "BUS" on University Drive beside the Eighth College. **Owner (D18, D22):** both stops come before the North Gate of MUS & The Eighth College, on its Upper Campus side, facing each other across the road; platforms at 22.688016, 114.201050 (down) and 22.688070, 114.201107 (up), 25 m (assumed) before the gate road as seen going down |
| `research-sports-hall` | Research Complex - University Sports Hall | 科研楼·体育馆 | L1 ⇔; L1-late; L1S ⇔; L2 ⇔ | Research Complex way/330000559; University Sports Hall way/544022521 | 22.688656, 114.204435; 22.687875, 114.205755 | Name suggests a stop between the two buildings |
| `dao-yuan-east` | Dao Yuan Building East | 道远楼东 | L1 ⇔; L1-late; L1S ⇔ | Dao Yuan Building way/330000555 | 22.688684, 114.207175 | East side of the building |
| `zhang-ling-bin` | Zhang Ling Bin Building | 张灵斌楼 | L1 ⇔; L1-late; L1S ⇔; **L3 returning stop** | OSM tags it as **"Teaching D / 教学楼D"**: way/544063810 | 22.691270, 114.208857 | Formerly the "Teaching D" stop. Teaching D is the wing nearest Teaching C (owner-confirmed, §5) |
| `teaching-complex` | Teaching Complex | 综合教学楼 | L1 ⇔; L1-late; L1S ⇔ | Teaching Complex way/1162754688 | 22.693490, 114.211137 | OSM has one footprint for Tx A–D |
| `conference-complex` | Conference Complex | 会议楼 | L1 returning stop; **L1-late origin**; L1S returning stop | Not named in OSM. Nearby: RRS Int'l Conference Centre way/556004691; Liwen Hall way/1162754685; mini-roundabouts node/6861210128, node/6861210145 | ICC 22.694142, 114.209804 | Cx I / Cx II appear on the official map near the East Gate |
| `student-centre-shaw` | Student Centre/Shaw College | 学生中心/逸夫书院 | S4: **L2 return only**. Owner (Prompt 03): L2 stops at the **Student Centre going down** and at **Shaw College going up** (conflict C12) | Student Centre way/556004687; Shaw College A way/675768172 | 22.691476, 114.207527; 22.690595, 114.206957 | Two physical stops sharing one timetable name. The simulation follows the owner (D9). |
| `university-library` | University Library | 大学图书馆 | L2 returning stop | University Library way/544063811; entrance node/5259253228 | 22.692299, 114.208229 | |

### 4.2 Stop names from superseded or unreachable sources (records kept, not simulated)

| Stop ID | Name | Source | Status | Possible relation to current stops |
|---|---|---|---|---|
| `teaching-d` | Teaching D (教学楼D) | S4a L1/L4; S5 L1A; S6 L3 | `SUPERSEDED` | **Probable alias of `zhang-ling-bin`** (§5) |
| `college-south` | College South | S4a L4 | `SUPERSEDED` | Unknown location; Chinese name not available in the retrieved sources |
| `staff-residence-2` | Staff Residence 2 | S5 L3 Express | `SOURCE_UNREACHABLE` | Possibly a stop at Staff Residence 2 (way/654203143). Not merged |
| `college-bus-station` | College Bus Station | S5 L3X, L1A | `SOURCE_UNREACHABLE` | Possibly `college`. **Not merged** (brief forbids assuming) |
| `college-temporary-station` | College Temporary Station | S5 L1A | `SOURCE_UNREACHABLE` | Unknown |
| `sports-hall` | Sports Hall | S5 L3X, L1A | `SOURCE_UNREACHABLE` | Possibly `research-sports-hall`. Not merged |
| `university-main-square` | University Main Square | S5 L3X, L1A | `SOURCE_UNREACHABLE` | The VR "Main Square" is the plaza between Teaching A/B and the Administration Building, **east** of Dao Yuan Building, so it is probably **not** `dao-yuan-east`. Not merged |
| `teaching-b` | Teaching B | S5 L1A | `SOURCE_UNREACHABLE` | Teaching B building way/544063808 (22.692097, 114.209812) |

---

## 5. Alias analysis: "Teaching D" vs "Zhang Ling Bin Building"

The brief only allows merging names with sufficient geographical or official evidence. Evidence collected:

| # | Evidence | Type | Supports alias? |
|---|---|---|---|
| A1 | Line 1 sequence: 2025 "… Dao Yuan Building East ⇔ **Teaching D** ⇔ Teaching Complex …"; 2026 "… Dao Yuan Building East ⇔ **Zhang Ling Bin Building** ⇔ Teaching Complex …" | Official (S4a vs S4), same position | Yes |
| A2 | Line 3: S6 says it returns to "Teaching Building D"; S4 says its Returning Stop is "Zhang Ling Bin Building" | Official (S6 vs S4) | Yes |
| A3 | The official May 2026 map labels Teaching A, B and C, has **no Teaching D**, and labels **Zhang Ling Bin Building** in the block just west of Teaching C, south of the Student Centre | Official (S2) | Yes |
| A4 | OSM's footprint tagged **"Teaching D / 教学楼D"** (way/544063810) is in exactly that block: between Lee Yin Yee Building and Teaching C, south of the Student Centre | Geographic (S7) | Yes |
| A5 | The VR tour has a scene "Corridor between **SC** and **TD**" (Student Centre and Teaching D). In A3/A4 the two buildings are adjacent | Official (S1) | Consistent |
| A6 | No published source states the renaming explicitly | n/a | Gap (closed by A7) |
| A7 | **Owner (CUHK-SZ student), 2026-12-04:** "Teaching building D and Zhanglinbun building are the same building but just a different part of the building. The one considered teaching D is nearest to teaching C." | Local knowledge | **Yes (confirmed)** |

**Verdict: confirmed.** Teaching D is the part of the Zhang Ling Bin Building nearest Teaching C, and the stop renamed from "Teaching D" (2025) to "Zhang Ling Bin Building" (2026) serves the same building. Handling: one stop `zhang-ling-bin` with `aliases: ["Teaching D", "教学楼D", "TD"]`, `aliasConfidence: "CONFIRMED_BY_OWNER"`, with the evidence list A1–A7 in `routeAliases.ts`. Search and AI queries for "Teaching D" resolve to this building and explain the naming. The 3D model labels the building "Zhang Ling Bin Building" and marks its Teaching D wing.

Aliases **not** merged (insufficient evidence): College Bus Station ≠ College; University Main Square ≠ Dao Yuan Building East; Sports Hall ≠ Research Complex - University Sports Hall; Staff Residence 2 ≠ Staff Residence.

---

## 6. Service calendar

### 6.1 Day-type rules (proposed)

| Priority | Condition | Timetable | Disclosure shown in app |
|---|---|---|---|
| 1 | State Council statutory holiday (S10/S11) | Weekends & Public Holidays | none |
| 2 | State Council make-up workday (调休上班) **inside a university-only holiday** | **Unverified**: falls back to the working-day timetable | "Special day – timetable not verified" |
| 3 | State Council make-up workday | Working & Exam Days | none |
| 4 | University exam day (S9), any weekday | Working & Exam Days (interpretation U5) | "Exam-day timetable assumed" on weekends |
| 5 | University-only holiday or break (S9), not statutory | **Unverified**: falls back to the normal weekly timetable | "University break – timetable not verified" |
| 6 | Saturday / Sunday | Weekends & Public Holidays | none |
| 7 | Monday – Friday | Working & Exam Days | none |
| n/a | Any date outside the loaded calendar years (currently 2026–2027) | Normal weekly timetable | "Holiday exceptions for this year not loaded" |

All rules are evaluated in **Asia/Shanghai** (UTC+8, no daylight saving), whatever the viewer's timezone.

### 6.2 Known special dates

| Date | Type | Source |
|---|---|---|
| 2026-09-20 (Sun) | State make-up workday (National Day); also the university class make-up day for 25 Sep | S10, S9 |
| 2026-09-25 – 09-27 | Statutory holiday: Mid-Autumn | S10 |
| 2026-10-01 – 10-07 | Statutory holiday: National Day | S10 |
| 2026-10-10 (Sat) | State make-up workday | S10 |
| 2026-12-20 – 12-27 | Term 1 exams, including Sun 20, Sat 26, Sun 27 | S9 |
| 2026-12-28 – 2027-01-10 | Independent Exploration Period (university break) | S9 |
| 2027-01-01 – 01-03 | Statutory holiday: New Year | S11 |
| 2027-01-25 – 02-14 | University Chinese New Year holiday | S9 |
| 2027-01-31 (Sun), 2027-02-14 (Sun) | State make-up workdays, **both inside the university CNY holiday**: conflict, flagged | S11, S9 |
| 2027-02-05 – 02-13 | Statutory holiday: Spring Festival | S11 |
| 2027-04-03 – 04-05 | Statutory holiday: Qingming | S11 |
| 2027-05-01 – 05-05 | Statutory holiday: Labour Day | S11 |
| 2027-05-08 (Sat) | State make-up workday | S11 |
| 2027-05-15 – 05-22 | Term 2 exams (Sat–Sat) | S9 |
| 2027-06-09 (Wed) | Statutory holiday: Dragon Boat | S11 |
| 2027-07-19 – 07-21 | Summer session exams | S9 |
| 2027-09-15 (Wed) | Statutory holiday: Mid-Autumn | S11 |
| 2027-09-26 (Sun) | State make-up workday | S11 |
| 2027-10-01 – 10-07 | Statutory holiday: National Day | S11 |
| 2027-10-09 (Sat) | State make-up workday | S11 |

The 2026 January–August dates (S10) will also be loaded so the calendar covers both full years.

---

## 7. On-site verification checklist (for the owner or classmates)

**Done instead of Method A: the owner's route drawing (2026-12-04).** The owner drew the routes and stops on the official map (decisions D6–D9). The AI matched the drawing to OpenStreetMap roads and drew the result to scale in `survey/route-interpretation.png`; **the owner confirmed the stop positions on it (D16)**, then moved the School of Music stops before the Middle Campus entrance (D18, [prompts/05](prompts/05-school-of-music-stops.md)), and both onto its Upper Campus side, facing each other (D22, [prompts/09](prompts/09-school-of-music-same-side.md)). The red-dot tool (`survey/stop-marking-map.png`, `tools/read_stop_marks.py`) still works if a stop needs moving.

**Method B: phone GPS on site (most accurate).** Record **phone GPS readings in WGS-84**, for example from a GPS-logger app. **Don't** copy coordinates from Amap, Baidu or WeChat maps: they use shifted coordinate systems.

For each of the 10 stops in §4.1:
- [ ] GPS position of the stop sign or shelter, and which side of the road
- [ ] Photo of the sign: which lines does it list?
- [ ] For `college`: is it the roundabout ("College Station") or a lower-level (B3) station near Minerva College, or are both used?
- [ ] For `staff-residence`: where exactly does the bus stop?
- [ ] Order of `teaching-complex` and `conference-complex` along the road

Questions to settle:
- [x] Is **Zhang Ling Bin Building** the building formerly called **Teaching D**? Yes: Teaching D is the part nearest Teaching C (owner, 2026-12-04)
- [x] Is **Line 1-Support** still running (trial began 7 Sep 2026)? Yes (owner, 4 Dec 2026)
- [x] On Line 3, is "Staff Residence/College" one stop or two? Two: it stops at both (owner, 4 Dec 2026)
- [x] Where does Line 3 turn round after Zhang Ling Bin Building? It doesn't: it drives Line 1's whole road (owner, 4 Dec 2026)
- [ ] Conflict C12: does Line 2 really stop at the Student Centre going down? The timetable says "Return Only"
- [ ] Conflict C13: does Line 3 really stop at every Line 1 stop going up? The timetable lists four stops
- [ ] Which timetable runs during university breaks (Independent Exploration Period, the CNY break outside the statutory dates)?
- [ ] Do exam-day weekends really use the working-day timetable?
- [x] Rough end-to-end trip time Staff Residence → Conference Complex: about 10 minutes including stops (owner, 4 Dec 2026)
- [ ] Rough trip time Staff Residence → University Library on Line 2

---

## 8. Bus simulation (Milestone 4)

No source publishes fleet sizes, journey times between stops or dwell times (SOURCE_AUDIT U9). The buses in the app are therefore **simulated**, and the app says so in these words wherever buses or times appear:

> Bus positions are simulated using published schedules and estimated journey durations. They are not live GPS locations.

Everything below is in `src/services/busSimulation.ts`, and every number is a setting in `CONFIG.simulation` (`src/config.ts`).

### 8.1 Method

- **Deterministic, from the clock.** A bus's position is a function of the campus time (Asia/Shanghai) and nothing else: no random numbers and no stored state. Two devices showing the same moment show the same buses in the same places, and buses keep running whatever the user is doing in the app.
- **One trip template per line.** It lists the line's calls in order, each at its platform from Milestone 3. For each call it records the time after departure at which the bus arrives and leaves. A bus drives at a steady speed between stops, with a gentle speed-up and slow-down (0.8 m/s²) at each one, and keeps to the right-hand lane, 1.6 m from the road's centreline.
- **Departures.** The service-day rules of §6 come first: holidays, make-up working days and the late service after midnight. Then:
  - **Line 1, Line 1 late one-way, Line 2:** the printed departure times (S4), from Staff Residence (U1).
  - **Line 1-Support and Line 3:** the timetable gives no departure times. Departures are illustrative, at a fixed interval within the printed service periods (§8.2). The app marks each of these buses "Illustrative trip".
  - **No shared departure minute.** Two lines never leave the same platform in the same minute. An illustrative departure that would clash with another line moves 1 minute later, as many times as needed. Example: Line 1-Support's first departures are 07:41, 07:49, 07:59 and 08:07.
- **Vehicles.** Each line needs the fewest buses that can run its timetable with at least a 2-minute break at the end of each trip. Departures go to the buses in turn. The numbers are shown below.

  | Line | Trip (min) | Simulated buses | IDs |
  |---|---|---|---|
  | Line 1 | 21.8, round trip | 5 | L1-SIM-01 to 05 |
  | Line 1 late one-way | 10.4, one-way (the way back is not shown, but is counted in the bus's time) | 2 | L1-SIM-06, 07 |
  | Line 1-Support | 21.3, round trip | 3 | L1S-SIM-01 to 03 |
  | Line 2 | 17.2, round trip | 4 | L2-SIM-01 to 04 |
  | Line 3 | 19.8, round trip | 3 | L3-SIM-01 to 03 |

  **Simulation IDs are not fleet numbers.** The app shows each ID with "not the real bus number". The simulated bus counts aren't the real fleet sizes either.
- **Waiting at the first stop.** A bus that is about to start its first trip appears at its first stop 3 minutes before departure. A one-way bus does the same before every trip. On later trips of a round-trip line, the bus waits there between trips, for up to 15 minutes.
- **Queues at a stop.** Buses waiting at the same platform line up 13 m apart. At most two wait on the road at once; any others are kept off the map until their turn. It matters mostly at Staff Residence, where departures are close together.
- **Next-bus times on a stop card** are shown only for lines with printed times. At Staff Residence they are the printed times, labelled "timetable". At other stops they are the printed departure plus the template's travel time, labelled "estimated". Line 1-Support and Line 3 show "No published times".
- **Demo time.** Adding `?at=YYYY-MM-DDTHH:MM` to the page address (campus time) starts the app clock at that moment; it then runs on normally. Every place that shows the time says "Demo time: the clock was set by the page link, not the device clock". This is for demonstrations and tests only.

### 8.2 Values and where they come from

| Value | Setting | Source |
|---|---|---|
| Cruise speed **28.5 km/h** (7.92 m/s) | calculated, not set | Chosen so that Line 1 takes exactly the owner's **10 minutes** from Staff Residence to Conference Complex, stops included (D17, `src/data/transport/calibration.ts`). A test checks it. The same trip in the up direction takes about 10.9 minutes in the simulation. |
| Same speed in both directions | n/a | Default (D20) |
| Stop **20 s** at each call | `dwellS` | Default (D20) |
| Speeding up and slowing down **0.8 m/s²** | `accelMps2` | AI's assumption; a gentle bus value |
| Line 1-Support every **9 min** | `illustrativeHeadwayMin.L1S` | Middle of the timetable's "about every 8–10 minutes" (D20) |
| Line 3 every **10 min** | `illustrativeHeadwayMin.L3` | Default; the timetable only says it departs when full (D20) |
| Appear **3 min** before the first trip | `preDepartureMin` | AI's assumption |
| Break of **2–15 min** between trips | `minLayoverMin`, `maxLayoverMin` | AI's assumption |

**Speed sign.** One of the owner's photos (Prompt 07) shows a **20 km/h** speed-limit sign on the campus road beside a stop. The simulated cruise speed is higher than that, but its average is not. Line 1's down trip is about 3.3 km, so the owner's 10 minutes means an average of about 20 km/h **including** stops. The faster cruise makes up for the time spent stopping, slowing down and speeding up. If the owner's 10 minutes turns out to be an underestimate, the simulated buses are too fast.

### 8.3 What the simulation does not claim

- Where any real bus is, how many buses there really are, or which bus is which.
- That Line 1-Support and Line 3 run at the intervals shown.
- Exact times at stops other than Staff Residence. These are estimates from the 10-minute calibration.
- Traffic, breakdowns, full buses, or days when the timetable changes at short notice.

