import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, ChevronDown, Info, Loader2, Mail, Shield } from 'lucide-react';
import CommunityLinks from '@/components/community/CommunityLinks';
import { isWhitelisted } from '@/lib/contentFilter';
import { useLang } from '@/lib/i18n';
import { APP_RELEASE_DATE, APP_VERSION } from '@/lib/releaseNotes';
import { Group, LinkRow } from './ui';

/* global __APP_BUILD__ */
const BUILD_ID = typeof __APP_BUILD__ !== 'undefined' ? __APP_BUILD__ : 'dev';

/** The changelog is large, so it downloads only when this is opened. */
function WhatsNew() {
  const { lang, t } = useLang();
  const [open, setOpen] = useState(false);
  const [history, setHistory] = useState(null);
  const toggle = () => {
    setOpen((o) => !o);
    if (!history) import('@/lib/releaseHistory').then(setHistory).catch(() => setOpen(false));
  };
  const entry = history?.localizeEntry(history.RELEASE_HISTORY[0], lang);
  return (
    <div>
      <button type="button" onClick={toggle} aria-expanded={open} className="flex min-h-[60px] w-full items-center justify-between gap-3 px-4 text-start text-sm font-bold text-foreground">
        {t('settings.about.whatsNew', { version: APP_VERSION })}
        <ChevronDown size={17} className={`text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && !entry && <Loader2 size={18} className="mx-auto mb-4 animate-spin text-muted-foreground" />}
      {open && entry && (
        <div className="px-4 pb-4 text-[13px] leading-relaxed">
          {entry.summary && <p className="text-foreground">{entry.summary}</p>}
          <ul className="mt-3 list-disc space-y-1.5 ps-5 text-muted-foreground">
            {[...(entry.features || []), ...(entry.improvements || []), ...(entry.fixes || [])].slice(0, 12).map((line) => <li key={line}>{line}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function AboutSettings() {
  const { t } = useLang();
  const navigate = useNavigate();
  const facts = [
    ['settings.about.version', APP_VERSION],
    ['settings.about.releaseDate', APP_RELEASE_DATE],
    ['settings.about.buildNumber', String(BUILD_ID).slice(-6)],
    ['settings.about.dataSources', 'Jikan, AniList, Kitsu'],
  ];
  const links = [
    ['/about', Info, 'settings.about.aboutLink'], ['/contact', Mail, 'settings.about.contactLink'],
    ['/about#help', BookOpen, 'settings.about.helpLink'], ['/about#privacy', Shield, 'settings.about.privacyLink'],
  ];
  return (
    <>
      <div className="mb-5 flex items-center gap-4 px-1">
        <img decoding="async" src="/my-zord-logo-160.jpg" alt="" className="zord-logo-img h-16 w-16 rounded-2xl" />
        <div>
          <p dir="ltr" className="text-lg font-black text-foreground rtl:text-right">My <span className="text-primary">Zord</span></p>
          <p className="text-[13px] text-muted-foreground">{t('settings.about.tagline')}</p>
        </div>
      </div>
      <Group>
        {facts.map(([key, value]) => (
          <div key={key} className="flex min-h-12 items-center justify-between gap-4 px-4 text-sm">
            <span className="text-muted-foreground">{t(key)}</span>
            <bdi className="truncate font-bold text-foreground">{value}</bdi>
          </div>
        ))}
        <WhatsNew />
      </Group>
      {isWhitelisted() && (
        <p className="mb-5 rounded-2xl border border-amber-500/25 bg-amber-500/5 p-4 text-[13px] leading-relaxed text-amber-200/90">{t('settings.about.whitelistNote')}</p>
      )}
      <Group>
        {links.map(([path, icon, key]) => <LinkRow key={path} icon={icon} label={t(key)} data-route={path} onClick={() => navigate(path)} />)}
      </Group>
      <CommunityLinks />
    </>
  );
}
