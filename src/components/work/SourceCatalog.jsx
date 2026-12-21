import { useMemo, useState } from 'react';
import { BookOpen, ExternalLink, Film, Search } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import AutoRetry from '@/components/AutoRetry';

const PAGE_SIZE = 36;

/**
 * The chapter/episode catalogue exactly as the public sources publish it.
 * Every row opens SmartSource for that source and number, so the list is not
 * just a count: it points at a real chapter/episode page on the source site.
 */
export default function SourceCatalog({ kind = 'manga', groups = [], loading = false, status = '', onOpen, onRetry }) {
  const { t } = useLang();
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState({});
  const unit = kind === 'anime' ? 'الحلقة' : 'الفصل';
  const plural = kind === 'anime' ? 'حلقات' : 'فصول';
  const Icon = kind === 'anime' ? Film : BookOpen;

  const prepared = useMemo(() => groups.map((group) => {
    const q = query.trim().toLowerCase();
    const chapters = [...(group.chapters || [])]
      .filter((c) => !q || String(c.number ?? '').startsWith(q) || String(c.label || '').toLowerCase().includes(q))
      .sort((a, b) => (a.number ?? 1e9) - (b.number ?? 1e9));
    return { ...group, chapters };
  }), [groups, query]);

  const total = groups.reduce((sum, group) => sum + (group.chapters?.length || 0), 0);

  return (
    <section dir="rtl" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[11px] font-bold text-white/70">
          <Icon size={12} /> {kind === 'anime' ? 'حلقات المصادر' : 'فصول المصادر'}
          {total > 0 && <span className="text-white/35 font-medium">({total})</span>}
        </p>
        {groups.length > 0 && (
          <label className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-[#161616] border border-white/10">
            <Search size={12} className="text-white/40" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} inputMode="search"
              placeholder={`ابحث في ${unit}`}
              className="w-24 bg-transparent outline-none text-[11px] text-white placeholder:text-white/35" />
          </label>
        )}
      </div>

      {loading && (
        <div className="flex items-center gap-2 rounded-xl bg-[#161616] border border-white/5 px-3 py-3">
          <span className="w-3.5 h-3.5 border-2 border-white/20 border-t-primary rounded-full animate-spin flex-shrink-0" />
          <p className="text-[11px] text-white/55">{status || `جاري جلب ${plural} من المصادر…`}</p>
        </div>
      )}

      {!loading && groups.length === 0 && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-[#161616] border border-white/5 px-3 py-3">
          <p className="text-[11px] text-white/45">لم تظهر قائمة {plural} من المصادر العامة.</p>
          {onRetry && (
            <AutoRetry
              compact
              id={`source-catalog:${kind}`}
              onRetry={onRetry}
              reason={t('autoRetry.reasonSource')}
              maxAttempts={3}
              className="flex-shrink-0"
            />
          )}
        </div>
      )}

      {prepared.map((group) => {
        const visibleCount = shown[group.source.key] || PAGE_SIZE;
        const visible = group.chapters.slice(0, visibleCount);
        return (
          <div key={group.source.key} className="rounded-2xl bg-[#161616] border border-white/5 overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-3 py-2.5 border-b border-white/5">
              <div className="min-w-0">
                <p className="text-[12px] font-black text-white truncate">{group.source.name}</p>
                <p className="text-[10px] text-white/40">
                  {group.source.lang === 'ar' ? 'عربي' : 'EN'} • {group.chapters.length} {unit}
                </p>
              </div>
              <a href={group.work?.url || group.source.url('')} target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-1 text-[10px] font-bold text-white/45 hover:text-primary flex-shrink-0">
                <ExternalLink size={11} /> المصدر
              </a>
            </div>

            {visible.length === 0 ? (
              <p className="px-3 py-3 text-[11px] text-white/40">لا يوجد {unit} بهذا البحث.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 p-2">
                {visible.map((chapter, i) => (
                  <button key={`${group.source.key}-${chapter.url || chapter.number || i}`}
                    onClick={() => onOpen?.(group, chapter)}
                    className="min-h-10 rounded-lg bg-white/[0.035] border border-white/5 px-2.5 py-2 text-right active:scale-[0.98] transition-transform">
                    <span className="block text-[11px] font-black text-white truncate">
                      {unit} {chapter.number ?? '—'}
                    </span>
                    {chapter.label && String(chapter.label).replace(new RegExp(`^${unit}\\s*\\d+\\s*[—–-]?\\s*`), '').trim() && (
                      <span className="block text-[9px] text-white/35 truncate mt-0.5" dir="auto">{chapter.label}</span>
                    )}
                  </button>
                ))}
              </div>
            )}

            {visible.length < group.chapters.length && (
              <button onClick={() => setShown((prev) => ({ ...prev, [group.source.key]: visibleCount + PAGE_SIZE * 2 }))}
                className="w-full py-2.5 text-[11px] font-bold text-primary border-t border-white/5">
                عرض المزيد ({group.chapters.length - visible.length} متبقي)
              </button>
            )}
          </div>
        );
      })}
    </section>
  );
}
