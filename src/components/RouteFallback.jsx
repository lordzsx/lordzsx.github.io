/** Page-shaped placeholder shown inside the app shell while a page's code downloads. */
export default function RouteFallback() {
  return (
    <div data-route-fallback role="status" aria-busy="true" className="page-x pt-4">
      <div className="mb-4 h-9 w-40 rounded-xl shimmer" />
      <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
        {Array.from({ length: 12 }, (_, i) => <div key={i} className="aspect-[2/3] rounded-xl shimmer" />)}
      </div>
    </div>
  );
}
