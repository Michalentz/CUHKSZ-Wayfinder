# CUHK-SZ Wayfinder as a WeChat Mini Program

The same app as the website (the 3D campus, simulated shuttle buses, building search, directions with navigation, time and lighting), as a native WeChat Mini Program. It does not use `<web-view>`. It is an independent student prototype, not an official university app.

The Mini Program reuses the website's code rather than copying it. The 3D scene, the UI components, the data, the bus simulation and the trip planner are the files in `../src`. This folder adds only what WeChat needs: a platform layer, a small React renderer for WXML, and the build.

## What is in this folder

```
wechat/
  project.config.json      import this folder into WeChat Developer Tools
  miniprogram/             what WeChat runs and uploads (miniprogramRoot)
    app.json  app.js  app.wxss  sitemap.json
    pages/index/           the one page: index.wxml, ui.wxml*, index.wxss*, index.js, index.json
    lib/core.js*           the app, bundled from ../src and wechat/src
    lib/assets/*           images the scene loads (the cloud mask)
    scenery/               subpackage: the buildings and trees round the campus (data.js*), loaded on demand
  src/                     the Mini Program's own code (TypeScript)
    platform.ts            the website's src/platform/index.ts rebuilt on wx APIs (see the table below)
    page.ts                the page: data, events, layout classes, panel measuring
    privacy.ts             WeChat's privacy consent sheet
    scene/                 React Three Fiber on WeChat's WebGL canvas; the labels over the map
    ui/                    the React renderer: host nodes → page data → WXML templates; events
    shims/                 stand-ins for browser globals and for react-dom and @capacitor/core
  tools/build-wxss.mjs     the website's Tailwind CSS → WXSS
  build.mjs                builds everything marked * above
  test/                    an end-to-end harness that runs lib/core.js in a desktop browser
  THIRD_PARTY_NOTICES.txt  licences of the bundled libraries
```

`project.config.json` is also at the project root, pointing to `wechat/miniprogram/`, so DevTools can open either folder. Files marked * are generated. They are included so the folder can be imported without building, but rebuild them after any change to `../src` or `wechat/src`.

## How it works

- **The 3D campus** is the website's React Three Fiber scene, running on WeChat's `<canvas type="webgl">`. WeChat's canvas offers WebGL 1, so the build swaps three.js for release r162, the last release that still supports WebGL 1 (`three-webgl1` in `package.json`). One shader function that WebGL 1 lacks (`transpose`) is written out in `src/services/wind.ts`.
- **The UI** is the website's own React components (top bar, side panel, cards, navigation, lighting panel). A small React renderer (`ui/reconciler.ts`, the approach Remax and Taro use) turns them into plain data that generated WXML templates draw (`pages/index/ui.wxml`). A change sends only the fields that changed, through `setData`.
- **The styles** are the website's Tailwind classes, compiled to WXSS at build time (`tools/build-wxss.mjs`). Breakpoints become classes on the page root (`bp-sm`, `bp-md`…), so the phone and iPad layouts match the website.
- **The labels over the map** (building names, stop and bus badges) are views in a layer above the canvas, placed each frame from the 3D positions, as drei's `<Html>` does on the website.
- **The scenery** round the campus (about 850 KB) is a subpackage loaded with `require.async` after the first frame, which keeps the main package under WeChat's 2 MB limit.

Nothing about the data changed. The bus simulation runs from the clock alone, in Asia/Shanghai, from the same timetable files. The notice "Bus positions are simulated using published schedules and estimated journey durations. They are not live GPS locations." is shown wherever buses are shown, as on the website.

## Build

From the project root (one level up):

```
npm install
npm run wechat          # node wechat/build.mjs: minified build
npm run wechat:dev      # readable build, for debugging in DevTools (too big to upload)
```

The build reports the sizes. The last minified build: `core.js` 1660 KB, main package 1790 KB of the 2048 KB limit, scenery subpackage 847 KB.

npm may warn that it did not run esbuild's install script. The build works without it, because the esbuild binary comes as a separate package.

## Open it in WeChat Developer Tools

1. Install WeChat Developer Tools (微信开发者工具), which is free: <https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html>.
2. Import a project (导入项目) and choose this `wechat/` folder, the one with `project.config.json`.
3. AppID: the project comes with `touristappid`, which runs in the simulator only. To preview on a phone or to upload, use your own AppID (see "Release" below) or a test account (测试号) from the import dialog. You can also put your AppID into `project.config.json` (`"appid"`).
4. In Details → Local settings (详情 → 本地设置), choose a base library of 2.16.1 or later. Leave "ES6 to ES5" off: the bundle is already compiled to ES2017.
5. Compile. The map appears after a few seconds, then the scenery round the campus.

