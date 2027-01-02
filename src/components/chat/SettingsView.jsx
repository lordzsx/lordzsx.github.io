import AvatarPick from './AvatarPick';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Palette, PhoneCall, PhoneIncoming, Volume2 } from 'lucide-react';
import * as api from '@/lib/chat/api';
import { forgetMine, patchMine, useMine } from '@/lib/chat/me';
import { myLink } from '@/lib/chat/base';
import { forgetFriends } from '@/lib/chat/friends';
import ShareLink from './ShareLink';
import { fileSize } from '@/lib/chat/format';
import { disablePush, enablePush, pushOn, pushSupported } from '@/lib/chat/push';
import { CALL_SETUP_URL, inAndroidApp } from '@/lib/installApp';
import { useAdminAccess } from '@/hooks/useAdminAccess';
import { useAuth } from '@/lib/AuthContext';
import { isSiteManager } from '@/lib/adminAccess';
import { forgetMessages } from './Chat';
import { Choice } from './Choice';
import LookSheet from './LookSheet';
import SoundSheet from './SoundSheet';
import { forgetChats } from './Chats';
import { Avatar, Busy, Empty, PersonRow, Sheet, field, plain, say, solid, useText, useTry } from './ui';

export default function SettingsView() {
  const L = useText();
  const me = useMine();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [run, busy] = useTry();
  const [name, setName] = useState(me.display_name);
  const [bio, setBio] = useState(me.bio);
  const [push, setPush] = useState(() => pushOn(me.user_id));
  const [store, setStore] = useState(null);
  const [blocked, setBlocked] = useState(null);
  const [reports, setReports] = useState(null);
  const [leaving, setLeaving] = useState(false);
  const [looking, setLooking] = useState(false);
  const { me: staff } = useAdminAccess(true);
  const manager = isSiteManager(staff);
  const s = me.settings || {};
  const swept = useRef(false);
  useEffect(() => { if (!swept.current) { swept.current = true; api.sweepFiles().then(setStore, () => {}); } }, []);
  const [picking, setPicking] = useState(false);
  const [sounding, setSounding] = useState(false);
  const profile = (patch, done) => run(async () => { patchMine(await api.saveProfile(me.user_id, patch)); if (done) say(done); });
  const setting = (patch) => { const before = s; patchMine({ settings: { ...s, ...patch } }); api.saveSettings(me.user_id, patch).then((x) => patchMine({ settings: x }), () => { patchMine({ settings: before }); say(L('تعذر الحفظ', 'Could not save')); }); };
  const photo = /^https:\/\//.test(user?.profile_image || '') ? user.profile_image : null;
  const changed = name.trim() && (name.trim() !== me.display_name || bio.trim() !== me.bio);
  return (
    <div className="mx-auto max-w-[620px] space-y-8">
      <section className="space-y-3">
        <div className="flex items-center gap-4"><Avatar person={me} size={68} /><div className="min-w-0 flex-1"><p className="text-[15px] font-black"><bdi dir="ltr">@{me.handle}</bdi></p><AvatarPick open={picking} onClose={() => setPicking(false)} onUrl={(url) => profile({ avatar_url: url }, L('حُدّثت الصورة', 'Picture updated'))} onFile={(f) => run(async () => { const url = await api.uploadAvatar(me.user_id, await square(f)); patchMine(await api.saveProfile(me.user_id, { avatar_url: url })); say(L('حُدّثت الصورة', 'Picture updated')); })} /><button type="button" className="min-h-9 me-4 text-[13px] font-bold text-primary" onClick={() => setPicking(true)}>{L('اختيار صورة', 'Choose a picture')}</button>{photo && photo !== me.avatar_url && <button type="button" className="min-h-9 text-[13px] font-bold text-primary" onClick={() => profile({ avatar_url: photo }, L('حُدّثت الصورة', 'Picture updated'))}>{L('استخدام صورة My Zord', 'Use my My Zord picture')}</button>}</div></div>
        <label className="block"><span className="mb-1.5 block text-[13px] font-bold">{L('الاسم الظاهر', 'Display name')}</span><input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} dir="auto" className={`${field} h-12`} /></label>
        <label className="block"><span className="mb-1.5 block text-[13px] font-bold">{L('نبذة', 'Bio')}</span><textarea value={bio} onChange={(e) => setBio(e.target.value)} maxLength={160} rows={2} dir="auto" className={`${field} resize-none py-3`} /></label>
        <button type="button" disabled={!changed || busy} className={solid} onClick={() => profile({ display_name: name.trim(), bio: bio.trim() }, L('حُفظ', 'Saved'))}>{L('حفظ', 'Save')}</button>
      </section>
      <ShareLink link={myLink(me.handle)} name={me.display_name} />
      <button type="button" onClick={() => setLooking(true)} className="flex min-h-[64px] w-full items-center gap-4 rounded-2xl bg-ink/[0.05] px-4 text-start"><Palette size={21} className="text-primary" /><span className="flex-1"><b className="block text-[14.5px]">{L('مظهر المحادثات', 'Chat look')}</b><span className="block text-[12.5px] text-muted-foreground">{L('الخلفية ولون رسائلك وحجم النص', 'Background, your messages, text size')}</span></span></button>
      <LookSheet open={looking} onClose={() => setLooking(false)} />
      <button type="button" onClick={() => setSounding(true)} className="flex min-h-[64px] w-full items-center gap-4 rounded-2xl bg-ink/[0.05] px-4 text-start font-bold"><Volume2 size={21} className="text-primary" />{L('الأصوات والرنات', 'Sounds and ringtones')}</button>
      <SoundSheet open={sounding} onClose={() => setSounding(false)} />
      <Group title={L('الخصوصية', 'Privacy')}>
        <Choice title={L('من يراسلني', 'Who can message me')} value={s.dm_from} onChange={(v) => setting({ dm_from: v })} options={[['everyone', L('الجميع', 'Everyone')], ['friends', L('الأصدقاء', 'Friends')], ['none', L('لا أحد', 'Nobody')]]} note={L('من ليس صديقك يرسل طلبًا واحدًا أولًا', 'People who are not friends send one request first')} />
        <Switch on={s.calls} onChange={(v) => setting({ calls: v })} title={L('استقبال المكالمات', 'Receive calls')} note={L('من الأصدقاء فقط. المكالمات والمشاهدة معا تنتقل مباشرة بين الأجهزة، فقد يُعرف عنوان شبكتك.', 'From friends only. Calls and watching together go straight between devices, so your network address may be visible.')} />
        <Switch on={s.show_online} onChange={(v) => setting({ show_online: v })} title={L('إظهار أني متصل', 'Show when I am online')} note={L('للأصدقاء فقط', 'To friends only')} />
        <Switch on={s.show_read} onChange={(v) => setting({ show_read: v })} title={L('إظهار أني قرأت الرسائل', 'Show when I have read messages')} />
      </Group>
      <Group title={L('الإشعارات', 'Notifications')}>
        {pushSupported() ? <Switch on={push} onChange={(v) => run(async () => { await (v ? enablePush(me.user_id) : disablePush(me.user_id)); setPush(v); })} title={L('إشعارات والموقع مغلق', 'Notify me when the site is closed')} note={L('تعرض المرسل ونص الرسالة، ويبقى النص المخفي مخفيا', 'They show who wrote and what, and hidden text stays hidden')} />
          : <p className="py-3 text-[13.5px] leading-relaxed text-muted-foreground">{L('متصفحك لا يدعمها هنا. على الآيفون أضف الموقع إلى الشاشة الرئيسية ثم افتحه منها.', 'Not available in this browser. On iPhone, add the site to your Home Screen and open it from there.')}</p>}
        {!inAndroidApp() && <button type="button" onClick={() => /** @type {any} */ (window).triggerTestCall?.()} className="flex min-h-[60px] w-full items-center gap-4 py-3 text-start"><span className="min-w-0 flex-1"><span className="block text-[14.5px] font-bold">{L('مكالمة تجريبية', 'Test call')}</span><span className="block text-[12.5px] leading-relaxed text-muted-foreground">{L('ترن هنا بشاشتها وإشعارها، ولا تصل إلى أحد', 'Rings here with its screen and notification, and reaches nobody')}</span></span><PhoneCall size={21} className="shrink-0 text-primary" /></button>}
        {inAndroidApp() && <a href={CALL_SETUP_URL} className="flex min-h-[60px] items-center gap-4 py-3"><span className="min-w-0 flex-1"><span className="block text-[14.5px] font-bold">{L('إعداد المكالمات ومكالمة تجريبية', 'Call setup and a test call')}</span><span className="block text-[12.5px] leading-relaxed text-muted-foreground">{L('تفتح المكالمة فوق أي تطبيق تستعمله. وهناك زر يرن به هاتفك لتجربها والتطبيق مغلق', 'Calls open over any app you are using. A button there rings this phone, to try it with the app closed')}</span></span><PhoneIncoming size={21} className="shrink-0 text-primary" /></a>}
      </Group>
      {store && <Group title={L('مساحتك', 'Your space')}>
        <div className="py-3"><div className="h-2 overflow-hidden rounded-full bg-ink/[0.12]"><span className="block h-full rounded-full bg-primary" style={{ width: `${Math.min(100, (store.used / store.limit) * 100)}%` }} /></div><p className="mt-2 text-[13px] text-muted-foreground">{L(`${fileSize(store.used)} من ${fileSize(store.limit)}. احذف رسائل فيها ملفات لتوفير مساحة.`, `${fileSize(store.used)} of ${fileSize(store.limit)}. Delete messages with files to free space.`)}</p></div>
      </Group>}
      <Group title={L('الحساب', 'Account')}>
        <p className="py-3 text-[13.5px] leading-relaxed text-muted-foreground">{L('المحادثات محفوظة على خادم الموقع ولا يراها إلا أطرافها، لكنها ليست مشفّرة من طرف إلى طرف. المكالمات مشفّرة ولا نسجّلها، وقد تمر عبر خادم الموقع حين تمنع الشبكة الاتصال المباشر.', 'Chats are kept on the site’s server and no other member can see them, but they are not end-to-end encrypted. Calls are encrypted on the way and never recorded; they may pass through the site’s server when a network blocks a direct call.')}</p>
        <div className="flex flex-wrap gap-2 pt-1">
          <button type="button" className={plain} onClick={() => run(async () => setBlocked(await api.blocked()))}>{L('الحسابات المحظورة', 'Blocked accounts')}</button>
          {manager && <button type="button" className={plain} onClick={() => run(async () => setReports(await api.openReports()))}>{L('بلاغات الأعضاء', 'Member reports')}</button>}
          <button type="button" className={`${plain} text-danger`} onClick={() => setLeaving(true)}>{L('حذف حساب المحادثات', 'Delete chat account')}</button>
        </div>
      </Group>
      <Sheet open={!!blocked} onClose={() => setBlocked(null)} title={L('الحسابات المحظورة', 'Blocked accounts')}>
        <div className="overflow-y-auto px-5 pb-5">{!blocked?.length ? <Empty title={L('لم تحظر أحدًا', 'You have not blocked anyone')} /> : blocked.map((p) => <PersonRow key={p.user_id} person={p} onOpen={() => setBlocked(null)}><button type="button" className={plain} onClick={() => run(async () => { await api.unblock(me.user_id, p.user_id); setBlocked((b) => b.filter((x) => x !== p)); })}>{L('إلغاء الحظر', 'Unblock')}</button></PersonRow>)}</div>
      </Sheet>
      <Sheet open={!!reports} onClose={() => setReports(null)} title={L('بلاغات الأعضاء', 'Member reports')} tall>
        <div className="space-y-3 overflow-y-auto px-5 pb-5">{!reports ? <Busy /> : !reports.length ? <Empty title={L('لا بلاغات مفتوحة', 'No open reports')} /> : reports.map((r) => (
          <article key={r.id} className="rounded-2xl bg-ink/[0.05] p-3">
            <PersonRow person={r.target} onOpen={() => setReports(null)} />
            <p className="text-[13.5px]"><b>{{ spam: L('إزعاج', 'Spam'), abuse: L('إساءة', 'Abuse'), sexual: L('محتوى جنسي', 'Sexual content'), minor: L('خطر على قاصر', 'A minor is at risk') }[r.reason] || L('سبب آخر', 'Other')}</b> · {{ user: L('حساب', 'Account'), post: L('منشور', 'Post'), comment: L('تعليق', 'Comment'), message: L('رسالة', 'Message') }[r.kind]}</p>
            {r.details && <p dir="auto" className="mt-1 text-[13.5px]">{r.details}</p>}
            <Snapshot data={r.snapshot} />
            <div className="mt-2 flex gap-2">{r.kind !== 'user' && <button type="button" className={solid} onClick={() => run(async () => { await api.moderate(r.id, true); setReports((x) => x.filter((y) => y.item_id !== r.item_id)); })}>{L('حذف المحتوى', 'Remove content')}</button>}<button type="button" className={plain} onClick={() => run(async () => { await api.moderate(r.id, false); setReports((x) => x.filter((y) => y !== r)); })}>{L('تجاهل', 'Dismiss')}</button></div>
          </article>))}</div>
      </Sheet>
      <Sheet open={leaving} onClose={() => setLeaving(false)} title={L('حذف حساب المحادثات؟', 'Delete your chat account?')}>
        <div className="space-y-4 px-5 pb-5"><p className="text-[14px] leading-relaxed text-muted-foreground">{L('تُحذف محادثاتك وملفاتك وأصدقاؤك نهائيًا. حسابك في My Zord ومكتبتك لا يتأثران.', 'Your chats, files and friends are removed for good. Your My Zord account and library stay as they are.')}</p>
          <button type="button" disabled={busy} className={`${solid} w-full`} onClick={() => run(async () => { await disablePush(me.user_id).catch(() => {}); await api.leave(me.user_id); forgetMessages(); forgetChats(); forgetFriends(); forgetMine(); navigate('/', { replace: true }); say(L('حُذف حساب المحادثات', 'Chat account deleted')); })}>{busy ? L('جارٍ الحذف…', 'Deleting…') : L('حذف نهائي', 'Delete for good')}</button></div>
      </Sheet>
    </div>
  );
}
/** The middle of a picture as a small square. */
async function square(file) {
  const img = await createImageBitmap(file).catch(() => { throw new Error('bad_media'); });
  const side = Math.min(img.width, img.height);
  const canvas = Object.assign(document.createElement('canvas'), { width: 384, height: 384 });
  canvas.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 384, 384);
  return new Promise((resolve) => { canvas.toBlob(resolve, 'image/webp', 0.86); });
}
export const Group = ({ title, children }) => <section><h2 className="mb-1 text-[17px] font-black">{title}</h2><div className="divide-y divide-ink/[0.09]">{children}</div></section>;
function Snapshot({ data }) {
  const text = data?.body;
  return text ? <blockquote dir="auto" className="mt-2 border-s-2 border-ink/25 ps-3 text-start text-[13.5px] text-muted-foreground">{text}</blockquote> : null;
}
function Switch({ on, onChange, title, note = '' }) {
  return <button type="button" role="switch" aria-checked={!!on} onClick={() => onChange(!on)} className="flex min-h-[60px] w-full items-center gap-4 py-3 text-start"><span className="min-w-0 flex-1"><span className="block text-[14.5px] font-bold">{title}</span>{note && <span className="block text-[12.5px] leading-relaxed text-muted-foreground">{note}</span>}</span>
    <span aria-hidden="true" className={`flex h-[30px] w-[50px] shrink-0 items-center rounded-full p-[3px] transition-colors ${on ? 'justify-end bg-primary' : 'justify-start bg-ink/[0.2]'}`}><span className="h-6 w-6 rounded-full bg-white" /></span></button>;
}
