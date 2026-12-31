import { useEffect, useState } from 'react';
import { Share2 } from 'lucide-react';
import * as api from '@/lib/chat/api';
import { onShareWork } from '@/lib/share';
import PickChat from './PickChat';
import WorkCard from './WorkCard';
import { plain, useText } from './ui';

/** A work page's share button: to a chat, or out of the site. */
export default function WorkShare() {
  const L = useText();
  const [ask, setAsk] = useState(null);
  useEffect(() => onShareWork(setAsk), []);
  const close = () => setAsk(null);
  return (
    <PickChat open={!!ask} onClose={close} title={L('إرسال إلى', 'Send to')} act={L('إرسال', 'Send')} done={L('أُرسل', 'Sent')}
      onPick={(c) => api.send({ id: crypto.randomUUID(), chat_id: c.id, kind: 'work', media: ask.work })}>
      {ask && <div className="space-y-3 pb-3"><WorkCard work={ask.work} large /><button type="button" className={`${plain} w-full`} onClick={() => { const { outside } = ask; close(); outside?.(); }}><Share2 size={16} />{L('مشاركة خارج الموقع', 'Share outside the site')}</button></div>}
    </PickChat>
  );
}
