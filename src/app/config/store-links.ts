/** Where the Bubble Hope mobile app lives. One place so every banner/button stays in sync. */
export const APP_STORE_URL = 'https://apps.apple.com/kw/app/bubble-hope/id6824494110';
export const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.hendal.bubble_hope';

/** Rabehni (ربحني) — the points & auctions app Bubble Hope orders feed into. */
export const RABEHNI_APP_STORE_URL = 'https://apps.apple.com/us/app/%D8%B1%D8%A8%D8%AD%D9%86%D9%8A/id6813184088';
export const RABEHNI_PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=hendal.rabhny.mazad&pcampaignid=web_share';
export const RABEHNI_WEB_URL = 'https://rabahni.com';

export type StorePlatform = 'ios' | 'android';

/**
 * The store that matches the device the site is opened on:
 * iPhone / iPad / Mac -> App Store; Android, Windows, Linux (and anything else) -> Google Play.
 */
export function detectStorePlatform(): StorePlatform {
  if (typeof navigator === 'undefined') return 'android';
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  // iPadOS 13+ and macOS both report "Macintosh".
  if (/Macintosh|Mac OS X/i.test(ua)) return 'ios';
  return 'android';
}

/** The store link for this visitor's device. */
export function storeUrlForDevice(urls = { ios: APP_STORE_URL, android: PLAY_STORE_URL }): string {
  return urls[detectStorePlatform()];
}
