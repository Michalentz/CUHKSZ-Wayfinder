#!/usr/bin/env node
/**
 * Builds the WeChat Mini Program's code from the shared source.
 *
 *   node wechat/build.mjs            minified build into wechat/miniprogram/
 *   node wechat/build.mjs --dev      readable build (no minifying), for debugging in WeChat DevTools
 *   node wechat/build.mjs --watch    rebuild on every change
 *
 * Output (generated; do not edit):
 *   wechat/miniprogram/lib/core.js         the app: shared logic, data, 3D scene, the WXML components' logic
 *   wechat/miniprogram/lib/assets/…         images the bundle imports (the cloud mask)
 *   wechat/miniprogram/scenery/data.js      the buildings and trees round the campus (subpackage, loaded later)
 *   wechat/miniprogram/pages/index/ui.wxml  the templates that draw the UI tree (one per depth)
 *   wechat/miniprogram/pages/index/index.wxss  the website's stylesheet as WXSS (tools/build-wxss.mjs)
 *   wechat/THIRD_PARTY_NOTICES.txt          licence comments of the bundled libraries
 *
 * What the build changes compared with the website (vite.config.ts):
 *   - src/platform/index.ts (website)  → wechat/src/platform.ts (wx APIs)
 *   - '@react-three/drei'              → wechat/src/scene/drei.tsx (an <Html> that draws through the page)
 *   - 'three' (r187, WebGL 2 only)     → 'three-webgl1' (three r162, the last release with WebGL 1,
 *                                        which is what WeChat documents for <canvas type="webgl">)
 *   - 'react-dom'                      → wechat/src/shims/react-dom.ts (createPortal for the UI renderer)
 *   - '@capacitor/core'                → wechat/src/shims/capacitor.ts (not a browser: no APK link)
 *   - requestAnimationFrame, performance, URLSearchParams, Intl (where missing) come from wechat/src/shims/globals.ts
 *   - 'wf:react-reconciler'            → the react-reconciler that React Three Fiber bundles, so the
 *                                        UI renderer (wechat/src/ui) shares it instead of a second copy
 */
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildWxss } from './tools/build-wxss.mjs';

const WX = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(WX, '..');
const MP = path.join(WX, 'miniprogram');
const args = new Set(process.argv.slice(2));
const dev = args.has('--dev');
const watch = args.has('--watch');

/** WeChat's limits: 2 MB for the main package and for each subpackage, 20 MB in all. */
const MAIN_LIMIT = 2 * 1024 * 1024;
const SUB_LIMIT = 2 * 1024 * 1024;

const webPlatform = path.join(ROOT, 'src', 'platform');
const wechatPlatform = path.join(WX, 'src', 'platform.ts');
const dreiShim = path.join(WX, 'src', 'scene', 'drei.tsx');
const r3fDist = path.join(ROOT, 'node_modules', '@react-three', 'fiber', 'dist');
const r3fEvents = () => {
  const f = fs.readdirSync(r3fDist).find((n) => /^events-[0-9a-f]+\.esm\.js$/.test(n));
  if (!f) throw new Error('React Three Fiber\'s ESM build (dist/events-*.esm.js) was not found');
  return path.join(r3fDist, f);
};

/** Swaps the website-only modules for the Mini Program's. */
const swaps = {
  name: 'wechat-swaps',
  setup(b) {
    b.onResolve({ filter: /(^|\/)platform(\/index(\.ts)?)?$/ }, (a) => {
      const abs = path.resolve(a.resolveDir, a.path).replace(/(\/|\\)index(\.ts)?$/, '');
      if (abs === webPlatform) return { path: wechatPlatform };
      return undefined;
    });
    b.onResolve({ filter: /^@react-three\/drei$/ }, () => ({ path: dreiShim }));
    b.onResolve({ filter: /^react-dom$/ }, () => ({ path: path.join(WX, 'src', 'shims', 'react-dom.ts') }));
    b.onResolve({ filter: /^@capacitor\/core$/ }, () => ({ path: path.join(WX, 'src', 'shims', 'capacitor.ts') }));
    // React Three Fiber's bundled react-reconciler factory, exported for the UI renderer
    b.onResolve({ filter: /^wf:react-reconciler$/ }, () => ({ path: r3fEvents() }));
    b.onLoad({ filter: /[\\/]@react-three[\\/]fiber[\\/]dist[\\/]events-[0-9a-f]+\.esm\.js$/ }, (a) => {
      const code = fs.readFileSync(a.path, 'utf8');
      if (!/\nfunction createReconciler\(config\)/.test(code)) return { errors: [{ text: 'createReconciler not found in React Three Fiber; check wf:react-reconciler in wechat/build.mjs' }] };
      return { contents: `${code}\nexport { createReconciler };\n`, loader: 'js' };
    });
    // the scenery round the campus goes in its own subpackage, never in the main package
    b.onResolve({ filter: /offCampus(Buildings|Trees)\.generated\.json$/ }, (a) => ({
      errors: [{ text: `${a.path} must not be bundled into core.js (imported from ${path.relative(ROOT, a.importer)}); it is loaded from the scenery subpackage` }],
    }));
  },
};

