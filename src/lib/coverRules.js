import { libraryKey } from './libraryKey.js';

/** "anime:52991", "manga:al:123", or '' for something the cover system does not know. */
export function coverKey(section, id) {
  // Some saved rows write an AniList number as "al-123".
  const key = libraryKey(section, id).replace(/:al-(?=\d)/, ':al:');
  return /^(anime|manga):(\d{1,9}|al:\d{1,9}|md:[0-9a-f-]{36})$/.test(key) ? key : '';
}

const MD_FILE = /^https:\/\/uploads\.mangadex\.org\/covers\/([0-9a-f-]{36}\/[0-9a-f-]{36}\.\w{3,4})$/;

/** The address the app loads a cover from: MangaDex's picture host does not serve other sites. */
export function coverSrc(url, base, width = '512') {
  const file = MD_FILE.exec(String(url || ''))?.[1];
  return file && base ? `${base}/functions/v1/covers?file=${file}&w=${width}` : url || null;
}
