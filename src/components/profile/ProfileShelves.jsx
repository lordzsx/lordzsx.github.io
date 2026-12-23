import { useNavigate } from 'react-router-dom';
import { Play, BookOpen, Heart, History, Library, Settings, ChevronLeft, Compass } from 'lucide-react';
import { getFavorites } from '@/lib/storage';
import { isBlockedStorageItem } from '@/lib/contentFilter';
import { useLang } from '@/lib/i18n';
import { detailPathFor } from '@/lib/workId';
import { scopedMigrate } from '@/lib/accountScope';

function readActivity() {
  try {
    return JSON.parse(localStorage.getItem(scopedMigrate('zord_activity_log')) || '[]')
      .filter(item => !isBlockedStorageItem(item));
  } catch { return []; }
}

function timeAgo(ts, t) {
  if (!ts) return '';
  const m = Math.floor((Date.now() - ts) / 60000);
  if (m < 1) return t('profile.timeAgo.now');
  if (m < 60) return t('profile.timeAgo.minutes', { n: m });
  const h = Math.floor(m / 60);
  if (h < 24) return t('profile.timeAgo.hours', { n: h });
  const d = Math.floor(h / 24);
  return d < 30 ? t('profile.timeAgo.days', { n: d }) : t('profile.timeAgo.months', { n: Math.floor(d / 30) });
}

const workPath = (section, malId) => detailPathFor(section === 'manga' ? 'manga' : 'anime', String(malId).replace(/^mal_/, ''));

function Shelf({ title, icon: Icon, action, onAction, children, empty, count = 0 }) {
  return (
    <section className="relative overflow-hidden rounded-3xl border border-border/40 bg-card/70 p-3.5">
      <span className="pointer-events-none absolute inset-x-5 top-0 h-px bg-gradient-to-r from-transparent via-neon/50 to-transparent" />
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-black text-foreground">
          <Icon size={15} className="text-neon" /> {title}
          {count > 0 && (
            <span className="rounded-full border border-neon/20 bg-neon/10 px-1.5 py-0.5 text-[9px] font-black text-neon tabular-nums">{count}</span>
          )}
        </h3>
        {action && (
          <button onClick={onAction} className="flex items-center gap-0.5 text-[11px] font-bold text-muted-foreground hover:text-foreground">
            {action} <ChevronLeft size={13} />
          </button>
        )}
      </div>
      {empty || children}
    </section>
  );
}

function Cover({ item, sub, onClick }) {
  return (
    <button onClick={onClick} className="group w-[96px] flex-shrink-0 text-right">
      <div className="relative aspect-[2/3] overflow-hidden rounded-2xl border border-border/30 bg-muted/30 transition-transform duration-200 group-active:scale-[0.97]">
        {item.imageUrl
          ? <img decoding="async" src={item.imageUrl} alt="" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]" loading="lazy" />
          : <div className="flex h-full w-full items-center justify-center text-muted-foreground/30 font-black">{(item.title || 'Z')[0]}</div>}
        <span className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/70 to-transparent" />
      </div>
      <p className="mt-1.5 line-clamp-2 text-[11px] font-bold leading-snug text-foreground" dir="auto">{item.title}</p>
      {sub && <p className="mt-0.5 truncate text-[10px] text-muted-foreground">{sub}</p>}
    </button>
  );
}

/**
 * Profile shelves: what the user follows now, favourites, recent activity and
 * shortcuts. Everything comes from the user's own library on this device
 * (synced from their account), so it is always up to date.
 */
