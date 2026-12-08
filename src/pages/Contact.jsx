import { Link } from 'react-router-dom';
import { Mail, MessageSquare, Clock, ArrowRight, CircleHelp, ShieldCheck } from 'lucide-react';

const EMAIL = 'kh.m.ezzi2023@gmail.com';

export default function Contact() {
  return (
    <div className="min-h-dvh pb-28 lg:pb-10" dir="rtl">
      <div className="max-w-2xl mx-auto px-5 pt-8">
        <div className="flex items-center gap-2 text-[11px] font-bold text-muted-foreground/70 mb-5">
          <MessageSquare size={13} className="text-primary" />
          <span>نسعد بسماعك</span>
        </div>

        <h1 className="text-3xl font-black text-foreground leading-tight">
          تواصل <span className="text-primary">معنا</span>
        </h1>

        <p className="mt-3 text-sm leading-7 text-muted-foreground">
          للاقتراحات أو الإبلاغ عن مشكلة في التطبيق أو بيانات العمل، استخدم البريد التالي. لا ترسل كلمة مرورك
          أو بيانات دفع أو معلومات حساسة في رسالتك.
        </p>

        <a
          href={`mailto:${EMAIL}?subject=${encodeURIComponent('My Zord — رسالة من المستخدم')}`}
          className="mt-6 flex items-center gap-4 rounded-2xl border border-border/40 bg-card p-5 active:scale-[0.99] transition-transform"
        >
          <div className="w-11 h-11 rounded-xl bg-primary/15 flex items-center justify-center flex-shrink-0">
            <Mail size={18} className="text-primary" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold text-muted-foreground">البريد الإلكتروني</p>
            <p className="text-sm font-black text-foreground truncate" dir="ltr" style={{ textAlign: 'right' }}>
              {EMAIL}
            </p>
          </div>
          <ArrowRight size={16} className="text-muted-foreground/50 rotate-180 flex-shrink-0" />
        </a>

        <div className="mt-3 flex items-start gap-3 rounded-2xl border border-border/40 bg-card p-5">
          <Clock size={16} className="text-primary mt-0.5 flex-shrink-0" />
          <div>
            <p className="text-xs font-black text-foreground">مدة الرد</p>
            <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
              عادةً خلال ٢٤ إلى ٤٨ ساعة. يُفضّل ذكر اسم العمل أو رابط صفحته عند الإبلاغ عن مشكلة.
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <Link to="/about#help" className="flex items-center gap-2 rounded-xl border border-border/40 bg-card px-3 py-3 text-[11px] font-bold text-muted-foreground hover:text-foreground">
            <CircleHelp size={14} className="text-primary" />
            الأسئلة الشائعة
          </Link>
          <Link to="/about#privacy" className="flex items-center gap-2 rounded-xl border border-border/40 bg-card px-3 py-3 text-[11px] font-bold text-muted-foreground hover:text-foreground">
            <ShieldCheck size={14} className="text-primary" />
            سياسة الخصوصية
          </Link>
        </div>

        <Link to="/about#about" className="mt-6 inline-flex items-center gap-1.5 text-[11px] font-bold text-primary">
          تعرّف أكثر عن My Zord
          <ArrowRight size={12} className="rotate-180" />
        </Link>
      </div>
    </div>
  );
}