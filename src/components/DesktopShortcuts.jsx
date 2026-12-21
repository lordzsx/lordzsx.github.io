import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Keyboard, X } from 'lucide-react';
import { useLang } from '@/lib/i18n';

const SHORTCUTS = [
  ['/', 'البحث / Search'],
  ['Ctrl / ⌘ + K', 'البحث السريع / Quick search'],
  ['?', 'اختصارات / Shortcuts'],
  ['G ثم H', 'الرئيسية / Home'],
  ['G ثم D', 'استكشف / Discover'],
  ['G ثم L', 'المكتبة / Library'],
  ['G ثم F', 'المفضلة / Favorites'],
  ['G ثم N', 'الأخبار / News'],
  ['G ثم S', 'الجدول / Schedule'],
  ['G ثم T', 'الأحدث / Latest'],
  ['G ثم C', 'Chrono Drop'],
  ['Shift + عجلة', 'تمرير أفقي / Horizontal scroll'],
  ['زر أيمن', 'قائمة سريعة / Context menu'],
  ['Ctrl / ⌘ + نقر', 'فتح في تبويب / New tab'],
  ['نقر أوسط', 'فتح في تبويب / New tab'],
  ['Esc', 'إغلاق / Close'],
];

/**
 * Desktop/laptop affordances that mirror the touch UI: right-click is handled
 * by the cards themselves, and these keyboard shortcuts avoid hidden features.
 */
export default function DesktopShortcuts() {
  const navigate = useNavigate();
  const { lang, dir } = useLang();
  const [open, setOpen] = useState(false);
  const chord = useRef({ key: '', at: 0 });

  useEffect(() => {
    const onKey = (e) => {
      const el = e.target;
      if (el?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('zord-open-search'));
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Escape') { setOpen(false); return; }
      if (e.key === '?') { e.preventDefault(); setOpen((v) => !v); return; }
      if (e.key === '/') {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('zord-open-search'));
        return;
      }
      const key = e.key.toLowerCase();
      const now = Date.now();
      if (chord.current.key === 'g' && now - chord.current.at < 1200) {
        const map = { h: '/', d: '/discover', l: '/library', f: '/favorites', n: '/news', s: '/schedule', t: '/latest', c: '/chrono' };
        if (map[key]) { e.preventDefault(); navigate(map[key]); chord.current = { key: '', at: 0 }; return; }
      }
      chord.current = key === 'g' ? { key: 'g', at: now } : { key: '', at: 0 };
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[240] flex items-center justify-center bg-black/75 p-4" dir={dir} onClick={() => setOpen(false)}>
      <div className="max-h-[85dvh] w-full max-w-sm overflow-y-auto rounded-3xl border border-white/10 bg-[#111] p-5" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center gap-2">
          <Keyboard size={18} className="text-neon" />
          <p className="flex-1 text-sm font-black text-white">{lang === 'en' ? 'Keyboard shortcuts' : 'اختصارات لوحة المفاتيح'}</p>
          <button onClick={() => setOpen(false)} aria-label="close" className="text-white/50"><X size={16} /></button>
        </div>
        <div className="space-y-1.5">
          {SHORTCUTS.map(([key, label]) => (
            <div key={key} className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.04] px-3 py-2">
              <kbd className="rounded-md border border-white/15 bg-black/50 px-2 py-0.5 text-[10px] font-black text-white/80">{key}</kbd>
              <span className="text-[11px] font-bold text-white/60">{label}</span>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[10px] leading-relaxed text-white/35">
          {lang === 'en' ? 'Right-click a card for quick actions. Long-press does the same on touch.' : 'انقر بزر الفأرة الأيمن على أي بطاقة للإجراءات السريعة. الضغط المطوّل يفعل الشيء نفسه باللمس.'}
        </p>
      </div>
    </div>
  );
}
