import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Keyboard, RotateCcw, X, MousePointer2, Play, Languages, Monitor, Sparkles } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import {
  SHORTCUT_GROUPS, SHORTCUT_ACTIONS, GESTURE_OPTIONS,
  getShortcuts, setShortcut, resetShortcuts, keyLabel, normalizeKey,
  getGesturePrefs, setGesturePref, subscribeShortcuts,
} from '@/lib/playerShortcuts';
import { useBackClose } from '@/hooks/useBackClose';

const TAB_ICONS = { playback: Play, subtitles: Languages, mouse: MousePointer2, screen: Monitor };

const MOUSE_ACTIONS = [
  { ar: 'نقر مزدوج على الفيديو', en: 'Double-click video', descAr: 'ملء الشاشة / الخروج', descEn: 'Enter / exit fullscreen' },
  { ar: 'عجلة الماوس عمودياً', en: 'Vertical mouse wheel', descAr: 'رفع أو خفض الصوت', descEn: 'Raise or lower volume' },
  { ar: 'Shift + عجلة / تمرير أفقي', en: 'Shift + wheel / horizontal', descAr: 'تقديم أو ترجيع سريع', descEn: 'Fast seek forward or back' },
  { ar: 'ضغط مطوّل بالزر الأيسر', en: 'Hold left click', descAr: 'تشغيل مؤقت بسرعة 2x', descEn: 'Temporary 2x speed' },
  { ar: 'كليك يمين', en: 'Right-click', descAr: 'قائمة زجاجية سريعة', descEn: 'Glass quick menu' },
  { ar: 'كليك وسط على التالي', en: 'Middle-click next', descAr: 'فتح مشغل مصغر', descEn: 'Open mini player' },
];

function Keycap({ children, pressed = false, onClick, listening = false }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative inline-flex min-w-9 h-8 items-center justify-center rounded-lg border px-2 text-[10.5px] font-black transition-all duration-150 ${
        listening
          ? 'border-primary/70 bg-primary/20 text-white shadow-[0_0_18px_rgb(var(--neon-rgb)/.45)] animate-pulse'
          : pressed
            ? 'translate-y-[2px] border-primary/60 bg-primary/25 text-white shadow-[0_0_22px_rgb(var(--neon-rgb)/.5)]'
            : 'border-white/15 bg-gradient-to-b from-white/[0.14] to-white/[0.05] text-white/85 shadow-[0_3px_0_rgba(0,0,0,.55),inset_0_1px_0_rgba(255,255,255,.12)]'
      }`}
    >
      {children}
    </button>
  );
}

function Switch({ on, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={`w-11 h-6 rounded-full relative transition-colors ${on ? 'bg-primary' : 'bg-white/15'}`}
    >
      <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${on ? 'right-0.5' : 'left-0.5'}`} />
    </button>
  );
}

