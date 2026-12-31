# Zord — what an agent must know before touching this repository

Owner: `lordzsx`. Arabic-first anime/manga site, English second.

## What this is

- Vite + React in `src/`, backend on Supabase (project `pamtctbuenukkoratfch`).
- Published by GitHub Pages from the repository root, not from `dist/`.
- The manager chat is called **Orion**. It is the only way the owner talks to an agent.

## Before any change

- Read the code first. Do not change `.github/workflows/` or `.github/agents/`
  unless the request is about them.
- `npm ci --no-audit --no-fund --ignore-scripts`
- `npm run lint` — must stay clean.
- `npm run typecheck` — the repo already carries ~630 errors in old pages.
  Never add a new one; do not "fix" the old ones unasked.
- `npm test` — all must pass.
- `npm run build` — needs `.env.production.local` with the production Supabase
  URL and anon key (see `.github/workflows/site-agents.yml` for both values).
  The build runs `scripts/publish-pages.mjs`, which copies `dist/` to the root.
  Those generated files (`assets/`, `index.html`, `404.html`, `version.json`,
  `.nojekyll`) are committed with the change: that is how this site publishes.
- Never delete recent hashed files in `assets/`: a tab already open may still
  import them. On 2026-12-30 the owner approved removing files that only builds
  older than two days used, because GitHub Pages stops at 1 GB. Ask again
  before another clean-up.

## Who may do what

- Ranks: `owner` 4, `super_admin` 3, `admin` 2, `moderator` 1, `user` 0.
- `rank >= admin` and not suspended = manager (`src/lib/adminAccess.js`,
  `is_site_manager` in the database). Managers see Orion and the admin page.
  Everyone else sees Nova only.
- The rule is enforced in the database and in the edge function, never only in
  the browser.

## Orion

- Panel: `src/components/orion/OrionPanel.jsx`. Client: `src/lib/orion.js`.
- Server: `supabase/functions/orion/index.ts`, **deployed under the name
  `Orion`** (capital O — Supabase keeps the case; the client must match).
- A message becomes an issue titled `Orion · <first words>`. Text the app
  wrote ends with `<!-- orion:ask -->`; a comment without that marker is the
  agent's answer. Answers are read back from the issue comments.
- The GitHub token used is `app_secrets.github_actions_token` and needs
  **issues: write** on this repository.

## Decisions the owner has made — do not undo them

- Switching the language changes the words only. The layout keeps its Arabic
  order in both languages, so buttons never move (`dirFor` returns `rtl`).
- The app never asks for notification permission on arrival. Ask from a button
  the user pressed.
- The burger list no longer offers Translation team, Latest update or Repair.
- The owner prefers short, plain explanations. Avoid jargon in anything he
  reads.

- The app's description is short and plain, and lives in `src/lib/brand.js`
  only. Each release that adds a feature must review the About text there and
  set `ABOUT_REVIEWED` (a test checks it). The owner asked for this.

## Known state

- The old site-team panel (`src/components/repair/TeamPanel.jsx`) is no longer
  opened from the header but its files are still here.
- Public repository: issue text written through Orion is visible to anyone.

## Comix metadata (src/lib/comix.js)

comix.st renders its catalog in the browser, so a plain fetch returns an empty
shell. Pages are read through `https://r.jina.ai/` with no `x-respond-with`
header: the rendered markdown is what gets parsed. Card shapes vary — a search
with a single result has no cover line above the title — so cards are located by
their `### [Title](url)` line and the cover is attached only when present.
`latestChapterNumber` (chapterCount.js) takes the highest of AniList,
MangaUpdates, MangaDex and Comix; the device cache is 30 minutes.
