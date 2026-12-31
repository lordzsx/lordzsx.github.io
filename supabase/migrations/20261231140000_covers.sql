-- Every cover a work has had, and which one is the newest. Only adds: nothing
-- existing is changed. The covers function writes both tables.
create table if not exists public.cover_works (
  work_key text primary key,              -- "anime:52991", "manga:al:123", "manga:md:<uuid>"
  titles text[] not null default '{}',
  al_id bigint,
  md_id text,
  md_lang text,
  active boolean not null default true,   -- still releasing, or not out yet
  blocked boolean not null default false, -- 18+: never shown, never collected
  al_cover text,
  al_changed_at timestamptz,
  primary_url text,                       -- the newest cover
  primary_at timestamptz,
  al_checked_at timestamptz,
  md_checked_at timestamptz,
  pics_checked_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists cover_works_al on public.cover_works (al_checked_at nulls first);
create index if not exists cover_works_md on public.cover_works (md_id);

create table if not exists public.work_covers (
  work_key text not null references public.cover_works(work_key) on delete cascade,
  url text not null,
  source text not null check (source in ('anilist', 'mangadex', 'mal')),
  volume numeric,
  published_at timestamptz,
  position int not null default 0,
  seen_at timestamptz not null default now(),
  primary key (work_key, url)
);
-- No policies: the app only calls cover_primaries and the covers function.
alter table public.cover_works enable row level security;
alter table public.work_covers enable row level security;
revoke all on public.cover_works, public.work_covers from anon, authenticated;
grant all on public.cover_works, public.work_covers to service_role;

-- The newest cover of each work on the screen. A work nobody asked about before
-- is added to the queue, so its covers are collected on the next runs.
create or replace function public.cover_primaries(p_keys text[]) returns table (work_key text, url text)
language plpgsql security definer set search_path = public as $$
declare
  asked text[] := array(select distinct k from unnest(p_keys[1:200]) as k where k ~ '^(anime|manga):(\d{1,9}|al:\d{1,9}|md:[0-9a-f-]{36})$');
begin
  if (select count(*) from cover_works) < 30000 then
    insert into cover_works (work_key) select k from unnest(asked) as k on conflict do nothing;
  end if;
  return query select w.work_key, w.primary_url from cover_works w where w.work_key = any (asked) and w.primary_url is not null;
end $$;
revoke all on function public.cover_primaries(text[]) from public;
grant execute on function public.cover_primaries(text[]) to anon, authenticated, service_role;

-- The works each source should be asked about next, the longest waiting first.
create or replace function public.cover_works_due(p_source text, p_limit int) returns setof public.cover_works
language sql stable security definer set search_path = public as $$
  select * from cover_works w
  where not w.blocked and case p_source
    when 'anilist' then w.al_checked_at is null or w.al_checked_at < now() - case when w.active then interval '20 minutes' else interval '12 hours' end
    when 'mangadex' then w.work_key like 'manga:%' and (w.al_checked_at is not null or w.work_key like 'manga:md:%')
      and (w.md_checked_at is null or w.md_checked_at < now() - case when w.active then interval '3 days' else interval '30 days' end)
    when 'gallery' then w.work_key ~ ':\d+$' and w.work_key !~ ':al:' and w.al_id is not null
      and (w.pics_checked_at is null or w.pics_checked_at < now() - case when w.active then interval '3 days' else interval '30 days' end)
    else false end
  order by case p_source when 'anilist' then w.al_checked_at when 'mangadex' then w.md_checked_at else w.pics_checked_at end nulls first
  limit least(p_limit, 1000);
$$;
revoke all on function public.cover_works_due(text, int) from public, anon, authenticated;
grant execute on function public.cover_works_due(text, int) to service_role;

-- Works that entered a library since the last run. Never who added them.
create or replace function public.cover_works_seed() returns void
language sql security definer set search_path = public as $$
  insert into cover_works (work_key)
  select distinct case when section = 'manga' then 'manga:' else 'anime:' end || regexp_replace(mal_id, '^mal[:_]', '')
  from user_library
  where regexp_replace(mal_id, '^mal[:_]', '') ~ '^(\d{1,9}|al:\d{1,9}|md:[0-9a-f-]{36})$'
  on conflict do nothing;
$$;
revoke all on function public.cover_works_seed() from public, anon, authenticated;
grant execute on function public.cover_works_seed() to service_role;

-- The older covers this site already holds: a library row keeps the cover the
-- work had on the day it was added.
select public.cover_works_seed();
insert into public.work_covers (work_key, url, source, published_at)
select distinct on (k, u) k, u, 'anilist', null::timestamptz
from (
  select case when section = 'manga' then 'manga:' else 'anime:' end || regexp_replace(mal_id, '^mal[:_]', '') as k,
    regexp_replace(image_url, '/cover/(medium|small)/', '/cover/large/') as u
  from public.user_library
  union
  select case when content_type = 'anime' then 'anime:' else 'manga:' end || mal_id, regexp_replace(cover_image_url, '/cover/(medium|small)/', '/cover/large/')
  from public.works
) old
where u ~ '^https://s4\.anilist\.co/file/anilistcdn/media/(anime|manga)/cover/large/' and exists (select 1 from public.cover_works w where w.work_key = k)
on conflict do nothing;

select cron.unschedule(jobname) from cron.job where jobname = 'covers';
select cron.schedule('covers', '7-59/10 * * * *', $$
  select net.http_post(
    url := 'https://pamtctbuenukkoratfch.supabase.co/functions/v1/covers',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select value from public.app_secrets where name = 'cron_secret')),
    body := '{}'::jsonb, timeout_milliseconds := 150000);
$$);
