import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, BellOff, MonitorPlay, Palette, Phone, Pin, PinOff, Search, UserRound, Users, Video } from 'lucide-react';
import * as api from '@/lib/chat/api';
import { at } from '@/lib/chat/base';
import { togglePin, toggleQuiet, usePins, useQuiet } from '@/lib/chat/extras';
import { fileSize } from '@/lib/chat/format';
import { richParts } from '@/lib/chat/rich';
import { saveAs } from './Gallery';
import Rich from './Rich';
import { Avatar, Busy, Clip, Empty, Failed, Photo, Sheet, useText, useTry } from './ui';

/** Everything about one chat: who, quick actions, and what was shared in it. */
export default function Info({ open, chat, onClose, onCall, onFind, onWatch, onLook, onMembers, onPhoto, onJump }) {
  const L = useText();
  const pinned = usePins().includes(chat.id);
  const quiet = useQuiet().includes(chat.id);
  const { other } = chat;
  const quick = [
    onCall && { Icon: Phone, label: L('اتصال', 'Call'), run: () => { onClose(); onCall('audio'); } },
    onCall && { Icon: Video, label: L('فيديو', 'Video'), run: () => { onClose(); onCall('video'); } },
    onWatch && { Icon: MonitorPlay, label: L('مشاهدة معا', 'Watch'), run: () => { onClose(); onWatch(); } },
    { Icon: Search, label: L('بحث', 'Search'), run: () => { onClose(); onFind(); } },
    { Icon: pinned ? PinOff : Pin, label: pinned ? L('إلغاء التثبيت', 'Unpin') : L('تثبيت', 'Pin'), on: pinned, run: () => togglePin(chat.id) },
    { Icon: quiet ? BellOff : Bell, label: quiet ? L('مكتومة', 'Muted') : L('كتم', 'Mute'), on: quiet, run: () => toggleQuiet(chat.id) },
    { Icon: Palette, label: L('المظهر', 'Look'), run: () => { onClose(); onLook(); } },
    chat.group ? { Icon: Users, label: L('الأعضاء', 'Members'), run: () => { onClose(); onMembers(); } } : null,
  ].filter(Boolean);
  return (
    <Sheet open={open} onClose={onClose} title={chat.group ? L('المجموعة', 'Group') : L('عن المحادثة', 'About this chat')} tall>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6">
        <div className="flex flex-col items-center text-center">
          <Avatar person={other} size={92} online={chat.online} />
          <h3 dir="auto" className="mt-3 max-w-full truncate text-[21px] font-black leading-tight">{other.display_name}</h3>
          {chat.group ? <p className="text-[13.5px] text-muted-foreground">{L(`الأعضاء: ${other.members}`, `${other.members} members`)}</p>
            : <Link to={at(`/u/${other.handle}`)} onClick={onClose} className="mt-1 inline-flex min-h-9 items-center gap-1.5 text-[13.5px] font-bold text-primary"><UserRound size={15} /><bdi dir="ltr">@{other.handle}</bdi></Link>}
        </div>
        <div className="mt-4 grid grid-cols-4 gap-2">
          {quick.map(({ Icon, label, run, on }) => <button key={label} type="button" aria-pressed={on === undefined ? undefined : on} onClick={run} className={`flex min-h-[70px] flex-col items-center justify-center gap-1.5 rounded-2xl text-[12px] font-bold active:scale-95 ${on ? 'bg-primary/20 text-primary' : 'bg-ink/[0.06]'}`}><Icon size={20} />{label}</button>)}
        </div>
        {quiet && <p className="mt-2 text-center text-[12.5px] leading-relaxed text-muted-foreground">{L('تصل رسائلها بلا صوت ولا تنبيه داخل الموقع. المكالمات ترن كالعادة.', 'Its messages arrive with no sound and no alert on the site. Calls still ring.')}</p>}
        {open && <Shared chat={chat.id} onPhoto={onPhoto} onJump={(m) => { onClose(); onJump(m.id); }} />}
      </div>
    </Sheet>
  );
}

function Shared({ chat, onPhoto, onJump }) {
  const L = useText();
  const [what, setWhat] = useState('media');
  const [rows, setRows] = useState(null);
  const [failed, setFailed] = useState(false);
  const [more, setMore] = useState(false);
  const [run, busy] = useTry();
  const load = useCallback(() => { let live = true; setRows(null); setFailed(false); api.shared(chat, what).then((r) => { if (live) { setRows(r); setMore(r.length === 60); } }, () => live && setFailed(true)); return () => { live = false; }; }, [chat, what]);
  useEffect(load, [load]);
  const older = () => run(async () => { const r = await api.shared(chat, what, rows[rows.length - 1].created_at); setRows((now) => [...now, ...r]); setMore(r.length === 60); });
  const pictures = what === 'media' ? (rows || []).filter((m) => m.kind === 'image').reverse() : [];
  return (
    <section className="mt-5">
      <div role="tablist" className="mb-3 flex gap-5 border-b border-ink/[0.1]">
        {[['media', L('صور ومقاطع', 'Media')], ['files', L('ملفات', 'Files')], ['links', L('روابط', 'Links')]].map(([id, text]) => <button key={id} type="button" role="tab" aria-selected={what === id} onClick={() => setWhat(id)} className={`-mb-px min-h-11 border-b-2 text-[14px] font-black ${what === id ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground'}`}>{text}</button>)}
      </div>
      {failed ? <Failed onRetry={load} /> : !rows ? <Busy className="py-10" /> : !rows.length ? <Empty title={{ media: L('لا صور بعد', 'No media yet'), files: L('لا ملفات بعد', 'No files yet'), links: L('لا روابط بعد', 'No links yet') }[what]} />
        : what === 'media' ? <div className="grid grid-cols-3 gap-1 overflow-hidden rounded-2xl sm:grid-cols-4">{rows.map((m) => (m.kind === 'image' ? <Photo key={m.id} item={{ path: m.media.path }} alt={L('صورة، اضغط للتكبير', 'Photo, press to enlarge')} onClick={() => onPhoto(m, pictures)} className="aspect-square w-full" /> : <Clip key={m.id} item={{ ...m.media, w: 1, h: 1 }} className="aspect-square w-full" />))}</div>
        : <ul className="divide-y divide-ink/[0.08]">{rows.map((m) => (
          <li key={m.id} className="flex items-center gap-2">
            {what === 'files' ? <button type="button" onClick={() => run(() => saveAs(m.media.path, m.media.name || 'file'))} className="min-h-[58px] min-w-0 flex-1 py-2 text-start"><b className="block truncate text-[14px]"><bdi>{m.media.name}</bdi></b><span className="block text-[12.5px] text-muted-foreground"><bdi dir="ltr">{fileSize(m.media.size)}</bdi></span></button>
              : <p dir="ltr" className="min-w-0 flex-1 truncate py-4 text-[13.5px]"><Rich text={richParts(m.body).filter((p) => p.kind === 'link').map((p) => p.text).join('  ')} /></p>}
            <button type="button" onClick={() => onJump(m)} className="min-h-11 shrink-0 px-2 text-[13px] font-bold text-primary">{L('في المحادثة', 'In chat')}</button>
          </li>))}</ul>}
      {more && <button type="button" disabled={busy} onClick={older} className="mt-3 min-h-11 w-full text-[13.5px] font-bold text-primary">{L('عرض الأقدم', 'Show older')}</button>}
    </section>
  );
}
