import { useEffect, useState } from 'react';
import { useLang } from '../../lib/i18n';

const URL = import.meta.env.VITE_SUPABASE_URL;
const ANON = import.meta.env.VITE_SUPABASE_ANON_KEY;

const ICONS = {
  telegram: <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor"><path d="M9.8 15.3 9.6 19c.4 0 .6-.2.8-.4l1.9-1.8 3.9 2.9c.7.4 1.2.2 1.4-.7l2.6-12.1c.3-1.1-.4-1.5-1.1-1.3L3.7 10.3c-1 .4-1 1-.2 1.3l3.9 1.2 9-5.7c.4-.3.8-.1.5.2"/></svg>,
  discord: <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor"><path d="M19.3 5.3A17 17 0 0 0 15 4l-.2.4a15 15 0 0 1 3.7 1.7 13 13 0 0 0-11 0A15 15 0 0 1 11.2 4.4L11 4a17 17 0 0 0-4.3 1.3C4 9.3 3.3 13.2 3.6 17a17 17 0 0 0 5.2 2.6l1.1-1.8a11 11 0 0 1-1.7-.8l.4-.3a12 12 0 0 0 10.8 0l.4.3-1.7.8 1.1 1.8a17 17 0 0 0 5.2-2.6c.4-4.4-.7-8.3-3.1-11.7ZM9.5 14.7c-1 0-1.9-1-1.9-2.1s.8-2.1 1.9-2.1 1.9 1 1.9 2.1-.8 2.1-1.9 2.1Zm5 0c-1 0-1.9-1-1.9-2.1s.8-2.1 1.9-2.1 1.9 1 1.9 2.1-.8 2.1-1.9 2.1Z"/></svg>,
  whatsapp: <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.8 14.2c-.2.7-1.4 1.3-2 1.4-.5 0-1.1.2-3.6-.8-3-1.2-4.9-4.2-5-4.4-.2-.2-1.2-1.6-1.2-3s.8-2.2 1-2.5c.3-.3.6-.4.8-.4h.6c.2 0 .4 0 .7.5l.9 2.2c.1.2.1.4 0 .6l-.4.6-.4.5c-.1.1-.3.3-.1.6.2.3.8 1.4 1.8 2.2 1.2 1.1 2.2 1.4 2.5 1.6.3.1.5.1.7-.1l.9-1.1c.2-.3.4-.2.7-.1l2.1 1c.3.2.5.2.6.4 0 .1 0 .6-.2 1.3Z"/></svg>,
};
const COLORS = { telegram: '#229ED9', discord: '#5865F2', whatsapp: '#25D366' };
const ORDER = ['telegram', 'discord', 'whatsapp'];

let cache = null;
async function loadLinks() {
  if (cache) return cache;
  try {
    const r = await fetch(`${URL}/rest/v1/app_links?select=key,url`, { headers: { apikey: ANON, Authorization: `Bearer ${ANON}` } });
    const rows = r.ok ? await r.json() : [];
    cache = Object.fromEntries(rows.filter(x => /^https:\/\//.test(x.url)).map(x => [x.key, x.url]));
  } catch { cache = {}; }
  return cache;
}

/** Official My Zord channels. Renders nothing until at least one link exists. */
export default function CommunityLinks({ compact = false }) {
  const { t } = useLang();
  const META = {
    telegram: { name: t('communityLinks.telegram'), sub: t('communityLinks.telegramSub'), color: COLORS.telegram, icon: ICONS.telegram },
    discord: { name: t('communityLinks.discord'), sub: t('communityLinks.discordSub'), color: COLORS.discord, icon: ICONS.discord },
    whatsapp: { name: t('communityLinks.whatsapp'), sub: t('communityLinks.whatsappSub'), color: COLORS.whatsapp, icon: ICONS.whatsapp },
  };
  const [links, setLinks] = useState(cache || {});
  useEffect(() => { let on = true; loadLinks().then(l => on && setLinks(l)); return () => { on = false; }; }, []);
  const keys = ORDER.filter(k => links[k]);
  if (!keys.length) return null;
  return (
    <div className={compact ? 'flex gap-2' : 'space-y-2'}>
      {keys.map(k => (
        <a key={k} href={links[k]} target="_blank" rel="noopener noreferrer"
          className={compact
            ? 'flex-1 flex items-center justify-center gap-1.5 h-10 rounded-xl text-white text-xs font-bold'
            : 'flex items-center gap-3 rounded-2xl p-3 text-white'}
          style={{ background: META[k].color }}>
          {META[k].icon}
          {compact ? <span>{META[k].name}</span> : (
            <span className="flex-1 min-w-0 text-right">
              <span className="block text-sm font-black">{META[k].name}</span>
              <span className="block text-[10.5px] opacity-85 truncate">{META[k].sub}</span>
            </span>
          )}
        </a>
      ))}
    </div>
  );
}
