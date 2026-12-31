import { Link2, Share2 } from 'lucide-react';
import { copyText } from '@/lib/clipboard';
import { plain, say, useText } from './ui';

/** My own link: whoever opens it can add me at once. */
export default function ShareLink({ link, name }) {
  const L = useText();
  const copy = () => copyText(link).then((ok) => say(ok ? L('نُسخ الرابط', 'Link copied') : L('تعذر النسخ', 'Could not copy')));
  const share = () => navigator.share({ title: 'My Zord', text: L(`${name} على My Zord`, `${name} on My Zord`), url: link }).catch(() => {});
  return (
    <section className="rounded-2xl bg-ink/[0.05] p-4">
      <h2 className="text-[15px] font-black">{L('ادعُ أصدقاءك', 'Invite your friends')}</h2>
      <p className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">{L('أرسل رابطك، ومن يفتحه يضيفك بضغطة.', 'Send your link. Whoever opens it can add you with one press.')}</p>
      <div className="mt-3 flex gap-2">
        <button type="button" className={`${plain} flex-1`} onClick={copy}><Link2 size={17} />{L('نسخ الرابط', 'Copy link')}</button>
        {typeof navigator.share === 'function' && <button type="button" className={`${plain} flex-1`} onClick={share}><Share2 size={17} />{L('مشاركة', 'Share')}</button>}
      </div>
    </section>
  );
}
