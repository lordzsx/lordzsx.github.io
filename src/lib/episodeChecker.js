/**
 * episodeChecker.js: alerts for new episodes and chapters of library works.
 *
 * While the app is open it looks for:
 *   - episodes whose air time has passed (nextEpisodeAt, refreshed from AniList
 *     by libraryUpdater), so an alert never comes before the episode does;
 *   - chapters found by the server (chapter_latest, or release_events).
 * Each release alerts once: in the bell, and on the device when allowed. A
 * device registered with the server is rung by its push instead (webPush.js).
 * Gated by the "تنبيهات الحلقات الجديدة" toggle (default on).
 */

import { getSection, addNotification, isNotifEnabled } from './storage';
import { WATCHING_STATUSES, isAiringNow } from './workState';
import { followedManga } from './notifWatch';
import { latestChapters } from './chapterFeed';
import { isDevicePushOn, isInstantPushOn } from './webPush';
import { dispatch, wasSent } from './notificationService';
import { airedEpisodes, newChapters, releaseMessage } from './releaseAlerts';
import { scopedMigrate } from './accountScope';
import { detailPathFor } from './workId';
import { getLang } from './i18n';
import { getMarks } from './readMarks';
import { supabase } from '@/api/base44Client';

// The on/off toggle is a personal preference, scoped per account; the dedup
// and throttle bookkeeping stays device-level (it's not user-facing data, and
// sharing it across accounts only avoids a duplicate notification).
const ALERT_KEY = () => scopedMigrate('zord_eps_alerts_on');
const LAST_RUN = 'zord_eps_last_run';
const CHAPTER_WINDOW_MS = 2 * 24 * 60 * 60 * 1000;

export function isEpisodesAlertsOn() { return localStorage.getItem(ALERT_KEY()) !== 'false'; }
export function setEpisodesAlertsOn(v) { localStorage.setItem(ALERT_KEY(), String(v)); }

const followed = (section) => getSection(section).filter((i) => i.malId && WATCHING_STATUSES.includes(i.status)
  && isAiringNow(i) && isNotifEnabled(`mal_${i.malId}`, section));

function alertRelease(section, { item, number }, pushed = false) {
  const release = { malId: String(item.malId), title: item.title, type: section, number, imageUrl: item.imageUrl };
  if (wasSent(release)) return;
  addNotification({
    ...release,
    message: releaseMessage(section, number, getLang()),
    path: `${detailPathFor(section, item.malId)}?${section === 'anime' ? 'ep' : 'chapter'}=${number}`,
  });
  // The server's push already rang on this device: keep the bell entry only.
  dispatch(release, !pushed).catch(() => {});
}

async function recentChapters(keys) {
  const latest = await latestChapters(keys);
  if (latest.size) {
    return [...latest].filter(([, row]) => Date.now() - row.risenAt < CHAPTER_WINDOW_MS)
      .map(([key, row]) => `manga:${key}:ch:${row.number}`);
  }
  const since = new Date(Date.now() - CHAPTER_WINDOW_MS).toISOString();
  const { data } = await supabase.from('release_events').select('release_identifier')
    .eq('content_type', 'chapter').gt('detected_at', since).order('detected_at', { ascending: false }).limit(1000);
  return (data || []).map((row) => row.release_identifier);
}

export async function checkNewEpisodes() {
  if (!isEpisodesAlertsOn()) return;
  const aired = airedEpisodes(followed('anime'));
  const episodesPushed = aired.length > 0 && await isDevicePushOn('follow');
  aired.forEach((r) => alertRelease('anime', r, episodesPushed));

  const now = Date.now();
  if (now - parseInt(localStorage.getItem(LAST_RUN) || '0') < 15 * 60 * 1000) return; // throttle the request
  localStorage.setItem(LAST_RUN, String(now));
  const manga = followedManga().map((i) => ({ ...i, readUpTo: Math.max(0, ...[...getMarks('manga', i.malId)].map(Number)) }));
  if (!manga.length) return;
  const found = newChapters(manga, await recentChapters(manga.map((i) => i.malId)));
  const pushed = found.length > 0 && await isInstantPushOn();
  found.forEach((r) => alertRelease('manga', r, pushed));
}
