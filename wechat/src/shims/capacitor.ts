/**
 * '@capacitor/core' for the Mini Program. The shared UI asks Capacitor whether it runs inside an
 * installed app, to hide the Android download link from the app itself; a Mini Program is not a
 * browser either, and WeChat does not allow APK downloads, so the answer is yes.
 */
export const Capacitor = {
  isNativePlatform: () => true,
  getPlatform: () => 'wechat',
};
