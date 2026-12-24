import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Bell, Database, Info, Keyboard, Languages, LayoutGrid, Palette, Search, Shield, Trash2, User, Video, X } from 'lucide-react';
import AppearanceSettings from '@/components/settings/AppearanceSettings';
import { BrowsingSettings, LanguageSettings, PlayerSettings, ShortcutSettings } from '@/components/settings/PreferenceSettings';
import DataSettings, { storageUsedKB } from '@/components/settings/DataSettings';
import SecuritySettings from '@/components/settings/SecuritySettings';
import { AccountSettings, DangerSettings } from '@/components/settings/AccountSettings';
import AboutSettings from '@/components/settings/AboutSettings';
import { Group, LinkRow } from '@/components/settings/ui';
import { isPinEnabled } from '@/components/PinLock';
import { useAuth } from '@/lib/AuthContext';
import { useAppearance } from '@/lib/appearance';
import { useAdminAccess } from '@/hooks/useAdminAccess';
import { LANGS, useLang } from '@/lib/i18n';
import { APP_VERSION } from '@/lib/releaseNotes';
import { searchSettings } from '@/lib/settingsIndex';

const SECTIONS = {
  appearance: { icon: Palette, title: 'settings.section.appearance', Panel: AppearanceSettings },
  content: { icon: LayoutGrid, title: 'settings.section.content', Panel: BrowsingSettings },
  language: { icon: Languages, title: 'settings.section.language', Panel: LanguageSettings },
  player: { icon: Video, title: 'settings.section.player', Panel: PlayerSettings },
  shortcuts: { icon: Keyboard, title: 'settings.section.shortcuts', Panel: ShortcutSettings },
  security: { icon: Shield, title: 'settings.section.security', Panel: SecuritySettings },
  data: { icon: Database, title: 'settings.section.data', Panel: DataSettings },
  account: { icon: User, title: 'settings.section.account', Panel: AccountSettings },
  about: { icon: Info, title: 'settings.section.about', Panel: AboutSettings },
  danger: { icon: Trash2, title: 'settings.danger.title', Panel: DangerSettings, tone: 'text-red-400' },
};
const GROUPS = [
  ['settings.group.look', ['appearance', 'content', 'language']],
  ['settings.group.watch', ['player', 'shortcuts', 'notifications']],
  ['settings.group.device', ['security', 'data']],
  ['settings.group.more', ['account', 'about', 'danger']],
];

/**
 * Phones: a list of sections, each opening as its own screen (?s=…, so the
 * back gesture works). Tablets and desktops: the list stays beside the section.
 */
