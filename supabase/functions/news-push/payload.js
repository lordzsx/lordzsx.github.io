// What the server sends to one device: the same choice and the same words as
// the app itself (src/lib/newsAlerts.js), kept small enough for a push.
import { newsAlert, pickNews } from "../../../src/lib/newsAlerts.js";

const clip = (text, max) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

/** The alerts one device should get out of the articles nobody was told about yet. */
export function alertsFor(fresh, device, lang, now = Date.now()) {
  // seen: [] because the articles were already checked against news_pushed.
  const state = { mode: device.mode, works: device.works, titles: device.titles, lang, seen: [] };
  return pickNews(fresh, state, now).alerts.map((item) => ({ alert: newsAlert(item, state), article: item.article }));
}

/** A push may hold about 4 KB. */
export function newsPayload(alert, image) {
  return { title: clip(alert.title, 200), body: clip(alert.body, 500), image, tag: alert.tag, data: alert.data, actions: alert.actions };
}
