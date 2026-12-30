import { ExternalLink } from 'lucide-react';
import ReportProblem from '../work/ReportProblem';
import { useLang } from '../../lib/i18n';

/** Under a playback error: where the work streams officially, and the report button. */
export default function PlaybackHelp({ id, title, number = null, links = [] }) {
  const { t } = useLang();
  const seen = new Set();
  const official = links.filter((link) => link?.url && !seen.has(link.site) && seen.add(link.site)).slice(0, 3);
  return (
    <div className="mt-3 flex flex-col items-center gap-1.5">
      {official.length > 0 && (
        <>
          <p className="text-[12px] text-white/60">{t('videoPlayer.watchLicensed')}</p>
          <div className="flex flex-wrap justify-center gap-1.5">
            {official.map((link) => (
              <a key={link.id || link.url} href={link.url} target="_blank" rel="noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white/10 px-3 text-[12px] font-bold text-white hover:bg-white/15">
                <ExternalLink size={13} className="text-primary" /> <bdi>{link.label || link.site}</bdi>
              </a>
            ))}
          </div>
        </>
      )}
      {id && <ReportProblem type="anime" id={id} title={title} number={number} sheetLayer="z-[190]" />}
    </div>
  );
}
