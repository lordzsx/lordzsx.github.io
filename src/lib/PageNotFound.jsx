import { useLocation, useNavigate } from 'react-router-dom';
import { Home, ArrowRight } from 'lucide-react';

export default function PageNotFound() {
  const location = useLocation();
  const navigate = useNavigate();
  const pageName = location.pathname.substring(1);

  return (
    <div className="min-h-[70dvh] flex items-center justify-center p-6" dir="rtl">
      <div className="max-w-sm w-full text-center">
        <img decoding="async" src="/my-zord-logo.jpg" alt="My Zord" className="zord-logo-img mx-auto mb-5 h-20 w-20 rounded-2xl" style={{ boxShadow: '0 0 24px rgba(220,20,60,0.35)' }} />
        <p className="text-6xl font-black" style={{ color: 'rgb(var(--neon-rgb))' }}>404</p>
        <h1 className="mt-2 text-xl font-black text-foreground">الصفحة غير موجودة</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          لا توجد صفحة باسم <span className="font-bold text-foreground" dir="ltr">«{pageName}»</span> في My Zord.
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <button onClick={() => navigate('/')} className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-primary-foreground" style={{ background: 'rgb(var(--neon-rgb))' }}>
            <Home size={16} /> الرئيسية
          </button>
          <button onClick={() => navigate(-1)} className="inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-bold text-foreground">
            <ArrowRight size={16} /> رجوع
          </button>
        </div>
      </div>
    </div>
  );
}
