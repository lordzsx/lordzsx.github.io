import { ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import { isBlocked } from '@/lib/contentFilter';
import { MY_ZORD, STANDALONE } from '@/lib/social/base';
import { useText } from './ui';

/** Where a shared work opens in My Zord. */
export const workPath = (w) => (w.type === 'movie' ? `/movies/${w.id}` : w.source ? `/discover/${w.type}/${w.source}/${w.id}` : `/discover/${w.type}/${w.id}`);

export default function WorkCard({ work, large = false }) {
  const L = useText();
  // The site's 18+ rules hold here too.
  if (isBlocked({ type: work.type, section: work.type, mal_id: work.id, title: work.title })) return <p className="py-1 text-[13.5px] opacity-70">{L('هذا العمل محجوب في الوضع العادي', 'This title is hidden in normal mode')}</p>;
  const inside = <>
    {work.cover && <img src={work.cover} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className={`shrink-0 rounded-lg object-cover ${large ? 'h-[104px] w-[72px]' : 'h-[76px] w-[53px]'}`} />}
    <span className="min-w-0 flex-1"><b className="line-clamp-2 text-[14.5px] leading-snug"><bdi>{work.title}</bdi></b>
      <span className="mt-1 flex items-center gap-1.5 text-[12.5px] opacity-80">{{ anime: L('أنمي', 'Anime'), manga: L('مانجا', 'Manga'), movie: L('فيلم', 'Film') }[work.type]} · {L('افتح في My Zord', 'Open in My Zord')}{STANDALONE && <ExternalLink size={12} />}</span></span>
  </>;
  const look = `flex items-center gap-3 ${large ? 'rounded-2xl bg-ink/[0.06] p-3' : 'w-[240px] max-w-full py-1'}`;
  return STANDALONE ? <a href={MY_ZORD + workPath(work)} target="_blank" rel="noopener" className={look}>{inside}</a> : <Link to={workPath(work)} className={look}>{inside}</Link>;
}
