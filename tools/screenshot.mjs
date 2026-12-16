// Visual smoke test: open the app in the locally installed Edge/Chrome (headless), wait for the
// 3D scene, save screenshots at laptop / iPad / phone sizes and report console errors.
// Usage: node tools/screenshot.mjs [url] [outDir]   (start `npm run preview` first)
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const url = process.argv[2] ?? 'http://localhost:4173/';
const out = process.argv[3] ?? 'screenshots';
mkdirSync(out, { recursive: true });

const viewports = [
  { name: 'laptop', width: 1440, height: 900, dpr: 1, mobile: false },
  { name: 'ipad', width: 1024, height: 1366, dpr: 1, mobile: true },
  { name: 'phone', width: 390, height: 844, dpr: 2, mobile: true },
];

// BROWSER_CHANNEL=bundled uses Playwright's own Chromium (npx playwright install chromium)
const channel = process.env.BROWSER_CHANNEL ?? 'msedge';
const browser = await chromium.launch({
  channel: channel === 'bundled' ? undefined : channel,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
// a simulated GPS position on the Lower Campus, between Teaching A and Teaching B (WGS-84)
const ON_CAMPUS = { latitude: 22.69243, longitude: 114.21018, accuracy: 12 };
let failures = 0;
for (const vp of viewports) {
  const page = await browser.newPage({
    viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.dpr, isMobile: vp.mobile, hasTouch: vp.mobile,
    permissions: ['geolocation'], geolocation: ON_CAMPUS,
  });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForSelector('canvas', { timeout: 30000 });
  await page.waitForTimeout(6000); // let geometry build and the first frames render
  await page.screenshot({ path: `${out}/${vp.name}-overview.png` });

  // select a building from the list (phone: open the panel first)
  const panelButton = page.getByRole('button', { name: /^(Buildings|建筑)$/ });
  if (await panelButton.count()) await panelButton.first().click();
  await page.getByPlaceholder(/Search buildings|搜索建筑/).fill('library');
  await page.locator('aside').getByRole('button', { name: /University Library/ }).first().click();
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}/${vp.name}-selected.png` });

  // compass (north-up), then back to the whole-campus overview
  await page.getByRole('button', { name: /north-up|正北朝上/ }).click();
  await page.waitForTimeout(1800);
  await page.screenshot({ path: `${out}/${vp.name}-north.png` });
  await page.getByRole('button', { name: /^(All|Whole campus|全校|全校园)$/ }).first().click();
  await page.waitForTimeout(2000);
  await page.screenshot({ path: `${out}/${vp.name}-all.png` });

  // shuttles: open the tab, expand Line 2, show it on the map, then open a stop
  const reopen = page.getByRole('button', { name: /^(Buildings|建筑|Directions|路线|Shuttles|校巴|About|关于)$/ });
  if (await reopen.count()) await reopen.first().click();
  await page.getByRole('tab', { name: /^(Shuttles|校巴)$/ }).click();
  await page.locator('aside').getByRole('button', { name: /Line 2/ }).first().click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/${vp.name}-shuttles.png` });
  await page.getByRole('button', { name: /^(Show on map|在地图上显示)$/ }).click();
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}/${vp.name}-line2.png` });
  await page.getByRole('button', { name: 'Student Centre', exact: true }).click();
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}/${vp.name}-stop.png` });
  // a simulated bus: open its card from a badge on screen and follow it (skipped when none is running)
  const badge = page.locator('.bus-badge:visible').first();
  if (await badge.count()) {
    await badge.evaluate((e) => e.click()); // a DOM click: the badge moves with its bus
    await page.waitForTimeout(1200);
    await page.getByRole('button', { name: /^(Follow|跟随)$/ }).evaluate((e) => e.click());
    await page.waitForTimeout(4000);
    await page.screenshot({ path: `${out}/${vp.name}-bus.png` });
  } else console.log(`${vp.name}: no simulated bus on screen at this time`);
  // directions: Muse College Block A to the University Library, walking, then the first bus option
  if (await reopen.count()) await reopen.first().click();
  await page.getByRole('tab', { name: /^(Directions|路线)$/ }).click();
  await page.getByPlaceholder(/^(Starting point|起点)$/).fill('muse college block a');
  await page.getByRole('option').first().getByRole('button').click();
  await page.getByPlaceholder(/^(Destination|目的地)$/).fill('library');
  await page.getByRole('option').first().getByRole('button').click();
  await page.waitForTimeout(800);
  await page.getByRole('radio').first().click();
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}/${vp.name}-walk.png` });
  const busOption = page.getByRole('radio').nth(1);
  if (await busOption.count()) {
    await busOption.click();
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${out}/${vp.name}-walk-bus.png` });
  }
  // my location: find it, then a destination on its own starts from it, with guidance
  await page.getByRole('button', { name: /^(Clear route|清除路线)$/ }).click();
  await page.getByRole('button', { name: /^(Show my location|显示我的位置)$/ }).click();
  await page.waitForTimeout(2500);
  await page.getByPlaceholder(/^(Destination|目的地)$/).fill('library');
  await page.getByRole('option').first().getByRole('button').click();
  await page.waitForTimeout(2500);
  const from = await page.getByPlaceholder(/^(Starting point|起点)$/).inputValue();
  if (!/^(My location|我的位置)$/.test(from)) errors.push(`location: the route does not start from my location ("${from}")`);
  await page.screenshot({ path: `${out}/${vp.name}-location.png` });
  console.log(`${vp.name}: ${errors.length ? errors.length + ' console error(s)' : 'no console errors'}`);
  for (const e of errors.slice(0, 5)) console.log('   ', e.slice(0, 300));
  failures += errors.length;
  await page.close();
}
await browser.close();
process.exit(failures ? 1 : 0);
