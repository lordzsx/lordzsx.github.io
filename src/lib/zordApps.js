// The other Zord apps shown under the download sheet. Edit this list to change
// a name, description, website, APK or logo; the sheet reads it as-is.
// Keep `version`, `size` and `updated` in step with each release. `apkMirror`
// and `logoMirror` are fallbacks for networks that cannot reach the github.io
// domains: the sheet offers them when the official host fails to load.
export const ZORD_APPS = [
  {
    id: 'zord-chat',
    name: { ar: 'زورديا', en: 'Zordia' },
    note: {
      ar: 'محادثات ومكالمات وقصص وريلز مع أصدقائك، بحسابك وبريدك وكلمة مرورك، ويتحدّث من نفسه.',
      en: 'Chats, calls, stories and reels with your friends, on your own e-mail and password, and it updates itself.',
    },
    version: '1.2.0',
    size: 3630819,
    updated: '2026-12-26',
    android: '7.0+',
    site: 'https://zord-chat.github.io/',
    apk: 'https://zord-chat.github.io/zord-chat.apk',
    apkMirror: 'https://rawcdn.githack.com/Zord-Chat/zord-chat.github.io/main/cdn/zord-chat.apk',
    logo: 'https://zord-chat.github.io/icon-192.png',
    logoMirror: 'https://rawcdn.githack.com/Zord-Chat/zord-chat.github.io/main/icon-192.png',
  },
  {
    id: 'zord-browser',
    name: { ar: 'Zord Web', en: 'Zord Web' },
    note: {
      ar: 'متصفح أندرويد يحجب الإعلانات والمتعقّبين ويمسح أثرك بلمسة، ويتحدّث من نفسه.',
      en: 'An Android browser that blocks ads and trackers and erases your trail in one tap, and updates itself.',
    },
    version: '2.4.0',
    size: 4725049,
    updated: '2026-12-26',
    android: '8.0+',
    site: 'https://zord-browser.github.io/',
    apk: 'https://zord-browser.github.io/app/Zord-2.4.0.apk',
    apkMirror: 'https://rawcdn.githack.com/zord-browser/zord-browser.github.io/main/app/Zord-2.4.0.apk',
    logo: 'https://zord-browser.github.io/icon-192.png',
    logoMirror: 'https://rawcdn.githack.com/zord-browser/zord-browser.github.io/main/icon-192.png',
  },
];

/** My Zord's own APK, served from this site. */
export const SELF_APK_SIZE = 944645;

/** A short, localised file size: 1.3 MB, or 1.3 م.ب in Arabic. */
export function sizeLabel(bytes, en) {
  const mb = bytes / 1048576;
  if (mb >= 1) return `${mb.toFixed(1)} ${en ? 'MB' : 'م.ب'}`;
  return `${Math.round(bytes / 1024)} ${en ? 'KB' : 'ك.ب'}`;
}