export default function Settings() {
  const { lang, dir, t } = useLang();
  const { user } = useAuth();
  const ap = useAppearance();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const [query, setQuery] = useState('');
  const isAdmin = useAdminAccess().sections.length > 0;

  const chosen = Object.hasOwn(SECTIONS, params.get('s') || '') ? params.get('s') : null;
  const current = chosen || 'appearance';
  const { title, Panel } = SECTIONS[current];
  const results = useMemo(() => searchSettings(query, t), [query, t]);

  const open = (id, focus) => {
    if (id === 'notifications') { navigate('/notifications'); return; }
    if (id === chosen && !focus) return;
    // One step back always returns to the list, however many sections were seen.
    navigate(`/settings?s=${id}`, { replace: !!chosen, state: { fromList: !chosen || !!location.state?.fromList, focus } });
  };
  const backToList = () => (location.state?.fromList ? navigate(-1) : navigate('/settings', { replace: true }));

  // Start each section at its top, or at the setting picked in the search.
  const focus = location.state?.focus;
  useEffect(() => {
    if (!chosen) return undefined;
    const row = focus && document.getElementById(`setting-${focus}`);
    if (!row) { window.scrollTo({ top: 0, behavior: 'auto' }); return undefined; }
    row.scrollIntoView({ block: 'center', behavior: 'auto' });
    row.classList.add('setting-found');
    const timer = setTimeout(() => row.classList.remove('setting-found'), 1700);
    return () => clearTimeout(timer);
  }, [chosen, focus, location.key]);

  const email = user?.email || '';
  const name = user?.full_name || email;
  const onOff = (v) => t(v ? 'settings.on' : 'settings.off');
  const values = {
    appearance: <span className="h-5 w-5 rounded-full bg-primary" />,
    language: LANGS.find((l) => l.id === lang)?.nativeLabel,
    security: onOff(isPinEnabled()),
    data: <bdi>{storageUsedKB()} KB</bdi>,
    about: <bdi>{APP_VERSION}</bdi>,
  };

  return (
    <div dir={dir} className="mx-auto max-w-6xl px-4 pb-28 pt-4 md:grid md:grid-cols-[280px_minmax(0,1fr)] md:gap-8 md:px-6 md:pt-6 lg:grid-cols-[320px_minmax(0,1fr)] lg:pb-12">
      <aside aria-label={t('settings.title')}
        className={`${chosen ? 'hidden md:block' : ''} no-scrollbar md:sticky md:top-[calc(var(--header-offset)+1.5rem)] md:max-h-[calc(100dvh-var(--header-offset)-var(--bottomnav-offset)-3rem)] lg:max-h-[calc(100dvh-var(--header-offset)-3rem)] md:self-start md:overflow-y-auto`}>
        <h1 className="mb-4 px-1 text-2xl font-black text-foreground">{t('settings.title')}</h1>

        <div className="relative mb-5">
          <Search size={17} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} type="text" inputMode="search" enterKeyHint="search"
            placeholder={t('settings.searchPlaceholder')} aria-label={t('settings.searchPlaceholder')}
            className="h-12 w-full rounded-2xl border border-border bg-card pe-11 ps-11 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-primary/60" />
          {query && (
            <button type="button" onClick={() => setQuery('')} aria-label={t('settings.cancel')} className="absolute end-1.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full text-muted-foreground"><X size={16} /></button>
          )}
        </div>

        {query.trim() ? (
          results.length ? (
            <Group title={t('settings.results')}>
              {results.map(({ section, key }) => (
                <LinkRow key={key} icon={SECTIONS[section].icon} label={t(key)} sub={key === SECTIONS[section].title ? null : t(SECTIONS[section].title)}
                  onClick={() => { setQuery(''); open(section, key); }} />
              ))}
            </Group>
          ) : <p className="px-1 py-8 text-center text-sm text-muted-foreground">{t('settings.searchEmpty')}</p>
        ) : (
          <>
            {name && (
              <button type="button" data-route="/profile" onClick={() => navigate('/profile')}
                className="mb-5 flex w-full items-center gap-3.5 rounded-2xl border border-border/70 bg-card p-4 text-start transition-colors hover:border-primary/40">
                <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full bg-primary text-lg font-black text-primary-foreground">
                  {user?.profile_image ? <img src={user.profile_image} alt="" className="h-full w-full object-cover" /> : name.trim().charAt(0).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-bold text-foreground"><bdi>{name}</bdi></span>
                  <span className="mt-0.5 block truncate text-xs text-muted-foreground">{t('settings.account.profileSub')}</span>
                </span>
              </button>
            )}
            {GROUPS.map(([groupKey, ids]) => (
              <Group key={groupKey} title={t(groupKey)}>
                {ids.map((id) => {
                  if (id === 'notifications') {
                    return <LinkRow key={id} icon={Bell} label={t('settings.content.notifications')} sub={t('settings.content.notificationsSub')} data-route="/notifications" onClick={() => open(id)} />;
                  }
                  const s = SECTIONS[id];
                  return (
                    <LinkRow key={id} icon={s.icon} tone={s.tone} label={t(s.title)} sub={t(`settings.sub.${id}`)} value={values[id]}
                      active={chosen === id} className={!chosen && id === current ? 'md:bg-primary/10' : ''} data-section={id} onClick={() => open(id)} />
                  );
                })}
              </Group>
            ))}
          </>
        )}
      </aside>

      <section key={current} aria-labelledby="settings-section-title" className={`min-w-0 ${chosen ? '' : 'hidden md:block'}`}>
        <div className="mb-4 flex min-h-11 items-center gap-2">
          <button type="button" onClick={backToList} aria-label={t('settings.back')} className="-ms-2 grid h-11 w-11 place-items-center rounded-full text-foreground active:bg-white/10 md:hidden">
            <ArrowRight size={21} className="[[dir=ltr]_&]:rotate-180" />
          </button>
          <h2 id="settings-section-title" className="text-xl font-black text-foreground md:px-1">{t(title)}</h2>
        </div>
        <Panel isAdmin={isAdmin} />
      </section>
    </div>
  );
}
