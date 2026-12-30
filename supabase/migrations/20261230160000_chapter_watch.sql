-- Newest chapter of every manga in any library, and the devices to tell.
-- The push-check function writes both; nothing existing is changed.
create table if not exists public.chapter_latest (
  work_key text primary key,              -- the library's mal_id: "13", "al:123" or "md:<uuid>"
  title text not null,
  titles text[] not null default '{}',
  cover text,
  number numeric not null default 0,
  source text,
  source_url text,
  mu_id bigint,
  finished boolean not null default false,
  risen_at timestamptz,                   -- when a newer chapter was last seen
  checked_at timestamptz
);
create index if not exists chapter_latest_waiting on public.chapter_latest (checked_at nulls first);
alter table public.chapter_latest enable row level security;
drop policy if exists chapter_latest_read on public.chapter_latest;
create policy chapter_latest_read on public.chapter_latest for select to authenticated using (true);
revoke all on public.chapter_latest from anon, authenticated;
grant select on public.chapter_latest to authenticated;

create table if not exists public.push_subscriptions (
  endpoint text primary key,
  device_id text not null,
  p256dh text not null,
  auth text not null,
  lang text not null default 'ar',
  created_at timestamptz not null default now()
);
create table if not exists public.push_watch (
  endpoint text not null references public.push_subscriptions(endpoint) on delete cascade,
  work_key text not null,
  title text not null,
  cover text,
  path text not null default '/',
  chapters numeric not null default 0,
  primary key (endpoint, work_key)
);
create index if not exists push_watch_work on public.push_watch (work_key);
-- No policies: a device only calls the three functions below.
alter table public.push_subscriptions enable row level security;
alter table public.push_watch enable row level security;
revoke all on public.push_subscriptions, public.push_watch from anon, authenticated;

create or replace function public.push_enable(p_device text, p_endpoint text, p_p256dh text, p_auth text, p_lang text default 'ar')
returns void language plpgsql security definer set search_path = public as $$
begin
  -- The server posts to this address, so only real push services are accepted.
  if coalesce(p_endpoint, '') !~ '^https://(fcm\.googleapis\.com|web\.push\.apple\.com|([a-z0-9-]+\.)+push\.apple\.com|([a-z0-9-]+\.)+push\.services\.mozilla\.com|([a-z0-9-]+\.)+notify\.windows\.com)/'
     or length(p_endpoint) > 1000 or length(coalesce(p_p256dh, '')) not between 40 and 200 or length(coalesce(p_auth, '')) not between 10 and 100 then
    raise exception 'subscription not accepted';
  end if;
  insert into push_subscriptions (endpoint, device_id, p256dh, auth, lang)
  values (p_endpoint, left(coalesce(nullif(p_device, ''), 'unknown'), 80), p_p256dh, p_auth, case when p_lang = 'en' then 'en' else 'ar' end)
  on conflict (endpoint) do update
    set device_id = excluded.device_id, p256dh = excluded.p256dh, auth = excluded.auth, lang = excluded.lang;
end $$;

create or replace function public.push_disable(p_endpoint text) returns void
language sql security definer set search_path = public as $$
  delete from push_subscriptions where endpoint = p_endpoint;
$$;

-- The whole list each time, so a work that is no longer followed stops ringing.
-- A number already told to this device never goes back down.
create or replace function public.push_watch_replace(p_endpoint text, p_items jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from push_subscriptions where endpoint = p_endpoint) then return; end if;
  create temp table incoming on commit drop as
    select distinct on (item ->> 'key')
      left(item ->> 'key', 60) as work_key, left(trim(item ->> 'title'), 200) as title,
      case when item ->> 'cover' ~ '^https://' then left(item ->> 'cover', 500) end as cover,
      case when item ->> 'path' ~ '^/[^/]' then left(item ->> 'path', 200) else '/' end as path,
      case when item ->> 'chapters' ~ '^\d{1,5}(\.\d{1,3})?$' then (item ->> 'chapters')::numeric else 0 end as chapters
    from (select value as item from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) limit 300) as list
    where item ->> 'key' ~ '^(\d+|al:\d+|md:[0-9a-f-]{36})$' and coalesce(trim(item ->> 'title'), '') <> '';
  delete from push_watch w where w.endpoint = p_endpoint and not exists (select 1 from incoming i where i.work_key = w.work_key);
  insert into push_watch (endpoint, work_key, title, cover, path, chapters)
  select p_endpoint, work_key, title, cover, path, chapters from incoming
  on conflict (endpoint, work_key) do update
    set title = excluded.title, cover = excluded.cover, path = excluded.path, chapters = greatest(push_watch.chapters, excluded.chapters);
  drop table incoming;
end $$;

revoke all on function public.push_enable(text, text, text, text, text) from public;
revoke all on function public.push_disable(text) from public;
revoke all on function public.push_watch_replace(text, jsonb) from public;
grant execute on function public.push_enable(text, text, text, text, text) to anon, authenticated;
grant execute on function public.push_disable(text) to anon, authenticated;
grant execute on function public.push_watch_replace(text, jsonb) to anon, authenticated;

-- Said out loud, so nothing depends on the project's default grants.
grant select on public.chapter_latest to anon, authenticated;
revoke all on public.push_subscriptions, public.push_watch from anon, authenticated;
grant all on public.chapter_latest, public.push_subscriptions, public.push_watch to service_role;

-- Works that entered a library since the last run. Titles only, never who added them.
create or replace function public.chapter_latest_seed() returns void
language sql security definer set search_path = public as $$
  insert into chapter_latest (work_key, title, titles, cover, finished)
  select distinct on (mal_id) mal_id, trim(title),
    array_remove(array[nullif(trim(title_english), ''), trim(title), nullif(trim(title_japanese), '')], null),
    case when image_url ~ '^https://' then image_url end,
    coalesce(airing_status ~* 'finished|completed|cancelled', false)
  from user_library
  where section = 'manga' and mal_id ~ '^(\d+|al:\d+|md:[0-9a-f-]{36})$' and coalesce(trim(title), '') <> ''
  order by mal_id, updated_date desc nulls last
  on conflict (work_key) do update set finished = excluded.finished where chapter_latest.finished is distinct from excluded.finished;
$$;
revoke all on function public.chapter_latest_seed() from public, anon, authenticated;
grant execute on function public.chapter_latest_seed() to service_role;

select cron.unschedule(jobname) from cron.job where jobname = 'push-check';
select cron.schedule('push-check', '*/10 * * * *', $$
  select net.http_post(
    url := 'https://pamtctbuenukkoratfch.supabase.co/functions/v1/push-check',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select value from public.app_secrets where name = 'cron_secret')),
    body := '{}'::jsonb, timeout_milliseconds := 120000);
$$);
