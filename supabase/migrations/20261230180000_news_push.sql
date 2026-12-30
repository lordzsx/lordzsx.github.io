-- News pushed the moment it is published. Only adds: nothing existing is changed.
-- Needs 20261230160000_chapter_watch.sql (push_subscriptions) and the news-push function.
create table if not exists public.push_news (
  endpoint text primary key references public.push_subscriptions(endpoint) on delete cascade,
  mode text not null default 'important' check (mode in ('all', 'important', 'mine', 'off')),
  works text[] not null default '{}',     -- "anime:52991", as in src/lib/newsAlerts.js
  titles text[] not null default '{}',
  updated_at timestamptz not null default now()
);
-- Every article already looked at, so each one is sent once at most.
create table if not exists public.news_pushed (
  key text primary key,
  created_at timestamptz not null default now()
);
-- No policies: a device only calls push_news_save.
alter table public.push_news enable row level security;
alter table public.news_pushed enable row level security;
revoke all on public.push_news, public.news_pushed from anon, authenticated;
grant all on public.push_news, public.news_pushed to service_role;

create or replace function public.push_news_save(p_endpoint text, p_mode text, p_works text[], p_titles text[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from push_subscriptions where endpoint = p_endpoint) then return; end if;
  insert into push_news (endpoint, mode, works, titles, updated_at)
  values (
    p_endpoint,
    case when p_mode in ('all', 'important', 'mine', 'off') then p_mode else 'important' end,
    array(select w from unnest(p_works[1:6000]) as w where w ~ '^(anime|manga):[a-z0-9:-]{1,60}$'),
    array(select left(t, 200) from unnest(p_titles[1:6000]) as t where trim(t) <> ''),
    now())
  on conflict (endpoint) do update
    set mode = excluded.mode, works = excluded.works, titles = excluded.titles, updated_at = now();
end $$;
revoke all on function public.push_news_save(text, text, text[], text[]) from public;
grant execute on function public.push_news_save(text, text, text[], text[]) to anon, authenticated;

select cron.unschedule(jobname) from cron.job where jobname = 'news-push';
select cron.schedule('news-push', '4-59/10 * * * *', $$
  select net.http_post(
    url := 'https://pamtctbuenukkoratfch.supabase.co/functions/v1/news-push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select value from public.app_secrets where name = 'cron_secret')),
    body := '{}'::jsonb, timeout_milliseconds := 120000);
$$);
