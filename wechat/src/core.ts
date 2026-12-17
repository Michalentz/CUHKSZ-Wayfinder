// The browser stand-ins and polyfills come first, before any other module runs.
import './shims/globals';

/**
 * The Mini Program's code, bundled into miniprogram/lib/core.js by wechat/build.mjs. The page file
 * is a thin wrapper that hands the page definition from here to Page():
 *   pages/index/index.js          Page(require('../../lib/core.js').indexPage)
 * Everything shares one copy of this module, so one store, one clock and one scene.
 */

export { indexPage } from './page';
export { setRequireAsync } from './platform';

// for the test harness (wechat/test), which drives the same code outside WeChat
export { startScene } from './scene/runtime';
export * as overlay from './scene/overlay';
export * as uiEvents from './ui/events';
export { attach as attachPage, flush as flushPage } from './ui/sink';
export { onHeading, setLaunchQuery, hudInsets, viewportWidth, viewportHeight } from './platform';
export { useAppStore } from '../../src/state/useAppStore';
export { startDemoClock } from '../../src/services/appClock';
