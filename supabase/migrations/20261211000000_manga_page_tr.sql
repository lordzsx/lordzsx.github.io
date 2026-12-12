-- Smart manga page translation cache (see functions/translate-page).
-- One row per (page, language); the edge function uses the service role, so RLS
-- stays on with no public policy: the image bytes and Gemini prompt never leave
-- the server, and the browser only ever talks to the function.
create table if not exists public.manga_page_tr (
  hash       text        not null,
  lang       text        not null check (lang in ('ar', 'en')),
  url        text        not null,
  bubbles    jsonb       not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  primary key (hash, lang)
);

alter table public.manga_page_tr enable row level security;

create index if not exists manga_page_tr_created_idx on public.manga_page_tr (created_at);
