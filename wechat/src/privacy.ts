import { useAppStore } from '../../src/state/useAppStore';
import { queue } from './ui/sink';

declare const wx: WechatMiniprogram.Wx;

/**
 * WeChat's privacy consent (base library 2.32.3 and later). The first time a privacy API is called
 * (here only the location, after a tap on the location button), WeChat holds the call and asks the
 * Mini Program to show its privacy notice, then to pass on the person's answer. The notice is a
 * small sheet on the page (pages/index/index.wxml, "privacy"), and "Agree" must be WeChat's own
 * <button open-type="agreePrivacyAuthorization">. On older base libraries this never fires.
 *
 * The position itself still stays on the device (D30): the sheet only says so and lets WeChat go on.
 */
type Answer = { event: 'agree' | 'disagree' | 'exposureAuthorization'; buttonId?: string };
let pending: ((a: Answer) => void) | null = null;

/** The id of the sheet's agree button (index.wxml): WeChat checks that this button was tapped. */
export const AGREE_ID = 'wf-privacy-agree';

const TEXT = {
  en: {
    title: 'Your location',
    body: 'To show where you are on the map and guide you, the Mini Program uses your location. It stays on this device and is never stored or sent anywhere.',
    read: 'Read the privacy guide',
    agree: 'Agree',
    decline: 'Not now',
  },
  zh: {
    title: '你的位置',
    body: '为了在地图上显示你的位置并为你导航，小程序会使用你的位置信息。位置只在本机使用，不会保存，也不会上传。',
    read: '查看隐私保护指引',
    agree: '同意',
    decline: '暂不',
  },
};

export function watchPrivacy() {
  if (typeof wx.onNeedPrivacyAuthorization !== 'function') return;
  wx.onNeedPrivacyAuthorization((resolve) => {
    // a second request while the sheet is open: the first one is answered "not now"
    if (pending) pending({ event: 'disagree' });
    // (the typings call it a result object; WeChat's documentation: the listener's first argument is resolve)
    pending = resolve as unknown as (a: Answer) => void;
    queue('privacy', TEXT[useAppStore.getState().language === 'zh' ? 'zh' : 'en']);
    pending({ event: 'exposureAuthorization' });
  });
}

/** The sheet's buttons. "Agree" comes from WeChat's agreePrivacyAuthorization event. */
export function answerPrivacy(agree: boolean) {
  const resolve = pending;
  pending = null;
  queue('privacy', null);
  resolve?.(agree ? { event: 'agree', buttonId: AGREE_ID } : { event: 'disagree' });
}

/** WeChat's own page with the Mini Program's privacy guide (set in the mp console). */
export function openPrivacyGuide() {
  if (typeof wx.openPrivacyContract === 'function') wx.openPrivacyContract({});
}
