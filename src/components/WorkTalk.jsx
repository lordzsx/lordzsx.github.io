import { ChevronLeft, MessagesSquare } from 'lucide-react';
import { Link } from 'react-router-dom';
import { at } from '@/lib/social/base';
import { workKey } from '@/lib/social/format';
import { useLang } from '@/lib/i18n';

/** A work page's way into what members say about it. `work` is { type, id, source?, title, cover }. */
export default function WorkTalk({ work, className = '' }) {
  const { lang, dir } = useLang();
  if (!work.title) return null;
  return (
    <Link to={at(`/talk/${workKey(work)}`)} state={{ work }} dir={dir} className={`flex min-h-12 items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.04] px-4 text-[13.5px] font-bold text-foreground active:bg-white/[0.08] ${className}`}>
      <MessagesSquare size={18} className="text-primary" />{lang === 'en' ? 'What members say about it' : 'نقاشات الأعضاء عن هذا العمل'}<ChevronLeft size={17} className="ms-auto text-white/50 ltr:rotate-180" />
    </Link>
  );
}
