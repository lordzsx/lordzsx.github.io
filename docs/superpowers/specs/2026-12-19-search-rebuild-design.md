# Search/Discover/Filter rebuild — design

## Intent & why

Current pain (user's own words): "محدودية الفلاتر، تجربة استخدام سيئة،
والبحث غير دقيق وفيه أخطاء" (limited filters, poor UX, inaccurate/buggy
search) — plus a structural gap found this session: a work with no
MyAnimeList page (e.g. "Magic Emperor" / "Mo Huang Da Guanjia") cannot be
found, searched, or shown a correct detail page at all, because every
search path (GlobalSearch, Discover, Kitsu search, MangaDex recent-chapters
feed) filters out or requires a `mal_id`.

User's explicit decision this session: treat the no-MAL-page gap as part of
this rebuild, not a deferred edge case — go with a **full internal work
identity, independent of MAL id** ("حل شامل — معرّف عمل داخلي مستقل عن
MAL"), accepting the larger scope and migration risk that comes with it.

## Goals

- One unified search implementation used everywhere (Discover, GlobalSearch,
  series pages) instead of per-page logic.
- Case-insensitive, partial-match, spacing/punctuation-tolerant search.
- A work can be found and shown a correct, full detail page even with no
  MAL id — backed by AniList id and/or MangaDex id alone.
- Expanded, consistent filters across anime/manga discovery.
- Fix the known "search sometimes falsely shows no results" bug.
- Existing libraries, URLs, notifications, and franchise grouping for the
  ~100% of works that DO have a MAL id keep working with zero data
  migration.

## Non-goals (this project)

- Not re-doing the playback engine, manga reader, or notification pipeline
  (separate, already-stable systems) beyond the minimal id-plumbing they
  need to accept a non-MAL work.
- Not moving the Supabase schema's existing `malId`-keyed rows to a new
  primary key. (See Approaches — this is exactly what makes "full, zero
  regression" feasible.)

## Anti-goals (would make this a failure even if it technically works)

- Breaking any existing shared/bookmarked `/discover/:type/:id` URL.
- Losing or duplicating library items for the ~100% of works that already
  have a MAL id.
- A rebuild so big it can't ship incrementally — this must land in stages
  the user can see and react to, not one giant flip.

## Constraints (confirmed from the codebase this session)

- Routing: detail pages are `/discover/:type/:id` where `:id` is read as a
  MAL id directly (`AnimeDetail.jsx` does `malId={String(id)}` throughout).
- Storage: library rows (Supabase tables `UserLibrary`/`UserFavorite`/
  `WatchHistory`, via the `base44.entities.*` compatibility wrapper in
  `src/api/base44Client.js`) are keyed by `malId` as a plain string field.
  Franchise grouping (`franchiseId`), notifications, and "continue
  watching/reading" are all keyed off the same `malId`.
- Three independent catalog sources are already wired with MAL-id filtering
  baked in: Jikan/AniList search (`anilist.js`, `anilistWork.js`), Kitsu
  search (`kitsu.js`, requires a MAL cross-reference), and MangaDex's
  "recent chapters" feed (requires `links.mal`).
- Jikan's REST API (`api.jikan.moe`) has been down all session (confirmed
  live outage, not a proxy/permission issue); AniList's GraphQL endpoint
  (`graphql.anilist.co`) and the MAL *website* (not its API) are both
  reachable via direct `curl`. Any new unified search should not have a
  hard dependency on Jikan being up.

## Approaches considered

**A — Patch the existing MAL-id architecture in place.**
Unify the three search call-sites behind one function, improve fuzzy
matching, expand filters, fix the false-"no results" bug. Fast, low risk.
Rejected: user explicitly chose not to leave the no-MAL-page gap
unresolved.

**B — Replace `malId` as the storage/routing primary key everywhere.**
Migrate every Supabase row and every stored id reference to a new
canonical id. Solves the gap "purely," but means a real data migration
across every existing user's live library, a breaking URL scheme, and
touches notifications/franchise/continue-watching simultaneously. Rejected
as disproportionate risk for the benefit — the ~100% of works that already
work fine would all be put at migration risk to fix the ~rare no-MAL-page
case.

**C — Additive canonical work id, chosen approach.**
Introduce one new lookup layer: a `workId` that is MAL id when one exists
(`mal:<id>`, matching everything already in production unchanged) or an
AniList-id/MangaDex-id–based id when it doesn't (`al:<id>` /
`md:<id>`). All search surfaces return and route on `workId` instead of
raw `mal_id`. Existing storage rows, URLs, and every malId-keyed feature
keep working untouched (their `workId` is simply derived from their
existing `malId`); only the detail-page resolver and library-add path gain
a branch for the non-MAL case. Ships in stages:
  1. `workId` helper + one shared `searchCatalog()` replacing the three
     separate search implementations (fixes the false-no-results bug and
     unifies matching rules as a side effect).
  2. Route/detail-page support for `al:`/`md:` ids (read-only detail page:
     cover, synopsis, chapters/episodes list — same as a MAL work gets
     today, just sourced from AniList/MangaDex directly).
  3. Library-add + notifications support for non-MAL works (the smaller,
     final piece, once 1–2 are shipped and verified).
  4. Expanded filter set + UX pass on Discover, now that search is unified.

## Decided

- Approach C (additive canonical work id). User approved going with the
  full/no-MAL-gap goal; this plan is how that's reached without a
  disruptive migration.
- Ship in the four stages above, each independently built/tested/shipped
  (matching this project's existing release workflow — lint, build,
  11-route smoke test, version bump, commit, push, live-verify), not as
  one release.

## What's left to the builder

- Exact `workId` string format and the shared `searchCatalog()` function
  signature/return shape.
- Whether stage 2's non-MAL detail page reuses `AnimeDetail.jsx` with a
  conditional data source, or is a separate lighter component — pick
  whichever keeps the existing MAL path completely unchanged.
- Specific new filters to add in stage 4 (beyond what's already in
  `Discover.jsx`): left open until stages 1–3 are live and the user can
  react to what's still missing.
