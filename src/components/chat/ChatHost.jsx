import { useCallback, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { MonitorPlay, X } from 'lucide-react';
import { ToastAction } from '@/components/ui/toast';
import { toast } from '@/components/ui/use-toast';
import { messageSound } from '@/lib/chat/tones';
import { at, isChatId, onChat } from '@/lib/chat/base';
import { listenForCalls, openCall, useCall, hangUp, startCall, testCall } from '@/lib/chat/call';
import { forgetDrafts, isQuiet, tellWorker } from '@/lib/chat/extras';
import { errorText } from '@/lib/chat/format';
import { forgetFriends, loadFriends } from '@/lib/chat/friends';
import { startLive, stopLive, useLive } from '@/lib/chat/live';
import { loadMine, useMine } from '@/lib/chat/me';
import { backToParty, joinParty, keptParty, leaveParty, partyChat, partyRoute, setPartyNavigator, useParty } from '@/lib/chat/party';
import { clearPhone, lendColour, renewPush, ringTest, showTalk, tellPhone } from '@/lib/chat/push';
import { accentHex, useAppearance } from '@/lib/appearance';
import { inAndroidApp } from '@/lib/installApp';
import CallScreen from './CallScreen';
import { forgetMessages } from './Chat';
import { forgetChats, lastLine, loadChats } from './Chats';
import WorkShare from './WorkShare';
import { say, useText } from './ui';
import './chat.css';

/** Kept beside every page for members of the chat: the live line, calls, watching together and a word about new messages. */
export default function ChatHost({ userId }) {
  const L = useText();
  const me = useMine();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const joined = !!me && me.user_id === userId;
  useEffect(() => { loadMine(userId).catch(() => {}); return () => { leaveParty(); stopLive(); forgetMessages(); forgetChats(); forgetFriends(); forgetDrafts(); }; }, [userId]);
  useEffect(() => {
    if (!joined) return undefined;
    startLive(userId);
    renewPush(userId);
    tellWorker();
    const off = listenForCalls(userId);
    const friends = () => loadFriends(userId).catch(() => {});
    friends();
    return () => { off(); stopLive(); };
  }, [joined, userId]);
  useLive('resync', () => { loadFriends(userId).catch(() => {}); });

  const tell = useCallback((e) => say(errorText(e, L.lang)), [L.lang]);
  // A call's notification was pressed.
  useEffect(() => {
    const q = new URLSearchParams(search);
    if (!joined || !onChat() || !(q.get('call') || q.has('answer'))) return;
    navigate(pathname, { replace: true }); // a refresh must not answer again
    openCall(q.get('call'), q.has('answer'), q.has('say')).catch(tell);
  }, [joined, pathname, search]);

  // An app too old for full-screen calls was sent here to get the new one.
  useEffect(() => {
    if (!onChat() || !new URLSearchParams(search).has('get-app')) return;
    navigate(pathname, { replace: true });
    window.dispatchEvent(new CustomEvent('zord-open-install'));
  }, [pathname, search]);

  // The same while this page is already open: it goes there itself, so nothing here is lost to a reload.
  useEffect(() => {
    if (!joined || !('serviceWorker' in navigator)) return undefined;
    const go = ({ data, ports }) => {
      if (data?.type === 'zord-hangup') { hangUp(); return; }
      if (data?.type !== 'zord-go' || !/^\/chat([/?]|$)/.test(data.path)) return;
      ports[0]?.postMessage(true);
      const q = new URL(data.path, window.location.origin).searchParams;
      if (q.get('call')) openCall(q.get('call'), q.has('answer'), q.has('say')).catch(tell); else navigate(data.path);
    };
    navigator.serviceWorker.addEventListener('message', go);
    return () => navigator.serviceWorker.removeEventListener('message', go);
  }, [joined, navigate, tell]);

  // A trial call, from the chat settings or by its name in the browser's console: the whole of a call without another person.
  const unheard = useRef('');
  useEffect(() => {
    if (!joined) return undefined;
    const trial = async (kind) => {
      const id = testCall(kind === 'video' ? 'video' : 'audio');
      if (id && !await ringTest(id, L)) unheard.current = id;
      return id;
    };
    const w = /** @type {any} */ (window);
    w.triggerTestCall = trial;
    return () => { delete w.triggerTestCall; };
  }, [joined, L.lang]);

  // Opening a chat takes its notification off the phone.
  useEffect(() => { const id = pathname.split('/').find(isChatId); if (joined && onChat() && id) clearPhone(`chat-${id}`); }, [joined, pathname]);

  /* watching together */
  useEffect(() => { setPartyNavigator(navigate); }, [navigate]);
  useEffect(() => { partyRoute(pathname); }, [pathname]);
  useEffect(() => {
    const [, kind, work, ep] = pathname.split('/');
    if (kind !== 'watch') return;
    const asked = new URLSearchParams(search).get('party');
    if (asked && me === null) { say(L('أنشئ اسمك في المحادثات أولا', 'Pick your chat name first')); navigate(at()); return; }
    if (!joined) return;
    if (asked) window.history.replaceState(window.history.state, '', pathname); // leaving must not bring it back
    const chat = isChatId(asked) ? asked : keptParty();
    if (chat && partyChat() !== chat) joinParty(chat, me, { work: decodeURIComponent(work || ''), ep: Number(ep) || 1 }).catch(tell);
  }, [joined, me === null, pathname, search]);

  // «Call back» on a missed call's notification.
  useEffect(() => {
    const kind = new URLSearchParams(search).get('start'); const id = pathname.split('/').find(isChatId);
    if (!joined || !onChat() || !id || !['audio', 'video'].includes(kind)) return;
    navigate(pathname, { replace: true });
    loadChats().then((all) => { const chat = all?.find((k) => k.id === id); return chat && !chat.other.members ? startCall(id, chat.other, kind) : null; }).catch(tell);
  }, [joined, pathname, search]);

  // The Android app shows the running call among the phone's notifications, as phones do.
  const call = useCall();
  const { phase } = call;
  useEffect(() => { // said once the screen is clear again
    if (!call.test || phase !== 'over' || unheard.current !== call.id) return;
    unheard.current = '';
    say(L('الإشعارات غير مسموحة هنا، فظهرت شاشة المكالمة وحدها', 'Notifications are not allowed here, so only the call screen appeared'));
  }, [phase]);
  const look = useAppearance();
  const accent = accentHex(look);
  useEffect(() => { if (joined && inAndroidApp()) lendColour(accent); }, [joined, accent]);
  useEffect(() => {
    if (phase !== 'live' || !inAndroidApp()) return undefined;
    const show = () => showTalk(call, L);
    show();
    const again = setInterval(show, 45000); // the app drops it when the page is gone and no longer says so
    return () => { clearInterval(again); clearPhone(`talk-${call.id}`); };
  }, [phase, call.id]);

  // The call's window opens over the page, which a full screen player would hide.
  useEffect(() => { if (phase === 'ringing' && document.fullscreenElement) document.exitFullscreen?.()?.catch?.(() => {}); }, [phase]);

  useLive('alert', async (a) => {
    loadFriends(userId).catch(() => {});
    if (onChat() || document.visibilityState !== 'visible' || !['request', 'accepted'].includes(a?.type)) return;
    const open = () => navigate(at('/people'));
    const title = L('الأصدقاء', 'Friends'); const body = a.type === 'request' ? L('شخص يريد إضافتك', 'Someone wants to add you') : L('قُبل طلب إضافتك', 'Your request was accepted');
    if (await tellPhone({ title, body, tag: 'chat-friends', path: at('/people') })) return;
    toast({ title, description: body, action: <ToastAction altText={L('فتح', 'Open')} onClick={open}>{L('فتح', 'Open')}</ToastAction> });
  });
  useLive('message', async (m) => {
    if (m.sender_id === userId || m.kind === 'call') return;
    if (document.visibilityState !== 'visible') return; // the server's push speaks then
    const reading = () => pathname === at() || pathname === at(`/${m.chat_id}`);
    if (pathname === at(`/${m.chat_id}`) && !isQuiet(m.chat_id)) messageSound(true);
    if (reading()) return;
    const all = await loadChats().catch(() => null);
    const chat = all?.find((c) => c.id === m.chat_id);
    if (!chat || chat.blocked) return;
    if (reading() || isQuiet(chat.id)) return;
    messageSound(false);
    const open = () => navigate(at(`/${chat.id}`));
    const body = lastLine(chat.last?.id === m.id ? chat.last : m, false, L);
    if (await tellPhone({ title: chat.other.display_name, body, tag: `chat-${chat.id}`, path: at(`/${chat.id}`), icon: chat.other.avatar_url })) return;
    if (onChat()) return; // the list beside it already shows it
    toast({ title: chat.other.display_name, description: body, action: <ToastAction altText={L('فتح المحادثة', 'Open chat')} onClick={open}>{L('فتح', 'Open')}</ToastAction> });
  });
  return joined ? <><CallScreen /><WorkShare /><BackToWatching here={pathname} /></> : null;
}

/** The others are still watching while I look at something else. */
function BackToWatching({ here }) {
  const L = useText();
  const party = useParty();
  if (!party.on || !party.away || here === at(`/${party.chat}`)) return null;
  return (
    <div data-zord-busy dir={L.dir} className="fixed inset-x-3 z-[70] mx-auto flex max-w-[400px] items-center gap-2 rounded-full bg-primary py-1 pe-1 ps-4 font-cairo text-primary-foreground shadow-2xl" style={{ bottom: 'calc(var(--safe-bottom) + 84px)' }}>
      <button type="button" onClick={backToParty} className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 text-start text-[14px] font-black"><MonitorPlay size={19} className="shrink-0" /><span className="truncate">{L('العودة إلى المشاهدة معا', 'Back to watching together')}</span></button>
      <button type="button" onClick={leaveParty} aria-label={L('مغادرة المشاهدة', 'Leave')} className="grid h-11 w-11 shrink-0 place-items-center rounded-full"><X size={19} /></button>
    </div>
  );
}
