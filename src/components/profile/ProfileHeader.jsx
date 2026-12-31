import { useRef, useState } from 'react';
import { Camera, Check, Edit2, X, ChevronLeft, Users, Trophy, ShieldCheck } from 'lucide-react';
import { useLang } from '@/lib/i18n';

function initials(name) {
  return (name || '').split(/[\s@._-]+/).filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase() || 'Z';
}

/**
 * رأس الملف الشخصي: الهوية، الرتبة، وزر الحساب الذي يفتح جميع الحسابات المحفوظة.
 */
export default function ProfileHeader({
  user, rank, levelLabel, roleLabel, accountsCount, accounts, rankPct, totalXP,
  onOpenAccounts, onRename, onUploadPhoto, uploadingPhoto,
}) {
  const { t, lang } = useLang();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(user?.full_name || '');
  const [saving, setSaving] = useState(false);
  const fileRef = useRef(null);

  const saveName = async () => {
    if (!name.trim()) return;
    setSaving(true);
    await onRename(name.trim());
    setSaving(false);
    setEditing(false);
  };

  const avatar = user?.profile_image;

  return (
    <div className="relative overflow-hidden rounded-b-[2rem] border-b border-border/20">
      {/* خلفية متدرجة */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `radial-gradient(120% 80% at 50% 0%, ${rank.color}22 0%, transparent 65%), linear-gradient(180deg, #0d0d0d 0%, #000 100%)`,
        }}
      />

      <div className="relative px-4 pt-6 pb-4 max-w-xl mx-auto lg:max-w-[1300px] lg:px-6">
        <div className="flex items-center gap-4">
          {/* الصورة الشخصية */}
          <div className="relative flex-shrink-0">
            <div
              className="w-[86px] h-[86px] rounded-3xl overflow-hidden flex items-center justify-center text-2xl font-black border-2"
              style={{ borderColor: 'rgb(var(--neon-rgb))', background: 'rgba(255,255,255,0.05)', boxShadow: '0 0 24px rgb(var(--neon-rgb) / 0.35)' }}
            >
              {avatar
                ? <img decoding="async" src={avatar} alt="avatar" className="w-full h-full object-cover" />
                : <span style={{ color: 'rgb(var(--neon-rgb))' }}>{initials(user?.full_name || user?.email)}</span>
              }
            </div>
            <button
              onClick={() => fileRef.current?.click()}
              disabled={uploadingPhoto}
              aria-label={lang === 'en' ? 'Change photo' : 'تغيير الصورة'}
              className="absolute -bottom-1 -left-1 w-8 h-8 rounded-full flex items-center justify-center active:scale-95 transition-transform"
              style={{ background: 'rgb(var(--neon-rgb))', boxShadow: '0 0 12px rgb(var(--neon-rgb) / 0.5)' }}
            >
              {uploadingPhoto
                ? <span className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
                : <Camera size={14} className="text-primary-foreground" />}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) onUploadPhoto(f); e.target.value = ''; }}
            />
          </div>

          {/* الاسم والبريد */}
          <div className="flex-1 min-w-0">
            {editing ? (
              <div className="flex items-center gap-1.5">
                <input
                  value={name}
                  onChange={e => setName(e.target.value)}
                  autoFocus
                  onKeyDown={e => e.key === 'Enter' && saveName()}
                  className="flex-1 min-w-0 bg-white/5 border border-border/40 rounded-xl px-2.5 py-1.5 text-sm font-bold text-white outline-none"
                />
                <button onClick={saveName} disabled={saving} aria-label={lang === 'en' ? 'Save' : 'حفظ'} className="p-1.5 text-neon">
                  {saving
                    ? <span className="block w-3 h-3 border-2 border-neon border-t-transparent rounded-full animate-spin" />
                    : <Check size={15} />}
                </button>
                <button onClick={() => { setEditing(false); setName(user?.full_name || ''); }} aria-label={lang === 'en' ? 'Cancel' : 'إلغاء'} className="p-1.5 text-muted-foreground">
                  <X size={15} />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <h1 className="text-lg font-black text-white truncate">{user?.full_name || t('profile.defaultName')}</h1>
                <button onClick={() => { setName(user?.full_name || ''); setEditing(true); }} aria-label={lang === 'en' ? 'Edit name' : 'تعديل الاسم'} className="-my-2 grid h-9 w-9 place-items-center text-white/55 active:scale-90 transition-transform">
                  <Edit2 size={15} />
                </button>
              </div>
            )}
            <p className="text-[11px] text-muted-foreground truncate mt-0.5">{user?.email || '—'}</p>

            <div className="flex items-center gap-1.5 mt-2 flex-wrap">
              <span
                className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-black border"
                style={{ borderColor: `${rank.color}50`, background: `${rank.color}18`, color: rank.color }}
              >
                <Trophy size={9} /> {t(`rank.${rank.id}`)}{levelLabel && ` ${levelLabel}`}
              </span>
              {roleLabel && (
                <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-black border border-primary/40 bg-primary/10 text-primary">
                  <ShieldCheck size={9} /> {roleLabel}
                </span>
              )}
            </div>

            <div className="mt-2.5 flex items-center gap-2">
              <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/[0.08]">
                <div className="h-full rounded-full bg-neon" style={{ width: `${Math.max(0, Math.min(100, rankPct || 0))}%` }} />
              </div>
              <span className="text-[9px] font-bold text-muted-foreground tabular-nums">{Number(totalXP || 0).toLocaleString('en-US')} XP</span>
            </div>
          </div>
        </div>

        {/* زر الحساب — يفتح جميع الحسابات المسجّلة على الجهاز */}
        <button
          onClick={onOpenAccounts}
          className="mt-4 w-full flex items-center gap-3 p-2.5 rounded-2xl border border-border/30 active:scale-[0.99] transition-transform"
          style={{ background: 'rgba(255,255,255,0.035)' }}
        >
          <div className="flex items-center">
            {(accounts || []).slice(0, 3).map((a, i) => (
              <div
                key={a.email}
                className="w-7 h-7 rounded-full overflow-hidden flex items-center justify-center text-[9px] font-black border border-black"
                style={{ marginRight: i === 0 ? 0 : -8, background: '#1e1e1e', color: '#fff', zIndex: 3 - i }}
              >
                {a.avatar
                  ? <img loading="lazy" decoding="async" src={a.avatar} alt="" className="w-full h-full object-cover" />
                  : initials(a.name)}
              </div>
            ))}
            {(!accounts || accounts.length === 0) && (
              <div className="w-7 h-7 rounded-full flex items-center justify-center border border-black" style={{ background: '#1e1e1e' }}>
                <Users size={11} className="text-white/50" />
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0 text-right">
            <p className="text-[11px] font-black text-white">{t('profile.accounts')}</p>
            <p className="text-[9.5px] text-muted-foreground">
              {accountsCount > 1 ? t('profile.accountsMulti', { n: accountsCount }) : t('profile.accountsSingle')}
            </p>
          </div>

          <ChevronLeft size={15} className="text-white/30 flex-shrink-0" />
        </button>
      </div>
    </div>
  );
}