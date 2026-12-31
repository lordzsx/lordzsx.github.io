/**
 * The top of every main page: a large title, one quiet line under it, its
 * actions at the far end, then whatever controls the page needs. Computers put
 * all of it on one line: title, controls (`children`), `filter`, `side`.
 */
export default function PageHead({ title, note = null, side = null, filter = null, children = null, className = '' }) {
  return (
    <header className={`page-head ${children || filter ? 'has-tools' : ''} ${className}`}>
      <div className="page-head-row">
        <div className="page-name">
          <h1 className="page-title">{title}</h1>
          {note ? <p className="page-note">{note}</p> : null}
        </div>
        {side ? <div className="page-side">{side}</div> : null}
      </div>
      {children ? <div className="page-tools">{children}</div> : null}
      {filter ? <div className="page-filter">{filter}</div> : null}
    </header>
  );
}
