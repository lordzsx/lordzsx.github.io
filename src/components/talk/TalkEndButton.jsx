import { MessagesSquare } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { openTalk, useTalkReady } from '@/lib/talk';

/** At the end of an episode or chapter: talk about it with those who got here too. */
export default function TalkEndButton({ type, work, number, title = '', last = 0, light = false, onOpen = undefined }) {
  const { lang } = useLang();
  const ready = useTalkReady();
  const n = number === '' || number == null ? NaN : Number(number);
  if (!ready || !work || !Number.isFinite(n)) return null;
  return (
    <button type="button" onClick={(e) => { e.stopPropagation(); onOpen?.(); openTalk({ type, work, number: n, title, last: Number(last) || 0 }); }}
      className={`mt-2 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border text-[13px] font-black ${light ? 'border-black/15 bg-black/[0.05] text-black/80' : 'border-white/15 bg-white/[0.06] text-white/85'}`}>
      <MessagesSquare size={17} aria-hidden="true" />
      {type === 'manga' ? (lang === 'en' ? 'Discuss this chapter' : 'ناقش هذا الفصل') : (lang === 'en' ? 'Discuss this episode' : 'ناقش هذه الحلقة')}
    </button>
  );
}