export function buildOptions(entry, outfile, extra = {}) {
  return {
    entryPoints: [entry],
    outfile,
    bundle: true,
    format: 'cjs',
    platform: 'neutral',
    target: 'es2017',
    mainFields: ['module', 'main'],
    conditions: ['module', 'import', 'default'],
    resolveExtensions: ['.tsx', '.ts', '.jsx', '.js', '.mjs', '.cjs', '.json'],
    jsx: 'automatic',
    minify: !dev,
    keepNames: false,
    sourcemap: false,
    legalComments: dev ? 'inline' : 'external',
    define: {
      'process.env.NODE_ENV': '"production"',
      'import.meta.env.DEV': 'false',
      'import.meta.env.PROD': 'true',
      'import.meta.env.MODE': '"production"',
    },
    alias: { three: 'three-webgl1' },
    inject: [path.join(WX, 'src', 'shims', 'globals.ts')],
    loader: { '.png': 'file' },
    assetNames: 'assets/[name]-[hash]',
    publicPath: '/lib',
    plugins: [swaps],
    metafile: true,
    logLevel: 'warning',
    ...extra,
  };
}

function writeScenery() {
  const dir = path.join(MP, 'scenery');
  fs.mkdirSync(dir, { recursive: true });
  const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'data', 'geography', f), 'utf8'));
  const data = { offCampusBuildings: read('offCampusBuildings.generated.json'), offCampusTrees: read('offCampusTrees.generated.json') };
  // JSON.parse of one string is quicker to load than the same data as an object literal
  const js = `// Generated by wechat/build.mjs from src/data/geography/*.generated.json: scenery only (D40, D43). Do not edit.\nmodule.exports = JSON.parse(${JSON.stringify(JSON.stringify(data))});\n`;
  fs.writeFileSync(path.join(dir, 'data.js'), js);
}

/**
 * WXML cannot call a template from itself, so the UI tree is drawn with one template per depth
 * (L0 → L1 → …), as Taro and Remax do. Node kinds: wechat/src/ui/nodes.ts.
 */
