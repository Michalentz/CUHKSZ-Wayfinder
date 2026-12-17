# CUHK-SZ Wayfinder · 港中深校园导航

**English** · [中文](#中文)

An interactive, semi-cartoon 3D map of the CUHK-Shenzhen campus, with simulated shuttle buses, walking and bus directions, and turn-by-turn navigation. It is an independent student prototype for the 2026 AI Vibe Coding Competition, not an official university app.

**Live link:** _(add your domain here)_ · no login needed.

## Target users

- New students, visitors and parents who don't know the campus yet.
- Students and staff moving between the Upper, Middle and Lower Campuses, who need to know when and where to catch the shuttle bus.

## The problem

The campus is spread over three areas on a hillside, linked by University Drive and several shuttle lines. The official map is an illustration, not to scale, and the bus timetables are separate PDFs. Newcomers can't easily see where a building is, how to walk there, or which bus to take and when.

## What it does

- **3D campus** from OpenStreetMap and SRTM elevation: buildings, roads, paths, pitches and the running track, with real-time sun, moon and lighting for Shenzhen.
- **Shuttle buses** (Lines 1, 1-Support, 2 and 3) simulated from the published timetables. Bus positions are simulated using published schedules and estimated journey durations. They are not live GPS locations.
- **Search** buildings in English or Chinese.
- **Directions:** walking routes on mapped paths, and bus options using real published departure times.
- **My location and turn-by-turn navigation:** follows your position, shows the next turn at the top of the screen, lets you switch between walking and the buses going your way as you go, and tells you when you seem to be on a (simulated) bus. Your position stays on your device.
- **Scenery:** the hills, roads, lakes, parks and woods round the campus, and the real buildings round it as pale blocks (mapped footprints, with mapped or estimated heights), with cars passing, fading into cloud at the edge of the map. The water, parks and trees follow an open land-cover map (ESA WorldCover); open land with no mapped building is drawn as park. Campus buildings that OpenStreetMap maps in sections of different heights are drawn that way.
- **A living campus:** a breeze that moves the trees, grass, flowers and cloud, falling leaves, butterflies by day and fireflies at night, and the sun and moon drawn where they really are for the time shown (the moon in its real phase). The wind is illustrative, not weather data.
- Works on laptops, iPads and phones, in English and Chinese.

## How to use

1. Open the link. Drag to move the map, pinch or scroll to zoom, right-drag (or two fingers) to tilt and turn.
2. **Buildings** tab: search or tap a building to see its name and details.
3. **Shuttles** tab: see each line, its stops and the next buses. Tap a bus on the map to follow it. Use "Route lines on the map" to hide the lines.
4. **Directions** tab: choose a start (or "My location") and a destination. Pick walking or a bus option.
5. Press **Start navigation** for step-by-step guidance that follows you. Without location, you get a step-by-step preview with Back and Next. If you are not on the campus, the app says so and asks for a starting point on the campus.
6. The time button opens **Time and lighting**: **Play the day** runs the light through a day in 90 seconds, and **Look at the sun / moon** turns the view to the sky.
7. The 中文 button switches language.

**Android app:** open the **About** tab and tap **Download the APK**, or get it from the [latest release](https://github.com/Michalentz/CUHKSZ-Wayfinder/releases/latest). Android may ask you to allow installs from your browser first. It is the same app, works offline, and keeps your location on the phone.

Demo links (labelled in the app): `?at=2026-12-08T08:05` sets the clock; `?loc=22.691847,114.208953` sets a demo position; `?loc=bus:L2` rides along with a simulated Line 2 bus.

## AI tools used

- **Claude Code (Claude Opus, Anthropic)** wrote the code, built the data pipeline from OpenStreetMap and SRTM, and tested the app, following the owner's prompts. Every prompt and what the AI did is in [docs/AI_COLLABORATION_LOG.md](docs/AI_COLLABORATION_LOG.md) (up to the submission on 6 December) and [docs/AI_COLLABORATION_LOG_AFTER_SUBMISSION.md](docs/AI_COLLABORATION_LOG_AFTER_SUBMISSION.md) (7 December on), with the prompts verbatim in [docs/prompts/](docs/prompts/).
- Sources and every decision about transport data: [docs/SOURCE_AUDIT.md](docs/SOURCE_AUDIT.md).

## Feedback from real users

Real feedback only.

| User (role, no names) | Feedback | What was changed |
|---|---|---|
| User 1: CUHK-SZ student (the project owner), testing against the real campus | "please move the station in front of the research complex"; "move the station a bit closer to zhang lin bin building"; "please have the option to remove the lines of the bus route"; "there should be a track and field court here"; wanted Google-Maps-style navigation | Both stops moved; a "Route lines on the map" switch; the track and field ground drawn; turn-by-turn navigation with the next step at the top of the screen |
| User 2: tester, tried it on several devices | "It works great and it is accurate, even on all devices." | No change needed; confirmed that the laptop, iPad and phone layouts work |

## Improvements made

Improvements from the owner's own testing on campus (full details in the collaboration log): bus stops moved to where they really are (School of Music, Research Complex, Zhang Ling Bin Building, Teaching Complex), a road that doesn't exist removed, Line 3's route corrected, the East Gate added, the hills round the campus, an option to hide route lines, the track and field ground, turn-by-turn navigation, the land round the campus shown as its real water, parks and trees instead of cloud, and the paved slope by Liwen Hall with its carving.

## Run it yourself

```
npm install
npm run dev      # development
npm run build    # production build in dist/ (upload dist/ to any static host)
npm test         # unit tests
```

The Android app (needs JDK 21 and the Android SDK with platform 37):

```
npm run android                           # build the site and copy it into android/
cd android && ./gradlew assembleRelease   # app/build/outputs/apk/release/app-release-unsigned.apk
apksigner sign --ks <your key> --out cuhksz-wayfinder.apk app/build/outputs/apk/release/app-release-unsigned.apk
```

The WeChat Mini Program (no web-view) is in `wechat/`: see [wechat/README.md](wechat/README.md) for building, testing and release.

The signing key is kept outside git. Every update must be signed with the same key, or Android will not install it over the old version.

Map data © OpenStreetMap contributors, Overture Maps Foundation (ODbL). Buildings round the campus where OpenStreetMap has none: EABD (Shi et al. 2023, CC BY 4.0). Building heights where OpenStreetMap has none: CNBH-10m (Wu et al. 2023, CC BY 4.0). Land cover round the campus: © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium (CC BY 4.0). Elevation: SRTM (NASA/USGS).

---

## 中文

港中深（CUHK-Shenzhen）校园的交互式半卡通 3D 地图，含模拟校巴、步行与校巴路线规划和逐步导航。本项目是为 2026 AI Vibe Coding 大赛制作的独立学生原型，并非学校官方应用。

**在线链接：** _（在此填写你的域名）_ · 无需登录。

## 目标用户

- 还不熟悉校园的新生、访客和家长。
- 需要在上园、中园、下园之间往返，想知道何时何地搭校巴的师生。

## 要解决的问题

校园分布在山坡上的三个园区，由大学道和多条校巴线路连接。官方地图是示意图，不按比例；校巴时刻表是单独的 PDF。新来的人很难看出建筑在哪里、怎么走过去、该坐哪趟车、几点坐。

## 功能

- **3D 校园**：基于 OpenStreetMap 和 SRTM 高程数据，包括建筑、道路、步道、球场和田径跑道，并按深圳的实时日月位置打光。
- **校巴**（1 号线、1 号线支援、2 号线、3 号线）按公布的时刻表模拟。校巴位置是根据公布的时刻表和估计行驶时间模拟的，并非实时 GPS 位置。
- **搜索**：可用中文或英文搜索建筑。
- **路线规划**：沿已测绘的步道步行，以及使用真实公布发车时间的校巴方案。
- **我的位置与逐步导航**：跟随你的位置，在屏幕顶部显示下一个转弯；当你似乎在一辆（模拟）校巴上时会提示。你的位置只留在你的设备上。
- **周边景观**：校园周围的山、路、湖、公园和树林，以及周边真实建筑（浅色体块，轮廓来自测绘数据，高度为标注值或估算值），路上有车辆驶过，地图边缘渐隐于云中。水体、公园和树木依据开放的土地覆盖数据（ESA WorldCover）绘制；没有已测绘建筑的空地绘为公园。OpenStreetMap 中分段标注不同高度的校园建筑按分段绘制。
- **生动的校园**：微风吹动树木、花草和云，落叶飘飞，白天有蝴蝶，夜晚有萤火虫；太阳和月亮按所示时间的真实方位绘出（月亮显示真实月相）。风是示意效果，并非天气数据。
- 支持笔记本电脑、iPad 和手机，中英双语。

## 使用方法

1. 打开链接。拖动移动地图，双指或滚轮缩放，右键拖动（或双指）倾斜和旋转。
2. **建筑**页：搜索或点击建筑查看名称和信息。
3. **校巴**页：查看各线路、站点和下一班车。点击地图上的校巴可跟随。可用"在地图上显示线路"隐藏线路。
4. **路线**页：选择起点（或"我的位置"）和目的地，选择步行或校巴方案。
5. 点 **开始导航**，获得跟随你位置的逐步指引。没有定位时，会显示可前后翻页的逐步预览。如果你不在校园内，应用会提示你，并请你在校园内选择起点。
6. 点时间按钮打开 **时间与光照**：**播放一天** 在 90 秒内走完一天的光照，**看太阳 / 看月亮** 把视角转向天空。
7. 点 English/中文 按钮切换语言。

**安卓应用：** 打开 **关于** 页，点 **下载 APK**，或从[最新版本](https://github.com/Michalentz/CUHKSZ-Wayfinder/releases/latest)下载。安卓可能会先要求你允许浏览器安装应用。它与网页是同一个应用，可离线使用，你的位置依然只保留在手机上。

演示链接（应用内会标注）：`?at=2026-12-08T08:05` 设置时间；`?loc=22.691847,114.208953` 设置演示位置；`?loc=bus:L2` 模拟乘坐 2 号线校巴。

## 使用的 AI 工具

- **Claude Code（Anthropic 的 Claude Opus）** 按照作者的提示编写代码，从 OpenStreetMap 和 SRTM 构建数据，并测试应用。每条提示和 AI 所做的工作都记录在 [docs/AI_COLLABORATION_LOG.md](docs/AI_COLLABORATION_LOG.md)（截至 12 月 6 日提交）和 [docs/AI_COLLABORATION_LOG_AFTER_SUBMISSION.md](docs/AI_COLLABORATION_LOG_AFTER_SUBMISSION.md)（12 月 7 日起），提示原文在 [docs/prompts/](docs/prompts/)。
- 数据来源及所有交通数据决定：[docs/SOURCE_AUDIT.md](docs/SOURCE_AUDIT.md)。

## 真实用户反馈

仅记录真实反馈。

| 用户（身份，不写姓名） | 反馈 | 做出的改进 |
|---|---|---|
| 用户 1：港中深学生（项目作者），对照真实校园测试 | 科研楼站应在楼前；张灵斌楼站应更靠近大楼；希望可以隐藏校巴线路；这里应有田径场；希望有类似 Google 地图的导航 | 两个站点已移动；新增"在地图上显示线路"开关；绘制田径场；加入顶部显示下一步的逐步导航 |
| 用户 2：测试者，在多台设备上试用 | "很好用，而且很准确，在所有设备上都一样。" | 无需修改；确认笔记本、iPad 和手机布局均正常 |

## 已做的改进

根据作者在校园实地测试做出的改进（详见协作日志）：把校巴站移到实际位置（音乐学院、科研楼、张灵斌楼），删除不存在的道路，修正 3 号线路线，加入东门，加入校园周边的山，可隐藏线路，加入田径场，逐步导航，以及把校园周边原先的云海换成实际的水体、公园和树木。

## 自行运行

```
npm install
npm run dev      # 开发
npm run build    # 生产构建，输出到 dist/（把 dist/ 上传到任意静态主机）
npm test         # 单元测试
```

安卓应用（需要 JDK 21 和带 platform 37 的 Android SDK）：

```
npm run android                           # 构建网页并复制到 android/
cd android && ./gradlew assembleRelease   # 输出 app/build/outputs/apk/release/app-release-unsigned.apk
apksigner sign --ks <你的密钥> --out cuhksz-wayfinder.apk app/build/outputs/apk/release/app-release-unsigned.apk
```

签名密钥不放进 git。以后每个版本都必须用同一把密钥签名，否则安卓无法覆盖安装旧版本。

地图数据 © OpenStreetMap 贡献者、Overture Maps Foundation（ODbL）。OpenStreetMap 未收录的校园周边建筑：EABD（Shi 等，2023，CC BY 4.0）。OpenStreetMap 未标注的建筑高度：CNBH-10m（Wu 等，2023，CC BY 4.0）。校园周边土地覆盖：© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium（CC BY 4.0）。高程：SRTM（NASA/USGS）。
