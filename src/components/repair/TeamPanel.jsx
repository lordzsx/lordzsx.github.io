import { Link } from 'react-router-dom';
import { Shield, Sparkles } from 'lucide-react';
import BottomSheet from '@/components/ui/BottomSheet';
import { useLang } from '@/lib/i18n';
import { TeamChat, useAgentTeam } from './AgentTeam';

function Room({ onNova, onClose }) {
  const { lang } = useLang();
  const team = useAgentTeam();
  const link = 'inline-flex h-10 items-center gap-1.5 rounded-xl bg-white/[0.06] px-3.5 text-[12.5px] font-bold text-white/85 active:bg-white/[0.12]';
  return (
    <>
      <div className="flex shrink-0 gap-2 border-b border-white/[0.08] px-4 pb-3">
        <button type="button" onClick={onNova} className={link}><Sparkles size={15} />{lang === 'en' ? 'Ask Nova' : 'اسأل نوفا'}</button>
        <Link to="/admin" onClick={onClose} className={link}><Shield size={15} />{lang === 'en' ? 'Admin page' : 'لوحة الإدارة'}</Link>
      </div>
      <TeamChat team={team} className="flex-1" />
    </>
  );
}

/** For site managers, the header's assistant button opens the team itself. */
export default function TeamPanel({ open, onClose, onNova }) {
  const { lang } = useLang();
  return (
    <BottomSheet open={open} onClose={onClose} tall title={lang === 'en' ? 'Your site team' : 'فريق الموقع'}>
      <Room onNova={onNova} onClose={onClose} />
    </BottomSheet>
  );
}