export const UI_DEPTH = 32;
function uiTemplates() {
  const level = (d) => {
    const kids = d + 1 < UI_DEPTH ? `<block wx:for="{{n.k}}" wx:key="i"><template is="L${d + 1}" data="{{n:item}}"/></block>` : '';
    return (
      `<template name="L${d}">` +
      `<view wx:if="{{n.n==='v'}}" class="{{n.c}}" style="{{n.s}}" data-i="{{n.i}}" data-hud="{{n.h}}" aria-label="{{n.al}}" catchtap="u">${kids}</view>` +
      `<block wx:elif="{{n.n==='t'}}">{{n.v}}</block>` +
      `<scroll-view wx:elif="{{n.n==='sv'}}" class="{{n.c}}" style="{{n.s}}" data-i="{{n.i}}" data-hud="{{n.h}}" aria-label="{{n.al}}" scroll-x="{{n.sx}}" scroll-y="{{n.sy}}" enhanced="{{true}}" show-scrollbar="{{false}}" catchtap="u"><view class="{{n.ic}}">${kids}</view></scroll-view>` +
      `<view wx:elif="{{n.n==='ic'}}" class="{{n.c}}" style="{{n.s}}" data-i="{{n.i}}" catchtap="u"/>` +
      `<input wx:elif="{{n.n==='in'}}" class="{{n.c}}" style="{{n.s}}" data-i="{{n.i}}" value="{{n.v}}" placeholder="{{n.p}}" placeholder-class="{{n.pc}}" focus="{{n.f}}" confirm-type="{{n.ct}}" disabled="{{n.d}}" bindinput="ui" bindfocus="uf" bindblur="ub" bindconfirm="uc"/>` +
      `<slider wx:elif="{{n.n==='sl'}}" class="{{n.c}}" style="{{n.s}}" data-i="{{n.i}}" min="{{n.mn}}" max="{{n.mx}}" step="{{n.st}}" value="{{n.v}}" disabled="{{n.d}}" activeColor="#4f6bd8" backgroundColor="#d9dde6" block-size="22" bindchanging="us" bindchange="us"/>` +
      `<view wx:elif="{{n.n==='cb'}}" class="{{n.c}} wf-checkbox {{n.on?'wf-on':''}}" style="{{n.s}}" data-i="{{n.i}}" catchtap="u"/>` +
      `</template>`
    );
  };
  const head = '<!-- Generated by wechat/build.mjs: templates that draw the UI tree (wechat/src/ui/nodes.ts). Do not edit. -->\n';
  return head + Array.from({ length: UI_DEPTH }, (_, d) => level(d)).join('\n') + '\n';
}

async function writePage() {
  const dir = path.join(MP, 'pages', 'index');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'ui.wxml'), uiTemplates());
  const { wxss, dropped } = await buildWxss({ root: ROOT, wx: WX });
  fs.writeFileSync(path.join(dir, 'index.wxss'), wxss);
  return { wxssKb: wxss.length / 1024, dropped };
}

function sizeOf(dir, skip = () => false) {
  let total = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (skip(p)) continue;
    total += e.isDirectory() ? sizeOf(p, skip) : fs.statSync(p).size;
  }
  return total;
}

const kb = (n) => `${(n / 1024).toFixed(0)} KB`;

function report() {
  const core = fs.statSync(path.join(MP, 'lib', 'core.js')).size;
  const sceneryDir = path.join(MP, 'scenery');
  const main = sizeOf(MP, (p) => p === sceneryDir);
  const sub = sizeOf(sceneryDir);
  console.log(`core.js ${kb(core)} · main package ${kb(main)} of ${kb(MAIN_LIMIT)} · scenery subpackage ${kb(sub)} of ${kb(SUB_LIMIT)}`);
  if (!dev && main > MAIN_LIMIT) throw new Error(`the main package is over WeChat's 2 MB limit (${kb(main)})`);
  if (sub > SUB_LIMIT) throw new Error(`the scenery subpackage is over WeChat's 2 MB limit (${kb(sub)})`);
}

function moveLegal() {
  const legal = path.join(MP, 'lib', 'core.js.LEGAL.txt');
  if (fs.existsSync(legal)) {
    fs.writeFileSync(
      path.join(WX, 'THIRD_PARTY_NOTICES.txt'),
      `Licence notices of the open-source libraries bundled into wechat/miniprogram/lib/core.js\n(React, React Three Fiber, drei, three.js, three-stdlib, zustand, SunCalc and their dependencies).\nThe full licences are in each package under node_modules/.\n\n${fs.readFileSync(legal, 'utf8')}`,
    );
    fs.rmSync(legal);
  }
}

async function main() {
  fs.rmSync(path.join(MP, 'lib'), { recursive: true, force: true });
  writeScenery();
  const page = await writePage();
  console.log(`index.wxss ${page.wxssKb.toFixed(0)} KB (${page.dropped} selectors dropped: hover, focus, attributes)`);
  const opts = buildOptions(path.join(WX, 'src', 'core.ts'), path.join(MP, 'lib', 'core.js'));
  if (watch) {
    const ctx = await esbuild.context({ ...opts, plugins: [...opts.plugins, { name: 'report', setup: (b) => b.onEnd(() => { try { moveLegal(); report(); } catch (e) { console.error(e.message); } }) }] });
    await ctx.watch();
    console.log('watching for changes…');
    return;
  }
  await esbuild.build(opts);
  moveLegal();
  report();
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e.message ?? e);
    process.exit(1);
  });
}
