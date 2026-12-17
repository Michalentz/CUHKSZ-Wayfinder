#!/usr/bin/env node
/**
 * Tests the built Mini Program (wechat/miniprogram) in a desktop browser. The page's code
 * (lib/core.js) runs in a stand-in for WeChat's JavaScript environment (harness/wechat-env.js: no
 * DOM, no browser globals WeChat lacks, WebGL 1 only); its setData patches are drawn by
 * harness/page.html with the generated WXSS. Run `node wechat/build.mjs` first.
 *
 *   node wechat/test/run.mjs [outDir]
 *
 * Checks the 3D scene (starts, keeps drawing, labels follow the camera, drag, taps), the UI drawn
 * from the website's components (panels, search, cards, language, the lighting popover, the
 * shuttle panel with every line and the simulation notice), and the demo links. Screenshots go to
 * outDir. Uses Edge (BROWSER_CHANNEL=bundled for Playwright's own Chromium).
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const WX = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.resolve(process.argv[2] ?? path.join(WX, 'test', 'out'));
fs.mkdirSync(outDir, { recursive: true });

const NOTICE = 'Bus positions are simulated using published schedules and estimated journey durations. They are not live GPS locations.';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.json': 'application/json', '.wxss': 'text/css', '.wxml': 'text/plain', '.css': 'text/css', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = path.join(WX, url);
  if (!file.startsWith(WX) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404);
    res.end('not found');
    return;
  }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

const channel = process.env.BROWSER_CHANNEL ?? 'msedge';
const browser = await chromium.launch({
  channel: channel === 'bundled' ? undefined : channel,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

const failures = [];
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) failures.push(what);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Waits until the condition holds (true), or gives up after `ms` (false). */
async function until(cond, ms = 4000) {
  for (const t0 = Date.now(); Date.now() - t0 < ms; await sleep(100)) if (await cond()) return true;
  return Boolean(await cond());
}
// ONLY=phone,directions runs just those scenarios (phone, directions, simulator, evening, ipad)
const only = (process.env.ONLY ?? '').split(',').map((x) => x.trim()).filter(Boolean);
const want = (name) => !only.length || only.includes(name);

async function open(name, { w = 390, h = 844, query = {} } = {}) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('pageerror', (e) => console.log(`     page error: ${e.message}`));
  const qs = new URLSearchParams({ w, h, ...query }).toString();
  await page.goto(`${base}/test/harness/page.html?${qs}`);
  const state = () => page.evaluate(() => window.__state);
  const send = (msg) => page.evaluate((m) => window.__worker.postMessage(m), msg);
  let asked = 0;
  const ask = async (keys, insets = false) => {
    const id = `q${++asked}`;
    await send({ type: 'state', id, keys, insets });
    for (let i = 0; i < 40; i++) {
      await sleep(50);
      const a = (await state()).answers[id];
      if (a) return a;
    }
    return {};
  };
  const text = () => page.evaluate(() => document.getElementById('root').innerText);
  const shot = (n) => page.screenshot({ path: path.join(outDir, `${n}.png`) });
  // first frame, then the after-first-frame layers (labels, buses, scenery)
  let s;
  for (let i = 0; i < 60; i++) {
    await sleep(500);
    s = await state();
    if (s.frames > 20 && s.data.ov.length > 20 && s.data.ui.k.length > 2) break;
  }
  await sleep(4000);
  s = await state();
  const errors = s.logs.filter((l) => l.level === 'error');
  check(errors.length === 0, `${name}: no errors${errors.length ? `\n      ${errors.map((e) => e.text.split('\n').slice(0, 3).join(' | ')).join('\n      ')}` : ''}`);
  check(s.frames > 20, `${name}: the scene keeps drawing (${s.frames} frames)`);
  const shown = s.data.ov.filter((it) => it.show);
  check(s.data.ov.length > 20 && shown.length > 3, `${name}: labels over the map arrive (${s.data.ov.length} items, ${shown.length} on screen)`);
  check(s.data.ui.k.length > 2, `${name}: the UI tree arrives (${s.data.ui.k.length} top-level parts)`);
  const started = s.logs.find((l) => l.text.startsWith('scene started'));
  if (started) console.log(`     ${started.text}`);
  const warns = [...new Set(s.logs.filter((l) => l.level === 'warn').map((l) => l.text.split('\n')[0].slice(0, 160)))];
  if (warns.length) console.log(`     warnings:\n       ${warns.slice(0, 12).join('\n       ')}`);
  await shot(`${name}`);
  return { page, state, send, ask, text, shot };
}

