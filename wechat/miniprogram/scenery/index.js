// The scenery subpackage holds data only (data.js, generated), which app.js loads with
// require.async. WeChat needs one page in a subpackage; this one is never opened. The require
// below also tells WeChat Developer Tools that data.js is used, so it is not left out.
require('./data.js');
Page({});
