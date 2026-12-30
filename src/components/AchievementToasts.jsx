import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { toast } from '@/components/ui/use-toast';
import { watchAchievements } from '@/lib/achievements';
import { useLang } from '@/lib/i18n';

/** Says once that something was earned, after the open chapter or episode is closed. */
export default function AchievementToasts() {
  const { t } = useLang();
  const { pathname } = useLocation();
  const busy = /^\/(read|watch)\//.test(pathname);
  const waiting = useRef(/** @type {string[]} */ ([]));
  const [count, setCount] = useState(0);
  useEffect(() => watchAchievements((keys) => { waiting.current.push(...keys); setCount((n) => n + 1); }), []);
  useEffect(() => {
    if (busy || !waiting.current.length) return;
    const seals = waiting.current.filter((k) => !k.startsWith('week:'));
    waiting.current = [];
    if (pathname === '/achievements') return; // already in front of the reader
    const title = seals.length > 1 ? t('achv.new.many', { n: seals.length })
      : seals.length ? t('achv.new.one', { name: t(`achv.name.${seals[0].split(':')[0]}`) }) : t('achv.new.week');
    toast({ title, description: t('achv.new.note') });
  }, [count, busy, pathname, t]);
  return null;
}
