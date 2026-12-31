import { ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useLang } from '@/lib/i18n';

const Bar = ({ className }) => <span className={`block rounded-md shimmer ${className}`} />;

/** The work page before its data: every block sits where the real one lands. */
export default function WorkPageSkeleton() {
  const navigate = useNavigate();
  const { t, dir } = useLang();
  return (
    <div className="min-h-dvh pb-28 lg:pb-10" role="status" aria-busy="true" aria-label={t('animeDetail.loading')}>
      <button type="button" onClick={() => navigate(-1)} aria-label={t('animeDetail.back')} className="fixed right-4 z-50 p-2 lg:hidden" style={{ top: 'calc(var(--safe-top) + 12px)' }}>
        <ArrowRight size={26} className="text-white" strokeWidth={2.5} />
      </button>
      <div className="mx-auto max-w-3xl px-4 pb-6 pt-14 lg:max-w-[1500px] work-hero" dir={dir}>
        <div className="work-hero-top mb-4 flex items-start gap-4">
          <span className="block work-hero-cover aspect-[2/3] w-[132px] shrink-0 rounded-2xl shimmer" />
          <div className="work-hero-info min-w-0 flex-1 pt-1">
            <Bar className="h-5 w-20 !rounded-full" />
            <Bar className="mt-3 h-6 w-11/12" />
            <Bar className="mt-2.5 h-3.5 w-3/5" />
            <div className="mt-5 flex gap-1.5">{['w-14', 'w-12', 'w-16'].map((w) => <Bar key={w} className={`h-5 !rounded-full ${w}`} />)}</div>
          </div>
        </div>
        <div className="work-hero-actions">
        <div className="flex gap-2">
          <span className="h-11 flex-1 rounded-xl shimmer" />
          <span className="h-11 w-11 rounded-xl shimmer" />
          <span className="h-11 w-11 rounded-xl shimmer" />
        </div>
        <span className="mt-2 block h-11 rounded-xl shimmer" />
        </div>
      </div>
      <div className="mx-auto max-w-3xl px-4 lg:max-w-[1500px] lg:px-8" dir={dir}>
        <span className="mb-5 block h-12 rounded-2xl shimmer" />
        <div className="space-y-3 rounded-2xl border border-white/5 bg-[#161616] p-4">
          <Bar className="h-3.5 w-24" />
          <Bar className="h-3 w-full" />
          <Bar className="h-3 w-[94%]" />
          <Bar className="h-3 w-[97%]" />
          <Bar className="h-3 w-3/5" />
        </div>
      </div>
    </div>
  );
}

/** Rows of a chapter or episode list on their way. */
export function ChapterRowsSkeleton({ count = 7, label }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className="space-y-2">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex h-14 items-center gap-3 rounded-xl border border-white/5 bg-[#161616] px-3">
          <span className="h-8 w-8 shrink-0 rounded-lg shimmer" />
          <span className="flex-1"><Bar className={`h-3 ${i % 2 ? 'w-2/5' : 'w-3/5'}`} /><Bar className="mt-2 h-2.5 w-1/4" /></span>
        </div>
      ))}
    </div>
  );
}