export default function ProfileShelves({ anime, manga }) {
  const navigate = useNavigate();
  const { t } = useLang();

  const watching = [
    ...anime.filter(a => a.status === 'يشاهد حالياً').map(a => ({ ...a, section: 'anime' })),
    ...manga.filter(m => m.status === 'يقرأ حالياً').map(m => ({ ...m, section: 'manga' })),
  ].sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''))).slice(0, 15);

  const favorites = getFavorites().slice().reverse().slice(0, 15);
  const activity = readActivity().slice(0, 5);

  const progressLabel = (w) => {
    if (w.section === 'anime') {
      const ep = w.currentEpisode || w.progress || w.watchedEpisodes;
      return ep ? (w.episodes ? t('profile.episodeOf', { n: ep, total: w.episodes }) : t('profile.episode', { n: ep })) : (w.episodes ? t('profile.episodesCount', { n: w.episodes }) : t('profile.anime'));
    }
    const ch = w.currentChapter || w.progress;
    return ch ? t('profile.chapter', { n: ch }) : t('profile.manga');
  };

  const emptyBox = (text, cta) => (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-dashed border-border/50 bg-background/40 px-3 py-3">
      <p className="text-xs leading-snug text-muted-foreground">{text}</p>
      {cta && (
        <button onClick={() => navigate('/discover')} className="flex flex-shrink-0 items-center gap-1 rounded-full border border-neon/25 bg-neon/10 px-2.5 py-1 text-[10.5px] font-black text-neon active:scale-95">
          <Compass size={12} /> {t('profile.explore')}
        </button>
      )}
    </div>
  );

  const links = [
    { icon: Library, label: t('profile.link.library'), path: '/library' },
    { icon: Heart, label: t('profile.link.favorites'), path: '/favorites' },
    { icon: History, label: t('profile.link.activityLog'), path: '/activity' },
    { icon: Settings, label: t('profile.link.settings'), path: '/settings' },
  ];

  return (
    <div className="space-y-2.5">
      {/* Shortcuts */}
      <div className="px-1">
        <h3 className="text-[11px] font-black text-muted-foreground">{t('profile.quickLinks')}</h3>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {links.map(({ icon: Icon, label, path }) => (
          <button key={path} onClick={() => navigate(path)}
            className="flex flex-col items-center gap-1.5 rounded-2xl border border-border/40 bg-card/70 py-3 transition-all hover:border-neon/35 hover:bg-neon/[0.04] active:scale-95">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-neon/15" style={{ background: 'rgb(var(--neon-rgb) / 0.12)' }}>
              <Icon size={17} className="text-neon" />
            </span>
            <span className="text-[10.5px] font-bold text-foreground/90">{label}</span>
          </button>
        ))}
      </div>

      <Shelf title={t('profile.watching')} icon={Play} count={watching.length} action={watching.length ? t('profile.library') : null} onAction={() => navigate('/library')}
        empty={!watching.length && emptyBox(t('profile.watchingEmpty'), true)}>
        <div className="flex gap-2.5 overflow-x-auto no-scrollbar -mx-1 px-1">
          {watching.map(w => (
            <Cover key={`${w.section}-${w.id}`} item={w} sub={progressLabel(w)} onClick={() => w.malId && navigate(workPath(w.section, w.malId))} />
          ))}
        </div>
      </Shelf>

      <Shelf title={t('profile.favorites')} icon={Heart} count={favorites.length} action={favorites.length ? t('profile.viewAll') : null} onAction={() => navigate('/favorites')}
        empty={!favorites.length && emptyBox(t('profile.favoritesEmpty'))}>
        <div className="flex gap-2.5 overflow-x-auto no-scrollbar -mx-1 px-1">
          {favorites.map(f => (
            <Cover key={`${f.type}-${f.originalId}`} item={f} sub={f.type === 'manga' ? t('profile.manga') : t('profile.anime')}
              onClick={() => navigate(workPath(f.type, f.originalId))} />
          ))}
        </div>
      </Shelf>

      <Shelf title={t('profile.recentActivity')} icon={History} count={activity.length} action={activity.length ? t('profile.activityLog') : null} onAction={() => navigate('/activity')}
        empty={!activity.length && emptyBox(t('profile.activityEmpty'))}>
        <div className="space-y-1">
          {activity.map(a => (
            <button key={a.id} onClick={() => a.malId && navigate(workPath(a.section, a.malId))}
              className="w-full flex items-center gap-3 rounded-xl px-1.5 py-1.5 hover:bg-white/[0.03] text-right">
              <div className="w-9 h-12 rounded-lg overflow-hidden bg-muted/30 flex-shrink-0">
                {a.imageUrl && <img decoding="async" src={a.imageUrl} alt="" className="w-full h-full object-cover" loading="lazy" />}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold text-foreground truncate" dir="auto">{a.title}</p>
                <p className="text-[10px] text-muted-foreground flex items-center gap-1">
                  {a.section === 'manga' ? <BookOpen size={10} /> : <Play size={10} />}
                  {a.section === 'manga' ? t('profile.manga') : t('profile.anime')} • {timeAgo(a.openedAt, t)}
                </p>
              </div>
              <ChevronLeft size={14} className="text-muted-foreground/40 flex-shrink-0" />
            </button>
          ))}
        </div>
      </Shelf>
    </div>
  );
}
