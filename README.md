# My Zord — source

React + Vite + Tailwind. Data from AniList, accounts and library on Supabase.

```
npm install
npm run dev      # local preview
npm run build    # builds into dist/ (copy dist/ to the main branch to publish)
```

`.env` holds the Supabase URL and the public (anon) key. Those are safe to
publish: the database is protected by row-level security.
