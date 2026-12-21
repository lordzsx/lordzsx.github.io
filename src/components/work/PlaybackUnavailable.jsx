import { ExternalLink, ShieldCheck, X } from 'lucide-react';
import { useLang } from '@/lib/i18n';

const COPY = {
  ar: {
    title: 'غير متاح داخل التطبيق',
    anime: 'لا يوجد مصدر مرخّص يسمح بتشغيل هذه الحلقة داخل My Zord.',
    manga: 'لا يوجد مصدر مرخّص يسمح بقراءة هذا الفصل داخل My Zord.',
    hint: 'افتح إحدى المنصات الرسمية أدناه. لا نستخدم مواقع غير مرخّصة ولا نعرض مشغّلًا مكسورًا.',
    official: 'المنصات الرسمية',
    close: 'رجوع',
  },
  en: {
    title: 'Not available in-app',
    anime: 'No licensed source allows this episode to play inside My Zord.',
    manga: 'No licensed source allows this chapter to be read inside My Zord.',
    hint: 'Open one of the official platforms below. We do not use unlicensed sites or show a broken player.',
    official: 'Official platforms',
    close: 'Back',
  },
};

/**
 * Honest end state when no authorized source can serve the requested unit.
 * Never a blank iframe, never a broken reader, never an unlicensed mirror.
 */
export default function PlaybackUnavailable({ kind = 'anime', title = '', target = null, onClose }) {
  const { lang, dir } = useLang();
  const c = COPY[lang === 'en' ? 'en' : 'ar'];
  const q = encodeURIComponent(String(title || '').trim());
  const links = kind === 'manga'
    ? [
        q && { label: 'VIZ Media', url: `https://www.viz.com/search?q=${q}` },
        q && { label: 'BOOK☆WALKER', url: `https://global.bookwalker.jp/search/?word=${q}` },
      ].filter(Boolean)
    : [
        q && { label: 'Crunchyroll', url: `https://www.crunchyroll.com/search?q=${q}` },
        q && { label: 'YouTube (official)', url: `https://www.youtube.com/results?search_query=${encodeURIComponent(`${title} episode ${target || ''} official`)}` },
      ].filter(Boolean);

  return (
    <div className="fixed inset-0 z-[170] flex items-end sm:items-center justify-center bg-black/70 p-3" dir={dir} onClick={onClose}>
      <div className="w-full sm:max-w-md rounded-3xl border border-white/10 bg-[#111] p-5 text-center" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15">
          <ShieldCheck size={22} className="text-emerald-400" />
        </div>
        <p className="text-base font-black text-white">{c.title}</p>
        <p className="mt-1 text-xs font-bold text-white/75">{kind === 'manga' ? c.manga : c.anime}</p>
        <p className="mt-2 text-[11px] leading-relaxed text-white/45">{c.hint}</p>
        {links.length > 0 && (
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {links.map((l) => (
              <a key={l.label} href={l.url} target="_blank" rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-3 text-[11px] font-bold text-white">
                <ExternalLink size={12} /> {l.label}
              </a>
            ))}
          </div>
        )}
        <button onClick={onClose} className="mt-4 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-2xl bg-white/10 text-xs font-black text-white">
          <X size={14} /> {c.close}
        </button>
      </div>
    </div>
  );
}
