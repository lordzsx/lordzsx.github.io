import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUp, WifiOff, Wifi } from 'lucide-react';

export default function AppEnhancements() {
  const navigate = useNavigate();
  const [showTop, setShowTop] = useState(false);
  const [offline, setOffline] = useState(() => !navigator.onLine);
  const [onlineFlash, setOnlineFlash] = useState(false);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        const pct = max > 0 ? Math.min(100, Math.max(0, (window.scrollY / max) * 100)) : 0;
        document.documentElement.style.setProperty('--zord-scroll-progress', `${pct}%`);
        setShowTop(window.scrollY > 700);
      });
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  useEffect(() => {
    const off = () => setOffline(true);
    const on = () => { setOffline(false); setOnlineFlash(true); setTimeout(() => setOnlineFlash(false), 2600); };
    window.addEventListener('offline', off);
    window.addEventListener('online', on);
    return () => { window.removeEventListener('offline', off); window.removeEventListener('online', on); };
  }, []);

  useEffect(() => {
    const handleKey = (event) => {
      if (event.target?.matches('input, textarea, [contenteditable="true"]')) return;
      if (event.key === '/') {
        event.preventDefault();
        window.dispatchEvent(new Event('zord_open_search'));
      }
      if (event.key.toLower?.() === 'h') navigate('/');
      if (event.key.toLower?.() === 'd') navigate('/discover');
      if (event.key.toLower?.() === 'l') navigate('/library');
      if (event.key.toLower?.() === 'n') navigate('/news');
      if (event.key === 'Escape') window.dispatchEvent(new Event('zord_close_overlays'));
      if (event.key === 'Home' && event.ctrlKey) window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [navigate]);

  return (
    <>
      <div className="zord-scroll-progress" aria-hidden="true" />
      {offline && (
        <div className="zord-network-banner zord-network-offline" role="status">
          <WifiOff size={14} />
          <span>لا يوجد اتصال — تعمل المكتبة والبيانات المحفوظة</span>
        </div>
      )}
      {onlineFlash && !offline && (
        <div className="zord-network-banner zord-network-online" role="status">
          <Wifi size={14} />
          <span>عاد الاتصال</span>
        </div>
      )}
      {showTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="zord-back-to-top"
          aria-label="العودة إلى أعلى الصفحة"
        >
          <ArrowUp size={18} />
        </button>
      )}
    </>
  );
}
