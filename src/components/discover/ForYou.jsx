import { useNavigate } from 'react-router-dom';
import WorkPoster from '@/components/media/WorkPoster';
import SectionHeader from '@/components/media/SectionHeader';
import HScrollRow, { ROW_ITEM } from '@/components/media/HScrollRow';
import { RowSkeleton, ListError } from '@/components/media/ListStates';
import DiscoverSection from '@/components/discover/DiscoverSection';
import { useSuggestions } from '@/hooks/useSuggestions';
import { useLang } from '@/lib/i18n';

/** A suggested work, and under it why it was suggested. */
export function Suggestion({ entry, index }) {
  const { t } = useLang();
  const { item, section, reason } = entry;
  return (
    <div>
      <WorkPoster item={item} section={section} index={index} context="browse" />
      <p className="mt-1.5 line-clamp-2 px-0.5 text-[11.5px] leading-[1.6] text-muted-foreground">
        {t(`forYou.${reason.kind}`)} <bdi className="font-bold text-foreground/85">{reason.title}</bdi>{reason.score ? <> <b className="tabular-nums text-primary">{reason.score}</b></> : null}
      </p>
    </div>
  );
}

/** «مُقترح لك» on Home. Before there is any taste to go by, it says so and shows well-known works. */
export default function ForYou() {
  const { t, dir } = useLang();
  const navigate = useNavigate();
  const { list, state, retry } = useSuggestions();
  if (state === 'empty') return <DiscoverSection mode="recommended" title={t('forYou.startTitle')} subtitle={t('forYou.startNote')} type="anime" fetchOpts={undefined} />;
  if (state === 'ok' && !list.length) return null;
  return (
    <section className="mb-6" dir={dir}>
      <SectionHeader title={t('home.section.recommended')} subtitle={t('forYou.note')} viewAllLabel={undefined} onViewAll={() => navigate('/discover/section/recommended')} />
      {state === 'loading' && !list.length ? <RowSkeleton /> : state === 'error' ? <ListError message={undefined} onRetry={retry} retryId="for-you:row" /> : (
        <HScrollRow>
          {list.slice(0, 14).map((entry, i) => <div key={`${entry.section}:${entry.item.mal_id}`} className={ROW_ITEM}><Suggestion entry={entry} index={i} /></div>)}
        </HScrollRow>
      )}
    </section>
  );
}
