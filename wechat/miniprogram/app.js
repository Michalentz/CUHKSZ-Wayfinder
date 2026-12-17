// The app's code is one bundle, built from the website's source by wechat/build.mjs.
const core = require('./lib/core.js');

App({
  onLaunch() {
    // The scenery round the campus is a subpackage loaded after the first frame. Only a file
    // outside the bundle can call require.async, with a path relative to itself.
    core.setRequireAsync((p) => require.async(p));
  },
});