**The simulator draws the map differently.** In WeChat Developer Tools every canvas, 2D or WebGL, is a browser canvas in a separate window that DevTools lays over the simulated page, so nothing on the page (the UI, the labels) can show over it. Phones draw the canvas inside the page. In the simulator only (`platform` is `devtools`), the app therefore draws the scene on an off-screen WebGL canvas and sends about 12 frames a second to the page as JPEG images, shown by an `<image>` under the UI (`src/scene/frames.ts`). The map is softer and less smooth there than on a phone. Judge the look and the frame rate on a phone.

**Demo links.** The website's `?at=YYYY-MM-DDTHH:MM` and `?loc=LAT,LON` work as the page's launch query. In DevTools, add a compile mode (添加编译模式) with the launch parameters `at=2026-12-16T10:00` or `loc=22.6926,114.2105`. The app labels demo time and demo location, as on the website.

## Testing

### On the computer

```
npm run wechat:typecheck   # TypeScript, with WeChat's API types
npm run wechat:test        # 21 unit tests: the coordinate conversion, the renderer, the WXSS conversion
npm run wechat:e2e         # the end-to-end checks, about 4 minutes
npm test                   # the website's own 211 unit tests (shared code)
```

`wechat:e2e` (`test/run.mjs`) runs the built `lib/core.js` in a Web Worker with WeChat's globals mocked and the browser's own (window, document, navigator, fetch, Intl, WebGL 2…) removed. If the code reached for a browser API, it would fail there as it would on a phone. A page draws the `setData` patches with the generated WXSS. It checks five scenarios: a phone at 10:00; directions and navigation at 12:20; the simulator's mode, with the frames sent to an image; an iPad in portrait in the evening, in Chinese, with a demo location; and an iPad in landscape. It covers:

- the map draws, labels follow a drag, and a tap on the ground clears the selection;
- the stop and building cards, search, `<details>`, the shuttle panel with Line 3 and the notice;
- the lighting panel and slider, and the switch to Chinese with the title;
- directions picked from suggestions, the privacy sheet, navigation with a position, buses going your way, and Exit;
- the layout's insets on the iPad.

Screenshots go to `test/out/` or to the folder you pass: `node wechat/test/run.mjs <folder>`. `ONLY=phone,directions` runs only those scenarios. It uses Microsoft Edge; where Edge is missing, run `npx playwright install chromium` and set `BROWSER_CHANNEL=bundled`.

The harness checks the code and the layout. It is not WeChat. Before a release, check the following in DevTools and on real phones (iOS and Android):

