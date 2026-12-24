import { useEffect, useState } from 'react';
import { PenLine, Share2 } from 'lucide-react';
import * as api from '@/lib/social/api';
import { announce } from '@/lib/social/live';
import { onShareWork } from '@/lib/social/share';
import { ShareSheet } from './People';
import WorkCard from './WorkCard';
import { plain, say, useText, useTry } from './ui';

/** A work page's share button: to a chat, to my posts, or out of the site. */
export default function WorkShare() {
  const L = useText();
  const [ask, setAsk] = useState(null);
  const [run, busy] = useTry();
  useEffect(() => onShareWork(setAsk), []);
  const close = () => setAsk(null);
  const post = () => run(async () => {
    const row = { id: crypto.randomUUID(), kind: 'post', body: '', media: [], work: ask.work };
    await api.addPost(row); announce('posted', row); close(); say(L('نُشر في منشوراتك', 'Added to your posts'));
  });
  return (
    <ShareSheet work={ask?.work} onClose={close}>
      {ask && <WorkCard work={ask.work} large />}
      <div className="grid grid-cols-2 gap-2 pb-4 pt-3">
        <button type="button" disabled={busy} className={plain} onClick={post}><PenLine size={16} />{L('نشر في منشوراتي', 'Add to my posts')}</button>
        <button type="button" className={plain} onClick={() => { const { outside } = ask; close(); outside(); }}><Share2 size={16} />{L('خارج الموقع', 'Outside the site')}</button>
      </div>
    </ShareSheet>
  );
}
