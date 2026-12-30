/**
 * The top of every main page: a large title, one quiet line under it, its
 * actions at the far end, then whatever controls the page needs.
 */
export default function PageHead({ title, note = null, side = null, children = null, className = '' }) {
  return (
    <header className={`page-head ${className}`}>
      <div className="page-head-row">
        <div className="min-w-0">
          <h1 className="page-title">{title}</h1>
          {note ? <p className="page-note">{note}</p> : null}
        </div>
        {side ? <div className="page-side">{side}</div> : null}
      </div>
      {children}
    </header>
  );
}
