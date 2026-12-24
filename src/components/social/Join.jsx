import { useEffect, useState } from 'react';
import { Globe, Lock } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { net } from '@/lib/social/base';
import * as api from '@/lib/social/api';
import { cleanHandle, isHandle, suggestedName } from '@/lib/social/format';
import { loadMine } from '@/lib/social/me';
import { enterToSend } from '@/lib/enterToSend';
import { field, solid, useText, useTry } from './ui';

export default function Join() {
  const L = useText();
  const { user } = useAuth();
  const [run, busy] = useTry();
  const [name, setName] = useState(() => suggestedName(user));
  const [handle, setHandle] = useState('');
  const [isPrivate, setPrivate] = useState(true);
  useEffect(() => { document.getElementById('social-handle')?.focus({ preventScroll: true }); }, []);
  const ready = name.trim() && isHandle(handle);
  const go = (e) => {
    e?.preventDefault();
    if (!ready) return;
    run(async () => {
      const avatar = /^https:\/\//.test(user?.profile_image || '') ? user.profile_image : null;
      await api.join({ handle, name: name.trim(), isPrivate, avatar });
      await loadMine(user.id, true);
    });
  };
  const kinds = [
    { v: true, Icon: Lock, t: L('خاص', 'Private'), n: L('منشوراتك لمن تقبل متابعته فقط', 'Only followers you accept see your posts') },
    { v: false, Icon: Globe, t: L('عام', 'Public'), n: L('أي عضو يرى منشوراتك ويتابعك', 'Any member can see your posts and follow you') },
  ];
  return (
    <form onSubmit={go} className="mx-auto max-w-[440px] space-y-5 py-4">
      <div>
        <h2 className="text-[20px] font-black text-foreground">{L(`أنشئ حسابك في ${net(L)}`, `Set up your ${net(L)} account`)}</h2>
        <p className="mt-1 text-[13.5px] leading-relaxed text-muted-foreground">{L('لن يجدك أحد هنا قبل هذه الخطوة، وبريدك لا يظهر لأي عضو.', 'Nobody can find you here before this step, and your e-mail is never shown to members.')}</p>
      </div>
      <label className="block">
        <span className="mb-1.5 block text-[13px] font-bold text-foreground">{L('الاسم الظاهر', 'Display name')}</span>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} dir="auto" autoComplete="off" className={`${field} h-12`} />
      </label>
      <label className="block">
        <span className="mb-1.5 block text-[13px] font-bold text-foreground">{L('المعرّف', 'Handle')}</span>
        <span dir="ltr" className="relative block">
          <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-[16px] text-muted-foreground">@</span>
          <input id="social-handle" value={handle} onChange={(e) => setHandle(cleanHandle(e.target.value))} onKeyDown={enterToSend(go)} autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" aria-describedby="handle-note" className={`${field} h-12 pl-9`} />
        </span>
        <span id="handle-note" className="mt-1.5 block text-[12.5px] text-muted-foreground">{L('من 3 إلى 20: حروف إنجليزية وأرقام و _ . لا يتغير لاحقًا.', '3 to 20 letters, numbers or _ . It cannot be changed later.')}</span>
      </label>
      <div role="radiogroup" aria-label={L('نوع الحساب', 'Account type')} className="grid grid-cols-2 gap-2">
        {kinds.map(({ v, Icon, t, n }) => (
          <button key={t} type="button" role="radio" aria-checked={isPrivate === v} onClick={() => setPrivate(v)} className={`rounded-2xl border p-4 text-start ${isPrivate === v ? 'border-primary bg-primary/10' : 'border-ink/[0.12]'}`}>
            <Icon size={20} className={isPrivate === v ? 'text-primary' : 'text-ink/60'} />
            <span className="mt-2 block text-[15px] font-black text-foreground">{t}</span>
            <span className="mt-0.5 block text-[12.5px] leading-relaxed text-muted-foreground">{n}</span>
          </button>
        ))}
      </div>
      <button type="submit" disabled={!ready || busy} className={`${solid} h-[52px] w-full`}>{busy ? L('جارٍ الإنشاء…', 'Setting up…') : L('ابدأ', 'Start')}</button>
    </form>
  );
}
