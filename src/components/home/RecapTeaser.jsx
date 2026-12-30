import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, X } from 'lucide-react';
import { scoped } from '@/lib/accountScope';
import { useLang } from '@/lib/i18n';
import { recapYear } from '@/lib/recapCore';

/** The year page's way in: always on the profile, and on Home from 20 December to 15 January. */
export default function RecapTeaser({ seasonal = false }) {
  const { t } = useLang();
  const now = new Date();
  const year = recapYear(now);
  const key = scoped(`zord_recap_hidden_${year}`);
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(key) === '1'; } catch { return false; } });
  const inSeason = (now.getMonth() === 11 && now.getDate() >= 20) || (now.getMonth() === 0 && now.getDate() <= 15);
  if (seasonal && (hidden || !inSeason)) return null;
  const hide = () => { setHidden(true); try { localStorage.setItem(key, '1'); } catch { /* storage full */ } };
  return (
    <div className="slip !flex items-center">
      <Link to="/recap" data-route="/recap" className="flex min-h-[72px] min-w-0 flex-1 items-center gap-3.5 px-4 py-3">
        <span dir="ltr" className="text-[34px] font-black leading-none tracking-tighter text-primary">{year}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[14.5px] font-black text-foreground">{t('recap.title', { year })}</span>
          <span className="block text-[12.5px] leading-snug text-muted-foreground">{t('recap.teaser')}</span>
        </span>
        {!seasonal && <ChevronLeft size={17} className="shrink-0 text-muted-foreground [[dir=ltr]_&]:rotate-180" />}
      </Link>
      {seasonal && <button type="button" onClick={hide} aria-label={t('recap.hide')} className="grid h-12 w-12 shrink-0 place-items-center text-muted-foreground"><X size={18} /></button>}
    </div>
  );
}
