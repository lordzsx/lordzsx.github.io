import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/AuthContext';
import * as api from '@/lib/chat/api';
import { cleanHandle, isHandle, suggestedName } from '@/lib/chat/format';
import { loadMine } from '@/lib/chat/me';
import { enterToSend } from '@/lib/enterToSend';
import { field, solid, useText, useTry } from './ui';

export default function Join() {
  const L = useText();
  const { user } = useAuth();
  const [run, busy] = useTry();
  const [name, setName] = useState(() => suggestedName(user));
  const [handle, setHandle] = useState('');
  useEffect(() => { document.getElementById('chat-handle')?.focus({ preventScroll: true }); }, []);
  const ready = name.trim() && isHandle(handle);
  const go = (e) => {
    e?.preventDefault();
    if (!ready) return;
    run(async () => {
      const avatar = /^https:\/\//.test(user?.profile_image || '') ? user.profile_image : null;
      await api.join({ handle, name: name.trim(), avatar });
      await loadMine(user.id, true);
    });
  };
  return (
    <form onSubmit={go} className="mx-auto max-w-[440px] space-y-5 py-4">
      <div>
        <h2 className="text-[20px] font-black text-foreground">{L('اختر اسمك في المحادثات', 'Pick your name for chats')}</h2>
        <p className="mt-1 text-[13.5px] leading-relaxed text-muted-foreground">{L('بهذا الاسم يجدك أصدقاؤك ويضيفونك. بريدك لا يظهر لأحد.', 'Friends find and add you by it. Your e-mail is never shown.')}</p>
      </div>
      <label className="block">
        <span className="mb-1.5 block text-[13px] font-bold text-foreground">{L('الاسم الظاهر', 'Display name')}</span>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} dir="auto" autoComplete="off" className={`${field} h-12`} />
      </label>
      <label className="block">
        <span className="mb-1.5 block text-[13px] font-bold text-foreground">{L('المعرّف', 'Handle')}</span>
        <span dir="ltr" className="relative block">
          <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-[16px] text-muted-foreground">@</span>
          <input id="chat-handle" value={handle} onChange={(e) => setHandle(cleanHandle(e.target.value))} onKeyDown={enterToSend(go)} autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" aria-describedby="handle-note" className={`${field} h-12 pl-9`} />
        </span>
        <span id="handle-note" className="mt-1.5 block text-[12.5px] text-muted-foreground">{L('من 3 إلى 20: حروف إنجليزية وأرقام و _ . لا يتغير لاحقًا.', '3 to 20 letters, numbers or _ . It cannot be changed later.')}</span>
      </label>
      <button type="submit" disabled={!ready || busy} className={`${solid} h-[52px] w-full`}>{busy ? L('جارٍ الإنشاء…', 'Setting up…') : L('ابدأ', 'Start')}</button>
    </form>
  );
}
