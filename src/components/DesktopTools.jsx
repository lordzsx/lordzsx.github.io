import { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { useLang } from '@/lib/i18n';

/** Desktop-only scroll-to-top control, shown after the first screenful. */
export default function DesktopTools() {
  const { t } = useLang();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 700);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      aria-label={t('desktopTools.top')}
      title={t('desktopTools.top')}
      className={`hidden lg:flex fixed bottom-6 left-6 z-30 h-11 w-11 items-center justify-center rounded-2xl border border-white/[0.10] text-white/70 transition-all duration-200 hover:border-primary/40 hover:text-white active:scale-95 ${visible ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-3 opacity-0'}`}
      style={{
        background: 'linear-gradient(145deg, rgba(28,28,32,0.96), rgba(8,8,10,0.98))',
        boxShadow: '0 18px 40px -20px rgba(0,0,0,0.95), inset 0 1px 0 rgba(255,255,255,0.07)',
        backdropFilter: 'blur(18px) saturate(140%)',
        WebkitBackdropFilter: 'blur(18px) saturate(140%)',
      }}
    >
      <ArrowUp size={17} />
    </button>
  );
}