export default function ShortcutsHub({ open, onClose }) {
  useBackClose(open, onClose);
  const { lang, dir } = useLang();
  const isEn = lang === 'en';
  const [tab, setTab] = useState('playback');
  const [map, setMap] = useState(getShortcuts);
  const [gestures, setGestures] = useState(getGesturePrefs);
  const [pressed, setPressed] = useState('');
  const [capture, setCapture] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => subscribeShortcuts(() => {
    setMap(getShortcuts());
    setGestures(getGesturePrefs());
  }), []);

  useEffect(() => {
    if (!open) { setCapture(''); setNotice(''); return undefined; }
    const onKey = (e) => {
      if (capture) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.key === 'Escape') { setCapture(''); return; }
        if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
        const next = setShortcut(capture, e.key);
        setMap(next);
        setNotice(isEn ? `Saved: ${keyLabel(normalizeKey(e.key))}` : `تم الحفظ: ${keyLabel(normalizeKey(e.key))}`);
        setCapture('');
        setTimeout(() => setNotice(''), 1500);
        return;
      }
      if (e.key === 'Escape') { e.stopImmediatePropagation(); onClose?.(); return; }
      e.stopImmediatePropagation();
      const key = normalizeKey(e.key);
      const hit = SHORTCUT_ACTIONS.find(a => (map[a.id] || []).includes(key));
      if (hit) {
        setPressed(hit.id);
        setTimeout(() => setPressed(p => (p === hit.id ? '' : p)), 260);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, capture, map, isEn, onClose]);

  const actions = useMemo(() => SHORTCUT_ACTIONS.filter(a => a.group === tab), [tab]);
  const groupLabel = (group) => group.label[isEn ? 'en' : 'ar'];

  const reset = () => {
    setMap(resetShortcuts());
    setNotice(isEn ? 'Defaults restored' : 'تمت استعادة الافتراضي');
    setTimeout(() => setNotice(''), 1500);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[260] flex items-center justify-center bg-black/75 p-3 backdrop-blur-md"
          dir={dir}
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[88dvh] overflow-hidden rounded-3xl border border-white/10 bg-[#0c0c0f]/95 shadow-2xl ring-1 ring-white/10"
          >
            <header className="flex items-center gap-2.5 border-b border-white/[0.07] px-4 py-3.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/15 border border-primary/25">
                <Keyboard size={17} className="text-primary" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-black text-white">{isEn ? 'Controls & Shortcuts' : 'الاختصارات والتحكم'}</p>
                <p className="text-[10px] text-white/40">{isEn ? 'Click a key to rebind · saved automatically' : 'اضغط على أي مفتاح لتغييره · يُحفظ تلقائياً'}</p>
              </div>
              <button onClick={reset} className="flex h-8 items-center gap-1 rounded-lg border border-white/10 bg-white/[0.05] px-2 text-[10px] font-bold text-white/60 hover:text-white">
                <RotateCcw size={12} /> {isEn ? 'Reset' : 'افتراضي'}
              </button>
              <button onClick={onClose} aria-label={isEn ? 'Close' : 'إغلاق'} className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.06] text-white/60 hover:text-white">
                <X size={15} />
              </button>
            </header>

            <div className="flex gap-1 overflow-x-auto border-b border-white/[0.06] px-3 py-2">
              {SHORTCUT_GROUPS.map(group => {
                const Icon = TAB_ICONS[group.id] || Sparkles;
                return (
                  <button
                    key={group.id}
                    onClick={() => { setTab(group.id); setCapture(''); }}
                    className={`flex h-8 flex-shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[10.5px] font-bold transition-all ${
                      tab === group.id ? 'bg-primary text-primary-foreground shadow-[0_8px_20px_-10px_rgb(var(--neon-rgb)/.9)]' : 'text-white/45 hover:bg-white/[0.05] hover:text-white/80'
                    }`}
                  >
                    <Icon size={12} /> {groupLabel(group)}
                  </button>
                );
              })}
            </div>

            <div className="max-h-[calc(88dvh-140px)] overflow-y-auto p-3.5">
              {notice && (
                <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="mb-2 rounded-lg bg-emerald-500/10 px-3 py-1.5 text-[10.5px] font-bold text-emerald-300">
                  {notice}
                </motion.p>
              )}

              {tab === 'mouse' ? (
                <div className="space-y-2">
                  <div className="grid gap-2 sm:grid-cols-2">
                    {MOUSE_ACTIONS.map(item => (
                      <div key={item.en} className="rounded-xl border border-white/[0.07] bg-white/[0.035] p-3">
                        <p className="text-[11.5px] font-black text-white/90">{isEn ? item.en : item.ar}</p>
                        <p className="mt-0.5 text-[10px] leading-relaxed text-white/40">{isEn ? item.descEn : item.descAr}</p>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3">
                    <p className="mb-2 text-[11px] font-black text-white/80">{isEn ? 'Gesture toggles' : 'تشغيل / إيقاف الإيماءات'}</p>
                    {GESTURE_OPTIONS.map(option => (
                      <div key={option.id} className="flex items-center justify-between gap-3 border-t border-white/[0.06] py-2 first:border-0 first:pt-0">
                        <span className="text-[10.5px] font-bold text-white/65">{option.label[isEn ? 'en' : 'ar']}</span>
                        <Switch
                          on={gestures[option.id] !== false}
                          onChange={(value) => {
                            const next = setGesturePref(option.id, value);
                            setGestures(next);
                          }}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {actions.map(action => {
                    const listening = capture === action.id;
                    return (
                      <div key={action.id} className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-white/[0.03] px-3 py-2">
                        <span className="text-[11px] font-bold text-white/70">{action.label[isEn ? 'en' : 'ar']}</span>
                        <div className="flex flex-shrink-0 items-center gap-1">
                          {(map[action.id] || []).map(key => (
                            <Keycap
                              key={key}
                              pressed={pressed === action.id}
                              listening={listening}
                              onClick={() => setCapture(action.id)}
                            >
                              {keyLabel(key)}
                            </Keycap>
                          ))}
                          {listening && <span className="text-[9.5px] font-bold text-primary animate-pulse">{isEn ? 'press a key…' : 'اضغط زراً…'}</span>}
                        </div>
                      </div>
                    );
                  })}
                  <p className="pt-1 text-[9.5px] leading-relaxed text-white/30">
                    {isEn ? 'Tip: press ? anywhere to open this hub. Esc closes it.' : 'تلميح: اضغط ? في أي مكان لفتح هذه النافذة، و Esc لإغلاقها.'}
                  </p>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
