import { useLocation } from 'react-router-dom';
import { pageKeyFor } from '@/lib/routeMatch';
import { pageFamily } from '@/lib/pageMotion';
import { GridSkeleton } from './media/ListStates';
import LogoLoader from './LogoLoader';
import WorkPageSkeleton from './work/WorkPageSkeleton';

const ROWS = new Set(['History', 'ActivityLog']);
const Block = ({ className = '' }) => <div className={`shimmer ${className}`} />;
const Head = () => <Block className="mb-5 h-9 w-40 rounded-xl" />;
const Rows = ({ count = 8 }) => (
  <div className="space-y-2.5">
    {Array.from({ length: count }, (_, i) => (
      <div key={i} className="flex h-16 items-center gap-3 rounded-xl border border-white/5 px-3">
        <Block className="h-10 w-10 shrink-0 rounded-lg" />
        <div className="flex-1"><Block className={`h-3 rounded ${i % 2 ? 'w-2/5' : 'w-3/5'}`} /><Block className="mt-2 h-2.5 w-1/4 rounded" /></div>
      </div>
    ))}
  </div>
);

function shapeOf(family, page) {
  if (family === 'search') return <><Block className="mb-4 h-12 rounded-2xl" /><Rows /></>;
  if (family === 'panel') {
    return (
      <>
        <div className="mb-6 flex items-center gap-4"><Block className="h-16 w-16 shrink-0 rounded-full" /><div className="flex-1"><Block className="h-4 w-1/3 rounded" /><Block className="mt-2.5 h-3 w-1/2 rounded" /></div></div>
        <Rows count={7} />
      </>
    );
  }
  if (page === 'NewsArticle') {
    return (
      <div className="mx-auto max-w-3xl">
        <Block className="aspect-video w-full rounded-2xl" />
        <Block className="mt-5 h-6 w-11/12 rounded" /><Block className="mt-2.5 h-6 w-3/5 rounded" />
        <div className="mt-6 space-y-3">{['w-full', 'w-[95%]', 'w-[98%]', 'w-4/5', 'w-full', 'w-3/5'].map((w, i) => <Block key={i} className={`h-3.5 rounded ${w}`} />)}</div>
      </div>
    );
  }
  if (family === 'paper') {
    return (
      <>
        <Head />
        <Block className="aspect-[16/9] w-full rounded-2xl lg:aspect-[3/1]" />
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <Block key={i} className="h-28 rounded-2xl" />)}</div>
      </>
    );
  }
  if (family === 'chat' || ROWS.has(page)) return <><Head /><Rows /></>;
  return <><Head /><GridSkeleton /></>;
}

/** Page-shaped placeholder shown inside the app shell while a page's code downloads. */
export default function RouteFallback() {
  const { pathname } = useLocation();
  const family = pageFamily(pathname);
  if (family === 'work') return <WorkPageSkeleton />;
  // The player, the reader and the recap own the whole screen: the logo waits in the middle of it.
  if (family === 'screen' || family === 'book' || family === 'stage') return <div data-route-fallback><LogoLoader size={150} /></div>;
  return (
    <div data-route-fallback role="status" aria-busy="true" className="page-x pt-4">
      {shapeOf(family, pageKeyFor(pathname))}
    </div>
  );
}
