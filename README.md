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
