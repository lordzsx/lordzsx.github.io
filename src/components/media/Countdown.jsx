import { Hourglass } from 'lucide-react';
import { useCountdownText } from '@/hooks/useCountdown';
import { countdownParts, dayCountdown, momentDate, shortCountdown } from '@/lib/countdown';
import { useLang } from '@/lib/i18n';

/** The time left before a work starts, on the band of its card. */
export function CountdownText({ moment }) {
  const { lang } = useLang();
  const text = useCountdownText(() => shortCountdown(moment, lang));
  return <span className="countdown-text" dir={text.includes(':') ? 'ltr' : 'auto'}>{text}</span>;
}

const UNITS = ['days', 'hours', 'minutes', 'seconds'];

/**
 * The countdown at the top of a work's page. The clock runs only when the hour
 * is announced; when only the day is known it counts days and says so.
 */
export default function ReleaseCountdown({ moment, kind = 'anime' }) {
  const { t, lang } = useLang();
  const text = useCountdownText(() => {
    if (!moment) return '';
    if (!moment.exact) return dayCountdown(moment, lang);
    const p = countdownParts(moment);
    return p.done ? 'done' : UNITS.map((unit) => p[unit]).join(':');
  });
  if (!moment) return null;
  const done = text === 'done';
  const date = momentDate(moment, lang, true);
  return (
    <section className="countdown" dir={lang === 'en' ? 'ltr' : 'rtl'} aria-label={`${t(`countdown.title.${kind}`)} ${date}`}>
      <p className="countdown-title"><Hourglass size={13} aria-hidden="true" />{t(done ? `countdown.done.${kind}` : `countdown.title.${kind}`)}</p>
      {done ? null : moment.exact ? (
        <div className="countdown-units" role="timer" aria-live="off">
          {text.split(':').map((n, i) => (
            <span key={UNITS[i]} className="countdown-unit">
              <b>{i ? n.padStart(2, '0') : n}</b>
              <span>{t(`countdown.${UNITS[i]}`)}</span>
            </span>
          ))}
        </div>
      ) : <p className="countdown-day">{text}</p>}
      <p className="countdown-date">
        <bdi>{date}</bdi>
        <span>{t(moment.exact ? 'countdown.yourTime' : 'countdown.noHour')}</span>
      </p>
    </section>
  );
}
