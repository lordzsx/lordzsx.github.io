import { useEffect } from 'react';
import { STANDALONE, at, onSocial } from '@/lib/social/base';
import { useLocation, useNavigate } from 'react-router-dom';
import { ToastAction } from '@/components/ui/toast';
import { toast } from '@/components/ui/use-toast';
import { startLive, stopLive, useLive } from '@/lib/social/live';
import { listenForCalls, openCall } from '@/lib/social/call';
import { loadMine, useMine } from '@/lib/social/me';
import { renewPush } from '@/lib/social/push';
import { forgetChats, lastLine, loadChats } from './Chats';
import { forgetMessages } from './Chat';
import { forgetPosts } from './Posts';
import { forgetStories } from './Stories';
import { forgetSaves } from '@/lib/social/saves';
import CallScreen from './CallScreen';
import WorkShare from './WorkShare';
import { errorText } from '@/lib/social/format';
import { say, useText } from './ui';
import './social.css';

/** Kept beside every page for members who joined: the live line, calls and a word about new messages. */
export default function SocialHost({ userId }) {
  const L = useText();
  const me = useMine();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const joined = !!me && me.user_id === userId;
  useEffect(() => { loadMine(userId).catch(() => {}); return () => { stopLive(); forgetMessages(); forgetChats(); forgetPosts(); forgetStories(); forgetSaves(); }; }, [userId]);
  useEffect(() => {
    if (!joined) return undefined;
    startLive(userId);
    renewPush();
    const off = listenForCalls(userId);
    return () => { off(); stopLive(); };
  }, [joined, userId]);
  useEffect(() => {
    const q = new URLSearchParams(search);
    if (!joined || !onSocial() || !(q.get('call') || q.has('answer'))) return;
    navigate(pathname, { replace: true }); // a refresh must not answer again
    openCall(q.get('call'), q.has('answer')).catch((e) => say(errorText(e, L.lang)));
  }, [joined, pathname, search]);
  useLive('message', async (m) => {
    if (m.sender_id === userId || m.kind === 'call' || onSocial()) return;
    const chat = (await loadChats().catch(() => [])).find((c) => c.id === m.chat_id);
    if (!chat) return;
    const open = () => navigate(at(`/chat/${chat.id}`));
    toast({ title: chat.other.display_name, description: lastLine(m, false, L), action: <ToastAction altText={L('فتح المحادثة', 'Open chat')} onClick={open}>{L('فتح', 'Open')}</ToastAction> });
  });
  return joined ? <><CallScreen />{!STANDALONE && <WorkShare />}</> : null;
}
