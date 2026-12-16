import { useNavigate } from 'react-router-dom';
import { Play, BookOpen, Heart, History, Library, Settings, ChevronLeft, Compass } from 'lucide-react';
import { getFavorites } from '@/lib/storage';
import { isBlockedStorageItem } from '@/lib/contentFilter';

function readActivity() {
  try {
    return JSON.parse(localStorage.getItem('zord_activity_log') || '[]')
      .filter(item => !isBlockedStorageItem(item));
  } catch { return []; }
}

function timeAgo(ts) {
  if (!ts) return '';
  const m = Math.floor((Date.now() - ts) / 60000);
  if (m < 1) return 'الآن';
  if (m < 60) return `منذ ${m} د`;
  const h = Math.floor(m / 60);
  if (h < 24) return `منذ ${h} س`;
  const d = Math.floor(h / 24);
  return d < 30 ? `منذ ${d} يوم` : `منذ ${Math.floor(d / 30)} شهر`;
}

const workPath = (section, malId) => `/discover/${section === 'manga' ? 'manga' : 'anime'}/${String(malId).replace(/^mal_/, '')}`;

function Shelf({ title, icon: Icon, action, onAction, children, empty }) {
  return (
    <section className="rounded-2xl border border-border/40 bg-card/60 p-3.5">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-black text-foreground flex items-center gap-2">
          <Icon size={15} className="text-neon" /> {title}
        </h3>
        {action && (
          <button onClick={onAction} className="text-[11px] font-bold text-muted-foreground hover:text-foreground flex items-center gap-0.5">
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
    <button onClick={onClick} className="w-[92px] flex-shrink-0 text-right">
      <div className="aspect-[2/3] rounded-xl overflow-hidden bg-muted/30 border border-border/30">
        {item.imageUrl
          ? <img decoding="async" src={item.imageUrl} alt="" className="w-full h-full object-cover" loading="lazy" />
          : <div className="w-full h-full flex items-center justify-center text-muted-foreground/30 font-black">{(item.title || 'Z')[0]}</div>}
      </div>
      <p className="text-[11px] font-bold text-foreground line-clamp-2 leading-snug mt-1.5" dir="auto">{item.title}</p>
      {sub && <p className="text-[10px] text-muted-foreground mt-0.5 truncate">{sub}</p>}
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

  const watching = [
    ...anime.filter(a => a.status === 'يشاهد حالياً').map(a => ({ ...a, section: 'anime' })),
    ...manga.filter(m => m.status === 'يقرأ حالياً').map(m => ({ ...m, section: 'manga' })),
  ].sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''))).slice(0, 15);

  const favorites = getFavorites().slice().reverse().slice(0, 15);
  const activity = readActivity().slice(0, 5);

  const progressLabel = (w) => {
    if (w.section === 'anime') {
      const ep = w.currentEpisode || w.progress || w.watchedEpisodes;
      return ep ? `الحلقة ${ep}${w.episodes ? ` من ${w.episodes}` : ''}` : (w.episodes ? `${w.episodes} حلقة` : 'أنمي');
    }
    const ch = w.currentChapter || w.progress;
    return ch ? `الفصل ${ch}` : 'مانجا';
  };

  const emptyBox = (text, cta) => (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-border/50 px-3 py-3">
      <p className="text-xs text-muted-foreground">{text}</p>
      {cta && (
        <button onClick={() => navigate('/discover')} className="flex-shrink-0 flex items-center gap-1 text-[11px] font-black text-neon">
          <Compass size={13} /> استكشف
        </button>
      )}
    </div>
  );

  const links = [
    { icon: Library, label: 'المكتبة', path: '/library' },
    { icon: Heart, label: 'المفضلة', path: '/favorites' },
    { icon: History, label: 'سجل النشاط', path: '/activity' },
    { icon: Settings, label: 'الإعدادات', path: '/settings' },
  ];

  return (
    <div className="space-y-2.5">
      {/* Shortcuts */}
      <div className="grid grid-cols-4 gap-2">
        {links.map(({ icon: Icon, label, path }) => (
          <button key={path} onClick={() => navigate(path)}
            className="flex flex-col items-center gap-1.5 rounded-2xl border border-border/40 bg-card/60 py-3 active:scale-95 transition-transform">
            <span className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: 'rgb(var(--neon-rgb) / 0.12)' }}>
              <Icon size={17} className="text-neon" />
            </span>
            <span className="text-[10.5px] font-bold text-foreground/90">{label}</span>
          </button>
        ))}
      </div>

      <Shelf title="أتابع الآن" icon={Play} action={watching.length ? 'المكتبة' : null} onAction={() => navigate('/library')}
        empty={!watching.length && emptyBox('لم تبدأ مشاهدة أو قراءة أي عمل بعد', true)}>
        <div className="flex gap-2.5 overflow-x-auto no-scrollbar -mx-1 px-1">
          {watching.map(w => (
            <Cover key={`${w.section}-${w.id}`} item={w} sub={progressLabel(w)} onClick={() => w.malId && navigate(workPath(w.section, w.malId))} />
          ))}
        </div>
      </Shelf>

      <Shelf title="المفضلة" icon={Heart} action={favorites.length ? 'عرض الكل' : null} onAction={() => navigate('/favorites')}
        empty={!favorites.length && emptyBox('اضغط على القلب في صفحة أي عمل لإضافته هنا')}>
        <div className="flex gap-2.5 overflow-x-auto no-scrollbar -mx-1 px-1">
          {favorites.map(f => (
            <Cover key={`${f.type}-${f.originalId}`} item={f} sub={f.type === 'manga' ? 'مانجا' : 'أنمي'}
              onClick={() => navigate(workPath(f.type, f.originalId))} />
          ))}
        </div>
      </Shelf>

      <Shelf title="آخر النشاط" icon={History} action={activity.length ? 'السجل' : null} onAction={() => navigate('/activity')}
        empty={!activity.length && emptyBox('الأعمال التي تفتحها ستظهر هنا')}>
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
                  {a.section === 'manga' ? 'مانجا' : 'أنمي'} • {timeAgo(a.openedAt)}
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
