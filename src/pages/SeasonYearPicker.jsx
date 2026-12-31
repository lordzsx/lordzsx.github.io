import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { seasonsState, setSeasonsState } from '../lib/seasonsStore';
import { useLang } from '../lib/i18n';

const currentYear = new Date().getFullYear();
// Descending: newest first (top-right in RTL grid). Includes next year too.
// Year range: 1980 → current year + 2 (computed dynamically, never hardcoded).
const YEARS = Array.from({ length: (currentYear + 2) - 1980 + 1 }, (_, i) => (currentYear + 2) - i);

export default function SeasonYearPicker() {
  const { t, dir, lang } = useLang();
  const navigate = useNavigate();
  const [selected, setSelected] = useState(seasonsState.archiveYear);

  const pick = (y) => {
    setSelected(y);
    const season = seasonsState.view?.season || 'winter';
    setSeasonsState({ archiveYear: y, view: { year: y, season } });
    goBack();
  };
  // opened directly (no in-app history) → go to /seasons instead of leaving the app
  const goBack = () => {
    if (window.history.state && window.history.state.idx > 0) navigate(-1);
    else navigate('/seasons', { replace: true });
  };

  return (
    <div className="min-h-dvh pb-28 lg:pb-10" dir={dir}>
      {/* Standard back button — returns to "other seasons", keeps previous year if nothing picked */}
      <div className="page-x flex items-center pb-2" style={{ paddingTop: 'calc(var(--safe-top) + 12px)' }}>
        <button onClick={goBack} aria-label={lang === 'en' ? 'Back' : 'رجوع'} className="p-2 -mr-2 lg:hidden">
          <ArrowRight size={26} className="text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]" strokeWidth={2.5} />
        </button>
        <h1 className="text-base font-bold text-foreground mr-2 lg:mr-0 lg:text-[32px] lg:font-black">{t('seasonYearPicker.chooseYear')}</h1>
      </div>

      <div className="page-x pb-4">
        <div className="grid grid-cols-3 gap-2 lg:grid-cols-8 lg:gap-3">
          {YEARS.map(y => (
            <button
              key={y}
              onClick={() => pick(y)}
              className="py-3 rounded-xl text-sm font-bold border transition-all"
              style={selected === y ? {
                background: 'rgb(var(--neon-rgb) / 0.15)',
                borderColor: 'rgb(var(--neon-rgb) / 0.6)',
                color: 'rgb(var(--neon-rgb))',
              } : {
                background: 'rgba(255,255,255,0.04)',
                borderColor: 'rgba(255,255,255,0.10)',
                color: 'hsl(var(--muted-foreground))',
              }}
            >
              {y}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}