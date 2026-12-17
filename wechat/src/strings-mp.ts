import { STRINGS } from '../../src/i18n/strings';

/**
 * The few messages whose website wording names the browser or a web page. The Mini Program says
 * the same things in its own terms (applied once, before the UI first renders).
 */
Object.assign(STRINGS.en, {
  locDenied: 'Location is not allowed for this Mini Program. Tap the location button again to allow it.',
  locInsecure: 'WeChat did not share your location with the Mini Program.',
  locUnavailable: 'WeChat cannot tell the app where you are on this device.',
  demoTime: 'Demo time: the clock was set by the link that opened the Mini Program, not the device clock.',
  demoLocation: 'Demo location: set by the link that opened the Mini Program, not by this device.',
});
Object.assign(STRINGS.zh, {
  locDenied: '此小程序未获准使用位置。再点一次定位按钮即可允许。',
  locInsecure: '微信未向小程序提供你的位置。',
  locUnavailable: '微信无法在此设备上提供你的位置。',
  demoTime: '演示时间：时钟由打开小程序的链接设定，而非设备时钟。',
  demoLocation: '演示位置：由打开小程序的链接设定，并非本设备的位置。',
});