/** The deepest nesting of the UI tree (the WXML has one template per depth: build.mjs UI_DEPTH). */
function depth(nodes, d = 1) {
  let m = 0;
  for (const n of nodes || []) m = Math.max(m, d, depth(n.k, d + 1));
  return m;
}

try {
  // ---------------------------------------------------------------- a phone at 10:00, English
  const phone = want('phone') && (await open('phone', { query: { at: '2026-12-16T10:00' } }));
  if (phone) {
    const { page, state, send, ask, text, shot } = phone;
    const t0 = await text();
    check(t0.includes('CUHK-SZ Wayfinder') && t0.includes('Upper') && t0.includes('10:00'), 'phone: the top bar is drawn (name, areas, clock)');
    const ins = (await ask([], true)).insets;
    check(ins && ins.top > 40, `phone: panels are measured for the camera fit (top inset ${ins?.top?.toFixed?.(0)} px)`);

    // one-finger drag on the map: pans it, so the labels move
    const before = (await state()).data.ov.filter((it) => it.show).map((it) => [it.id, it.x, it.y]);
    await page.mouse.move(200, 480);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(200 + i * 8, 480 - i * 12);
    await page.mouse.up();
    await sleep(1200);
    const after = new Map((await state()).data.ov.filter((it) => it.show).map((it) => [it.id, [it.x, it.y]]));
    const moved = before.filter(([id, x, y]) => after.has(id) && Math.hypot(after.get(id)[0] - x, after.get(id)[1] - y) > 20).length;
    check(moved > 0, `phone: a drag moves the map (${moved} labels moved)`);

    // a tap on empty ground clears a selection
    await send({ type: 'store', fn: 'selectBuilding', args: ['way/1000'] });
    await sleep(600);
    const sel1 = await ask(['selectedBuildingId']);
    await page.mouse.click(40, 640);
    await sleep(900);
    const sel2 = await ask(['selectedBuildingId']);
    check(sel1.selectedBuildingId === 'way/1000' && sel2.selectedBuildingId === null, 'phone: a tap on empty ground clears the selection');

    // a stop badge over the map: a tap on the drawn view selects the stop and opens its card
    const badge = page.locator('.stop-badge').first();
    await badge.dispatchEvent('click');
    await sleep(900);
    const stop = await ask(['selectedStopKey']);
    check(Boolean(stop.selectedStopKey), `phone: tapping a stop badge selects the stop (${stop.selectedStopKey})`);
    await shot('phone-stop-card');
    check((await text()).includes(NOTICE), 'phone: the stop card shows the simulation notice verbatim');
    await send({ type: 'store', fn: 'clearSelection' });
    await sleep(500);

    // the Buildings button opens the bottom sheet; search filters the list; a result opens its card
    await page.getByText('Buildings', { exact: true }).first().click();
    await sleep(700);
    check((await ask(['panelOpen'])).panelOpen === true, 'phone: the Buildings button opens the panel');
    const search = page.locator('input[placeholder^="Search buildings"]');
    await search.click();
    await search.fill('library');
    check(await until(async () => /University Library/.test(await text())), 'phone: typing in the search box filters the building list');
    await shot('phone-search');
    await page.locator('.t-aside').getByText(/University Library/).first().click();
    await until(async () => (await text()).includes('Data sources'));
    const picked = await ask(['selectedBuildingId']);
    check(Boolean(picked.selectedBuildingId), `phone: a search result opens its building (${picked.selectedBuildingId})`);
    await shot('phone-building-card');
    // <details>: the data sources open on a tap
    const srcBefore = (await text()).includes('OpenStreetMap');
    await page.getByText('Data sources', { exact: true }).click();
    // (the headless GPU is the CPU, so the page's worker can take a moment to answer the tap)
    const srcAfter = await until(async () => (await text()).includes('OpenStreetMap'));
    check(!srcBefore && srcAfter, `phone: "Data sources" opens (details/summary)${srcBefore || !srcAfter ? ` (before ${srcBefore}, after ${srcAfter})` : ''}`);
    await send({ type: 'store', fn: 'clearSelection' });
    await sleep(400);

    // the shuttle tab: every line, Line 3 included, and the notice
    await send({ type: 'store', fn: 'setPanelOpen', args: [true] });
    await sleep(300);
    await page.getByText('Shuttles', { exact: true }).first().click();
    await until(async () => (await text()).includes(NOTICE) && /Line 3|3号线/.test(await text()));
    await shot('phone-shuttles');
    const st = await text();
    check(/Line 3|3号线/.test(st) || (await page.locator('.line-badge', { hasText: /^3$/ }).count()) > 0, 'phone: the shuttle panel lists Line 3');
    check(st.includes(NOTICE), 'phone: the shuttle panel shows the simulation notice verbatim');

    // the lighting popover (a React portal): opens from the clock, closes on a tap on the map
    await send({ type: 'store', fn: 'setPanelOpen', args: [false] });
    await sleep(300);
    // (the demo clock runs on from 10:00)
    await page.getByText(/^10:0\d$/).first().click();
    check(await until(async () => (await text()).includes('Time and lighting')), 'phone: the clock opens the time-and-lighting panel');
    check((await page.locator('slider').count()) > 0, 'phone: the brightness slider is drawn');
    await shot('phone-lighting');
    await page.mouse.click(300, 805);
    check(await until(async () => !(await text()).includes('Time and lighting')), 'phone: a tap outside closes it');

    // language: the button switches the UI and the navigation bar title
    await page.getByText('中文', { exact: true }).first().click();
    await until(async () => (await text()).includes('上园') && (await state()).title.includes('校园导航'));
    const zh = await state();
    check(zh.title === 'CUHK-SZ Wayfinder 校园导航' && (await text()).includes('上园'), `phone: 中文 switches the UI and the title ("${zh.title}")`);
    await shot('phone-zh');
    const d = Math.max(depth(zh.data.ui.k), zh.maxDepth);
    check(d < 32, `phone: the UI tree fits the WXML templates (deepest ${d} of 32, over every panel opened)`);
    await page.close();
  }

  // ------------------------------------------- directions and navigation, a phone at 12:20 on a weekday
  const dir = want('directions') && (await open('directions', { query: { at: '2026-12-16T12:20' } }));
  if (dir) {
    const { page, state, send, ask, text, shot } = dir;
    await page.getByText('Buildings', { exact: true }).first().click();
    await sleep(700);
    await page.locator('.t-aside').getByText('Directions', { exact: true }).first().click();
    await sleep(800);
    // each end: tap the field, type, tap a suggestion (the field loses focus before the tap lands)
    const end = async (placeholder, typed, pick) => {
      const field = page.locator(`input[placeholder="${placeholder}"]`);
      await field.click();
      await field.fill(typed);
      const option = page.locator('.t-li').getByText(pick).first();
      if (!(await until(async () => (await option.count()) > 0))) {
        await shot('directions-no-suggestion');
        throw new Error(`no suggestion ${pick} after typing "${typed}"; the page shows:\n${(await text()).slice(0, 600)}`);
      }
      await option.click();
      await sleep(900);
    };
    await end('Starting point', 'Harmonia', /Harmonia College Block A/);
    await end('Destination', 'library', /University Library/);
    await until(async () => (await text()).includes('Start navigation'));
    const r = await ask(['routeFromId', 'routeToId']);
    check(Boolean(r.routeFromId && r.routeToId), `directions: tapping a suggestion sets each end (${r.routeFromId} → ${r.routeToId})`);
    await shot('directions-route');
    const t1 = await text();
    check(t1.includes('Start navigation'), 'directions: a route is offered with "Start navigation"');
    await page.getByText('Start navigation', { exact: true }).first().click();
    check(await until(async () => (await text()).includes('Finding your location')), 'directions: navigation asks for the location first');
    // WeChat's privacy consent comes first (base library 2.32.3+): the sheet, then "Agree"
    const sheet = page.locator('.wf-privacy');
    check(await until(async () => (await sheet.count()) === 1) && (await sheet.innerText()).includes('never stored or sent anywhere'), 'directions: the privacy sheet asks before the first use of the location');
    await shot('directions-privacy');
    await page.locator('#wf-privacy-agree').click();
    check(await until(async () => (await sheet.count()) === 0), 'directions: "Agree" closes the sheet and lets WeChat go on');
    await sleep(300);
    // the phone's position arrives (GCJ-02, as wx.onLocationChange reports it): Harmonia College Block A
    await send({ type: 'location', res: { latitude: 22.689573, longitude: 114.204205, accuracy: 8, horizontalAccuracy: 8, verticalAccuracy: 0, altitude: 0, speed: 0 } });
    await until(async () => /buses going your way/i.test(await text()) && /In \d|Head |Step \d+ of \d+/.test(await text()));
    const nav = await ask(['navActive', 'routeChoice', 'myStatus']);
    const t2 = await text();
    check(nav.navActive === true && nav.myStatus === 'on' && /In \d|Head |Step \d+ of \d+/.test(t2), `directions: with a position, navigation shows the first step (${nav.myStatus})`);
    // (innerText applies the heading's CSS uppercase)
    check(/buses going your way/i.test(t2), 'directions: navigation lists the ways to go ("Buses going your way")');
    // (the bus choices' labels read "Line 2 from Stop at 12:31, arrive 12:40": strings.ts navBusChoice)
    const chips = page.locator('[aria-label*=" from "][aria-label*=", arrive "]');
    const nChips = await chips.count();
    console.log(`     ${nChips} bus option(s) at 12:20`);
    if (nChips > 0) {
      await chips.first().click();
      await until(async () => (await ask(['routeChoice'])).routeChoice === 0);
      const c = await ask(['routeChoice', 'navActive']);
      check(c.routeChoice === 0 && c.navActive === true, 'directions: a tap on a bus going your way switches the guidance to it');
    }
    await shot('directions-nav');
    const s = await state();
    check(s.data.ui.k.length > 0 && s.maxDepth < 32, `directions: the UI tree fits the WXML templates (deepest ${s.maxDepth} of 32)`);
    check(!(await text()).includes('undefined'), 'directions: no "undefined" in the drawn text');
    await page.getByText('Exit', { exact: true }).first().click();
    check(await until(async () => (await ask(['navActive'])).navActive === false), 'directions: Exit ends navigation');
    const errors = (await state()).logs.filter((l) => l.level === 'error');
    check(errors.length === 0, `directions: no errors while planning and navigating${errors.length ? `\n      ${errors.map((e) => e.text.split('\n')[0]).join('\n      ')}` : ''}`);
    await page.close();
  }

  // ---------------------------------------------------------------- WeChat DevTools' simulator
  // The simulator draws every canvas above the page, so there the scene is drawn off screen and
  // its frames go to an <image> under the UI (src/scene/frames.ts).
  const sim = want('simulator') && (await open('simulator', { query: { at: '2026-12-16T10:00', sim: '1' } }));
  if (sim) {
    const { page, state, text } = sim;
    check((await text()).includes('CUHK-SZ Wayfinder'), 'simulator: the UI is drawn');
    // (every drawn frame goes to the page, up to about 12 a second; the harness draws slowly)
    const s0 = await state();
    await sleep(3000);
    const s1 = await state();
    const drawn = s1.frames - s0.frames;
    const sent = (s1.frameCount || 0) - (s0.frameCount || 0);
    check(sent >= 1 && sent >= Math.min(drawn, 36) * 0.6, `simulator: frames keep coming to the page (${sent} sent of ${drawn} drawn in 3 s)`);
    const img = await page.evaluate(async () => {
      const el = document.getElementById('map');
      await el.decode().catch(() => {});
      const c = document.createElement('canvas');
      c.width = el.naturalWidth;
      c.height = el.naturalHeight;
      const g = c.getContext('2d');
      g.drawImage(el, 0, 0);
      const seen = new Set();
      for (let y = 0.15; y < 1; y += 0.1) for (let x = 0.1; x < 1; x += 0.1) {
        const d = g.getImageData(Math.floor(x * c.width), Math.floor(y * c.height), 1, 1).data;
        seen.add(`${d[0] >> 4},${d[1] >> 4},${d[2] >> 4}`);
      }
      // the brand in the top bar: the UI must be what is on top there, not the map
      const brand = [...document.querySelectorAll('#root view')].filter((v) => v.childElementCount === 0 && v.textContent.trim() === 'CUHK-SZ Wayfinder')[0];
      const b = brand && brand.getBoundingClientRect();
      const hit = b && document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      return { tag: el.tagName, w: el.naturalWidth, colours: seen.size, uiOnTop: Boolean(hit && hit !== el && brand.contains(hit)) };
    });
    check(img.tag === 'IMG' && img.w === 390, `simulator: the map is an image of the frames, one pixel per point (${img.tag} ${img.w} px wide)`);
    check(img.colours > 8, `simulator: the image shows the 3D map (${img.colours} colours sampled)`);
    check(img.uiOnTop, 'simulator: the UI is drawn over the map');
    // a drag on the image pans the map (an image's touches carry clientX, clientY, not x, y)
    const before = (await state()).data.ov.filter((it) => it.show).map((it) => [it.id, it.x, it.y]);
    await page.mouse.move(200, 480);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(200 + i * 8, 480 - i * 12);
    await page.mouse.up();
    // (the labels move with the frames sent to the page, which come slowly in the harness)
    let moved = 0;
    await until(async () => {
      const after = new Map((await state()).data.ov.filter((it) => it.show).map((it) => [it.id, [it.x, it.y]]));
      moved = before.filter(([id, x, y]) => after.has(id) && Math.hypot(after.get(id)[0] - x, after.get(id)[1] - y) > 20).length;
      return moved > 0;
    }, 5000);
    check(moved > 0, `simulator: a drag on the image moves the map (${moved} labels moved)`);
    await page.close();
  }

  // ---------------------------------------------------------------- evening, Chinese, demo location, iPad portrait
  const evening = want('evening') && (await open('evening-zh', { w: 820, h: 1180, query: { at: '2026-12-16T18:40', loc: '22.6926,114.2105', lang: 'zh' } }));
  if (evening) {
    const { page, text } = evening;
    check((await page.locator('.me-marker').count()) > 0, 'evening: the demo location shows the blue dot');
    check((await text()).includes('演示位置'), 'evening: the demo location is labelled (footer)');
    await page.close();
  }

  // ---------------------------------------------------------------- iPad landscape
  const pad = want('ipad') && (await open('ipad', { w: 1180, h: 820, query: { at: '2026-12-16T15:30' } }));
  if (pad) {
    const { page, text, ask } = pad;
    const tx = await text();
    check(tx.includes(NOTICE), 'ipad: the footer shows the simulation notice verbatim');
    check(tx.includes('Demo time'), 'ipad: the demo clock is labelled');
    const st = await ask(['panelOpen'], true);
    check(st.panelOpen === true && st.insets?.left > 200, `ipad: the side panel is open and the camera fit leaves it room (left inset ${st.insets?.left?.toFixed?.(0)} px)`);
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}

console.log(failures.length ? `\n${failures.length} check(s) failed` : '\nall checks passed');
process.exit(failures.length ? 1 : 0);
