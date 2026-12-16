/**
 * fcmNotifications.js
 * Logic for deciding which FCM notifications to show based on user library.
 * Three types:
 *   1. new_episode  — حلقة جديدة للأنمي
 *   2. new_chapter  — فصل جديد (مانجا / Manhwa / Manhua)
 *   3. new_anime    — أنمي جديد لم يُبث بعد
 *
 * Rules:
 *  - Only for titles in the user's library
 *  - Status "مكتمل" → no notifications
 *  - Type 3 (new_anime) → anime only
 */

import { getSection } from './storage';
import { isAiringNow } from './workState';
import { showNotificationSW } from './notificationService';
import { NOTIF_ICON, NOTIF_BADGE } from './notifIcons';

const COMPLETED_STATUSES = ['مكتمل', 'أكملت', 'اكتمل'];
const MANGA_TYPES = ['manga', 'manhwa', 'manhua'];

// ─── Check if a title is in the library and not completed ─────────────────────
export function isInActiveLibrary(malId, section) {
  const items = getSection(section);
  const found = items.find(i => String(i.malId) === String(malId));
  if (!found) return false;
  if (COMPLETED_STATUSES.includes(found.status)) return false;
  return true;
}

// ─── Notification payloads ────────────────────────────────────────────────────
export function buildNotificationPayload(type, { malId, title, mediaType }) {
  const deepLinkPath = `/discover/${mediaType}/${malId}`;

  if (type === 'new_episode') {
    return {
      title,
      body: 'أنمي • حلقة جديدة متاحة الآن',
      tag: `anime_ep_${malId}`,
      data: { path: deepLinkPath, type: 'new_episode', malId, mediaType },
    };
  }

  if (type === 'new_chapter') {
    const mangaLabel = MANGA_TYPES.includes(mediaType?.toLowerCase())
      ? { manhwa: 'مانهوا', manhua: 'مانها', manga: 'مانجا' }[mediaType?.toLowerCase()] ?? 'مانجا'
      : 'مانجا';
    return {
      title,
      body: `${mangaLabel} • فصل جديد متاح الآن`,
      tag: `manga_ch_${malId}`,
      data: { path: deepLinkPath, type: 'new_chapter', malId, mediaType },
    };
  }

  if (type === 'new_anime') {
    return {
      title,
      body: 'أنمي جديد • أُعلن عنه ولم يُعرض بعد',
      tag: `anime_new_${malId}`,
      data: { path: deepLinkPath, type: 'new_anime', malId, mediaType },
    };
  }

  return null;
}

// ─── Show local notification (web fallback via ServiceWorker) ────────────────
export async function showLocalNotification({ title, body, tag, data, image }) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  await showNotificationSW(title, {
    body,
    tag,
    icon: NOTIF_ICON,
    badge: NOTIF_BADGE,
    workImage: image || data?.image || undefined,
    data,
  });
}

// ─── Main: check and dispatch notification for a title ────────────────────────
export async function maybeNotify(notifType, { malId, title, mediaType }) {
  const section = MANGA_TYPES.includes(mediaType?.toLowerCase()) ? 'manga' : 'anime';

  // Rule: only library titles
  if (!isInActiveLibrary(malId, section)) return;

  // Episode/chapter alerts only while the work is actually releasing.
  if (notifType !== 'new_anime') {
    const item = getSection(section).find(i => String(i.malId) === String(malId));
    if (!item || !isAiringNow(item)) return;
  }

  // Rule: new_anime → anime only
  if (notifType === 'new_anime' && section !== 'anime') return;

  const payload = buildNotificationPayload(notifType, { malId, title, mediaType });
  if (!payload) return;

  // Dedup: avoid duplicate notifications
  const dedupKey = `zord_fcm_sent_${payload.tag}`;
  if (localStorage.getItem(dedupKey)) return;
  localStorage.setItem(dedupKey, '1');

  await showLocalNotification(payload);
}

// ─── Handle incoming FCM message (foreground) ────────────────────────────────
export function handleIncomingFCMMessage(payload) {
  const { notification, data } = payload;
  if (!notification) return;

  const malId = data?.malId;
  const mediaType = data?.mediaType || 'anime';
  const notifType = data?.type || 'new_episode';

  if (malId) {
    maybeNotify(notifType, {
      malId,
      title: notification.title || '',
      mediaType,
    });
  } else {
    // Show directly if no library check needed
    showLocalNotification({
      title: notification.title || '',
      body: notification.body || '',
      image: notification.image || data?.image,
      tag: `fcm_${Date.now()}`,
      data: data || {},
    });
  }
}