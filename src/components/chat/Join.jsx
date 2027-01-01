import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/AuthContext';
import * as api from '@/lib/chat/api';
import { cleanHandle, isHandle, suggestedName } from '@/lib/chat/format';
import { loadMine } from '@/lib/chat/me';
import { enterToSend } from '@/lib/enterToSend';
import AvatarPick from './AvatarPick';
import { Avatar, field, solid, useText, useTry } from './ui';

export default function Join() {
  const L = useText();
  const { user } = useAuth();
  const [run, busy] = useTry();
  const [name, setName] = useState(() => suggestedName(user));
  const [handle, setHandle] = useState('');
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState(''); // a character's picture or a device file's address
  const upload = (file) => run(async () => {
    const img = await createImageBitmap(file).catch(() => { throw new Error('bad_media'); });
    const side = Math.min(img.width, img.height);
    const canvas = Object.assign(document.createElement('canvas'), { width: 384, height: 384 });
    canvas.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 384, 384);
    const blob = await new Promise((resolve) => { canvas.toBlob(resolve, 'image/webp', 0.86); });
    setPicked(await api.uploadAvatar(user.id, blob));
  });
  useEffect(() => { document.getElementById('chat-handle')?.focus({ preventScroll: true }); }, []);
  const ready = name.trim() && isHandle(handle);
  const go = (e) => {
    e?.preventDefault();
    if (!ready) return;
    run(async () => {
      const avatar = /^https:\/\//.test(user?.profile_image || '') ? user.profile_image : null;
      await api.join({ handle, name: name.trim(), avatar: picked || avatar });
      await loadMine(user.id, true);
    });
  };
  return (
    <form onSubmit={go} className="mx-auto max-w-[440px] space-y-5 py-4">
      <div>
        <h2 className="text-[20px] font-black text-foreground">{L('اختر اسمك في المحادثات', 'Pick your name for chats')}</h2>
        <p className="mt-1 text-[13.5px] leading-relaxed text-muted-foreground">{L('بهذا الاسم يجدك أصدقاؤك ويضيفونك. بريدك لا يظهر لأحد.', 'Friends find and add you by it. Your e-mail is never shown.')}</p>
      </div>
      <button type="button" onClick={() => setPicking(true)} className="mx-auto flex flex-col items-center gap-2 text-[13px] font-bold text-primary"><Avatar key={picked} person={{ display_name: name, avatar_url: picked || user?.profile_image }} size={88} />{L('اختيار صورة', 'Choose a picture')}</button>
      <AvatarPick open={picking} onClose={() => setPicking(false)} onUrl={setPicked} onFile={upload} />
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
