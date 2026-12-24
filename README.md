# My Zord

My Zord is a React app for tracking anime and manga. GitHub Pages serves the
built static app from the repository root on `main`.

## Local development

```sh
npm install
npm run dev
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env.local` when
building locally. The Supabase anon key is a public client key; never put a
service-role key in the frontend.

## Build and publish

```sh
npm run build
```

The build compiles `src/main.jsx`, then updates the root HTML, fallback page,
version file, and generated assets used by GitHub Pages. Commit and push those
generated files together with the source changes to `main` to publish them.
Edit `index.source.html` for the HTML shell; `index.html` and `404.html` are
generated build output.

## Site repair team

Admins (`admin`, `super_admin`, `owner`) talk to the team in the repair center
or on the admin page. Uncaught code errors from any visitor also become jobs.

The admin page is built around the team. The lead can read site numbers,
accounts (addresses are masked), access requests and the admin log, and it can
prepare admin actions such as changing a role or posting an announcement. It
never runs them: each one waits in `agent_actions` until an admin confirms its
card, and the server checks that admin's rank again at that moment. Moderators
see only the read-only sections they were granted. Everyone else gets the 404
page. The rules live in `src/lib/adminAccess.js` and, for the database, in
`supabase/migrations/20261224040000_admin_agents.sql`.

- `supabase/functions/site-agents`: chat, permissions and the job queue.
- `.github/workflows/site-agents.yml`: one job per run, up to three runs side
  by side. `think` writes and reviews, `check` builds and tests the change
  without secrets, `publish` commits it to `main`. A reviewed change that meets
  a newer release is moved onto it without asking the AI again.
- `.github/workflows/site-watch.yml`: the daily inspection of the live site, one
  test team per section, without AI. Its supervisor queues what can be fixed.
- `supabase/functions/site-agents/workspace.ts`: skills, private files, pictures
  and connectors (remote MCP servers, read-only unless an admin says otherwise).
  Each team always starts with the skills of its own section (`agent_skills.agents`),
  the lead adds those that fit the meaning of a request, and a specialist opens
  more by itself with `open_skill`. Imported skills arrive switched off. Connector keys stay in `app_secrets`.
- `.github/agents/guard.mjs`: which files may change and what must wait for an
  admin. The team cannot change these files itself.

The workflow proves its identity with GitHub OIDC, so no Supabase key is stored
in the repository. The optional `github_actions_token` row in `app_secrets`
(fine-grained, this repository only, Actions: read and write) starts a job at
once; without it the schedule picks jobs up.