- WXML and WXSS compile without warnings in DevTools.
- The frame rate on a mid-range phone, and scrolling in the panels (WeChat's `<scroll-view>`).
- The location button: the permission prompt, the privacy sheet, the blue dot, and the compass arrow.
- Navigation outdoors on the campus.
- Rotating an iPad, and WeChat's split-screen sizes on iPad and Android tablets (`resizable` is on).

### On a phone

Preview (预览) in DevTools shows a QR code. Scan it with WeChat on a phone that is a member of the Mini Program (the AppID owner, or a developer or tester added in the console). If the map stays blank under real-device debugging (真机调试), use Preview instead.

## Release

No paid service is needed. The app has no server, cloud functions or WeChat Pay, and makes no network requests. Steps in the Mini Program console (<https://mp.weixin.qq.com>, 微信公众平台):

1. **Register a Mini Program** (小程序). Registration as an individual (个人) is free. WeChat verification (微信认证, a yearly fee) is required for payments, not for review. Choose a name that does not suggest an official university app; WeChat's review can ask for proof that you may use an organisation's name.
2. **Set the AppID** in `project.config.json`, or choose it in DevTools.
3. **Minimum base library** (设置 → 基本设置 → 基础库最低版本设置): 2.16.1 (WebGL canvas 2.7.0, `require.async` 2.11.2, `wx.createOffscreenCanvas` 2D 2.16.1). Older WeChat versions are then asked to update.
4. **Privacy guide** (设置 → 服务内容声明 → 用户隐私保护指引). Declare the location: it is used to show the user's position on the map and to guide them, it stays on the device, and it is not stored or sent anywhere. Since September 2023 WeChat holds a privacy API until the user agrees to this guide. The app shows its own consent sheet for that (`src/privacy.ts`), and "Read the privacy guide" opens the guide you write here.
5. **Location interface** (开发 → 开发管理 → 接口设置). Apply for `wx.startLocationUpdate` (with `wx.onLocationChange`), explaining that the user's position is shown on the campus map. Whether it is available depends on the account type and the service category: check it in the console. Without it the app still works, but "My location" is unavailable. `app.json` already declares `requiredPrivateInfos` and the permission text for `scope.userLocation`.
6. **Service category** (服务类目): pick one that fits a campus map and guide.
7. **ICP filing** (小程序备案). Since 1 September 2023, a new Mini Program must be filed before it can be released. Filing is done in the console and takes from days to weeks.
8. **Upload** from DevTools (上传) with a version number and a note. Use the minified build (`npm run wechat`), not `--dev`.
9. **Submit for review** in the console (版本管理 → 提交审核). Once approved, release it (发布).

## Browser APIs a Mini Program does not have, and what replaces them

| On the website | In the Mini Program |
|---|---|
| DOM, `react-dom` | a React renderer that sends data to WXML templates (`src/ui/`); `createPortal` goes to the same root |
| CSS with Tailwind, media queries | WXSS generated at build time; breakpoints become root classes set from the window width |
| `:hover`, `:focus`, attribute selectors | dropped: touch screens, and no attributes in the page data |
| `prefers-reduced-motion` | the app's own "Reduce motion" setting, as a root class |
| WebGL 2 and three r187 | WebGL 1 and three r162 (the same API for this app); GLSL `transpose()` written out |
| drei `<Html>` labels | views in a label layer over the canvas, placed from the 3D positions |
| `requestAnimationFrame`, pointer events | the canvas's `requestAnimationFrame`, and its touch events passed to the map controls |
| `document.createElement('canvas')` for textures | `wx.createOffscreenCanvas({ type: '2d' })` |
| `<img>`, `TextureLoader` | the WebGL canvas's `createImage()` |
| `import()` of the large scenery JSON | a subpackage loaded with `require.async` |
| `localStorage` | `wx.getStorageSync` / `wx.setStorageSync` |
| `navigator.language` | `wx.getAppBaseInfo().language` |
| `window.innerWidth`, `resize` | `wx.getWindowInfo()`, the page's `onResize` |
| `location.search` (`?at=`, `?loc=`) | the page's launch query |
| `navigator.geolocation` | `wx.startLocationUpdate` + `wx.onLocationChange`. WeChat gives GCJ-02 coordinates, converted back to WGS-84 on the device (`src/gcj.ts`), because the map data are WGS-84. A refused permission offers WeChat's settings page. |
| `DeviceOrientationEvent` | `wx.startCompass` + `wx.onCompassChange` |
| `speechSynthesis` | none: spoken directions are off, and their button is hidden |
| `<a href>` to outside pages | the link is copied (`wx.setClipboardData`); a Mini Program cannot open outside pages without `<web-view>` |
| `Intl.DateTimeFormat` | used when WeChat has it, otherwise a stand-in for the formats the app uses (Asia/Shanghai is UTC+8 all year) |
| `onMouseDown` keeping an input's focus | a blur that comes while a finger is down waits for the finger to lift, so a tap on a suggestion still lands |
| newer JavaScript (`Array.prototype.at`, `Object.hasOwn`…) | small polyfills (`src/shims/globals.ts`) |

## What differs from the website

- Spoken directions are off: WeChat's base library has no text-to-speech.
- Links to outside pages (timetable sources, the data credits) are copied for pasting into a browser.
- The "Download the Android app" button is hidden.
- Hover and keyboard-focus styles are dropped.
- The OS reduce-motion setting is not read; the in-app setting remains.
- Before the first use of the location, WeChat's privacy consent appears (base library 2.32.3 and later).
- The location, demo-time and demo-location messages name the Mini Program instead of the browser (`src/strings-mp.ts`).

## Not verified yet

The AI that made this port checked it with the harness above, with the TypeScript types for WeChat's APIs, and against WeChat's documentation. It did not run it in WeChat Developer Tools or in WeChat on a phone itself. The owner opened it in DevTools and reported what was wrong: the project root, the UI hidden behind the map, and the missing scenery. The AI read DevTools' own installed scripts to find the causes. The simulator's image of the frames has not yet been confirmed in DevTools. Check these before a release: WXML and WXSS compilation in DevTools, the speed on phones, the feel of `<scroll-view>`, the real location, compass and privacy prompts, and the package sizes as DevTools counts them.

## Sources

- Canvas and WebGL: <https://developers.weixin.qq.com/miniprogram/dev/component/canvas.html>
- `wx.startLocationUpdate`: <https://developers.weixin.qq.com/miniprogram/en/dev/api/location/wx.startLocationUpdate.html>
- Privacy consent: <https://developers.weixin.qq.com/miniprogram/dev/framework/user-privacy/PrivacyAuthorize.html> and <https://developers.weixin.qq.com/miniprogram/dev/api/open-api/privacy/wx.onNeedPrivacyAuthorization.html>
- WeChat verification and review: <https://developers.weixin.qq.com/minigame/en/product/renzheng>
- App filing (MIIT notice, 2023): <https://www.gov.cn/zhengce/zhengceku/202308/content_6897341.htm>

Map data © OpenStreetMap contributors, Overture Maps Foundation (ODbL). Buildings round the campus where OpenStreetMap has none: EABD (Shi et al. 2023, CC BY 4.0). Building heights where OpenStreetMap has none: CNBH-10m (Wu et al. 2023, CC BY 4.0). Land cover: © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium (CC BY 4.0). Elevation: SRTM (NASA/USGS). Bundled libraries: `THIRD_PARTY_NOTICES.txt`.
