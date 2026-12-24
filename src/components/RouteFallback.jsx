import { useLocation } from 'react-router-dom';
import { pageKeyFor } from '@/lib/routeMatch';
import { GridSkeleton } from './media/ListStates';
import WorkPageSkeleton from './work/WorkPageSkeleton';

const WORK = new Set(['AnimeDetail', 'ExternalWorkDetail', 'MovieDetail']);
const ROWS = new Set(['Settings', 'NotificationSettings', 'History', 'ActivityLog', 'AccountHub', 'Social', 'Admin', 'About', 'TranslateTeam', 'NewsArticle']);

/** Page-shaped placeholder shown inside the app shell while a page's code downloads. */
export default function RouteFallback() {
  const page = pageKeyFor(useLocation().pathname);
  if (WORK.has(page)) return <WorkPageSkeleton />;
  return (
    <div data-route-fallback role="status" aria-busy="true" className="page-x pt-4">
      <div className="mb-4 h-9 w-40 rounded-xl shimmer" />
      {ROWS.has(page)
        ? <div className="space-y-2.5">{Array.from({ length: 8 }, (_, i) => <div key={i} className="h-16 rounded-xl shimmer" />)}</div>
        : <GridSkeleton />}
    </div>
  );
}
