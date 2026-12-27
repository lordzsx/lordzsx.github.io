-- Web Push for chapter alerts: one subscription per device, one row per watched
-- work. The client never reads these tables; it calls the three functions below,
-- which own the writes.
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
  title text not null,
  chapters numeric not null default 0,
  checked_at timestamptz,
  primary key (endpoint, title)
);

-- The poller always wants the rows that have waited longest.
create index if not exists push_watch_staleness on public.push_watch (checked_at nulls first);

alter table public.push_subscriptions enable row level security;
alter table public.push_watch enable row level security;

-- No select policy at all: a device knows its own endpoint and needs nothing back.

create or replace function public.push_enable(
  p_device text,
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_lang text default 'ar'
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(p_endpoint, '') = '' or coalesce(p_p256dh, '') = '' or coalesce(p_auth, '') = '' then
    raise exception 'subscription incomplete';
  end if;
  insert into push_subscriptions (endpoint, device_id, p256dh, auth, lang)
  values (p_endpoint, coalesce(nullif(p_device, ''), 'unknown'), p_p256dh, p_auth, case when p_lang = 'en' then 'en' else 'ar' end)
  on conflict (endpoint) do update
    set device_id = excluded.device_id,
        p256dh = excluded.p256dh,
        auth = excluded.auth,
        lang = excluded.lang;
end $$;

create or replace function public.push_disable(p_endpoint text) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from push_subscriptions where endpoint = p_endpoint;  -- watch rows follow
end $$;

-- Replacing the whole list keeps the table honest: a work removed from the
-- library stops being polled and stops ringing.
create or replace function public.push_watch_replace(p_endpoint text, p_items jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from push_subscriptions where endpoint = p_endpoint) then
    return;
  end if;
  delete from push_watch where endpoint = p_endpoint;
  insert into push_watch (endpoint, title, chapters)
  select p_endpoint, trim(item ->> 'title'), coalesce((item ->> 'chapters')::numeric, 0)
  from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) as item
  where coalesce(trim(item ->> 'title'), '') <> ''
  on conflict do nothing;
end $$;

revoke all on function public.push_enable(text, text, text, text, text) from public;
revoke all on function public.push_disable(text) from public;
revoke all on function public.push_watch_replace(text, jsonb) from public;
grant execute on function public.push_enable(text, text, text, text, text) to anon, authenticated;
grant execute on function public.push_disable(text) to anon, authenticated;
grant execute on function public.push_watch_replace(text, jsonb) to anon, authenticated;

-- Every minute, and only while somebody is actually watching something.
select cron.unschedule('push-check') where exists (select 1 from cron.job where jobname = 'push-check');
select cron.schedule('push-check', '* * * * *', $$
  select net.http_post(
    url := 'https://pamtctbuenukkoratfch.supabase.co/functions/v1/push-check',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select value from public.app_secrets where name = 'cron_secret')),
    body := '{}'::jsonb, timeout_milliseconds := 50000)
  where exists (select 1 from public.push_watch);
$$);

select 'تم: إشعارات الفصل الفورية' as result;
