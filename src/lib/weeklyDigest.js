/**
 * The weekly digest: chapters, episodes and news the reader missed. The /week
 * page shows it any time; an alert announces it once a week, the first time the
 * app is open after Friday 18:00 (local time).
 */
import { supabase } from '@/api/base44Client';
import { getSection, addNotification } from './storage';
import { showNotificationSW } from './notificationService';
import { getNotifPrefs, isQuietNow } from './notifPrefs';
import { getMarks } from './readMarks';
import { readAllRows } from './pagedRows';
import { loadNews, readNewsKeys } from './newsFeed';
import { getLang } from './i18n';
import { WEEK_MS, digestWeekStart, missedNews, missedReleases, upcomingEpisodes, weekAlert } from './weekSummary';

const LAST_KEY = 'zord_digest_week';

async function weekReleases(now) {
  const since = new Date(now - WEEK_MS).toISOString();
  const rows = await readAllRows(async (from, to) => {
    const { data, error } = await supabase.from('release_events').select('release_identifier')
      .gt('detected_at', since).order('detected_at', { ascending: false }).order('release_identifier').range(from, to);
    if (error) throw error;
    return data;
  });
  return rows.map((row) => row.release_identifier);
}

/** Everything the /week page lists. Throws when neither half could be loaded. */
export async function loadWeek(now = Date.now()) {
  const anime = getSection('anime');
  const manga = getSection('manga');
  const [releases, news] = await Promise.allSettled([weekReleases(now), loadNews()]);
  if (releases.status === 'rejected' && news.status === 'rejected') throw releases.reason;
  const ids = releases.status === 'fulfilled' ? releases.value : [];
  const state = {
    works: [...anime.map((i) => `anime:${i.malId}`), ...manga.map((i) => `manga:${i.malId}`)],
    titles: [...anime, ...manga].map((i) => i.title).filter(Boolean),
  };
  return {
    partial: releases.status === 'rejected' || news.status === 'rejected',
    chapters: missedReleases('manga', manga, (id) => getMarks('manga', id), ids),
    episodes: missedReleases('anime', anime, (id) => getMarks('anime', id), ids),
    upcoming: upcomingEpisodes(anime, now),
    news: news.status === 'fulfilled' ? missedNews(news.value.articles, state, readNewsKeys(), now) : [],
  };
}

let running = false;

export async function maybeShowWeeklyDigest(now = new Date()) {
  if (running || !getNotifPrefs().weeklyDigest) return false;
  const week = digestWeekStart(now);
  if (parseInt(localStorage.getItem(LAST_KEY) || '0', 10) >= week) return false;
  // Don't spend this week's digest during quiet hours; try again on a later open.
  if (isQuietNow(now)) return false;
  running = true;
  try {
    const summary = await loadWeek(now.getTime());
    if (summary.partial) return false; // a poor connection: a later open has the whole week
    localStorage.setItem(LAST_KEY, String(week));
    const alert = weekAlert(summary, getLang());
    if (!alert) return false;
    addNotification({ type: 'digest', title: alert.title, message: alert.body.split('\n').join('، '), imageUrl: alert.image, path: alert.path });
    showNotificationSW(alert.title, { body: alert.body, workImage: alert.image || undefined, tag: 'zord_weekly_digest', data: { path: alert.path } }).catch(() => {});
    return true;
  } catch { return false; } finally { running = false; }
}
