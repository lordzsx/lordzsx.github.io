-- Site repair team: jobs, team chat and settings.
-- Browsers can only READ these tables, and only as admin / super_admin / owner.
-- Every write goes through the site-agents edge function (service role).

create table if not exists public.agent_settings (
  id           boolean primary key default true check (id),
  auto_fix     boolean not null default true,
  auto_publish boolean not null default true,
  daily_limit  integer not null default 8 check (daily_limit between 0 and 50),
  updated_at   timestamptz not null default now()
);
insert into public.agent_settings (id) values (true) on conflict (id) do nothing;

create table if not exists public.agent_jobs (
  id            uuid primary key default gen_random_uuid(),
  kind          text not null check (kind in ('chat', 'incident', 'rollback')),
  status        text not null default 'queued'
    check (status in ('queued', 'running', 'review', 'published', 'answered', 'failed', 'rejected')),
  stage         text,
  agent         text not null default 'frontend-agent',
  title         text not null,
  request       text not null default '',
  fingerprint   text,
  -- strict: the text came (even partly) from user error reports, so the
  -- tighter publishing rules apply.
  strict        boolean not null default false,
  anonymous     boolean not null default false,
  requested_by  uuid references auth.users(id) on delete set null,
  approved_by   uuid references auth.users(id) on delete set null,
  source_job    uuid references public.agent_jobs(id) on delete set null,
  patch         text,
  files         jsonb not null default '[]'::jsonb,
  flags         jsonb not null default '[]'::jsonb,
  summary       text,
  feedback      text,
  error         text,
  attempts      integer not null default 0,
  not_before    timestamptz not null default now(),
  run_id        text,
  commit_sha    text,
  created_at    timestamptz not null default now(),
  started_at    timestamptz,
  finished_at   timestamptz,
  updated_at    timestamptz not null default now()
);
create index if not exists agent_jobs_queue_idx on public.agent_jobs (status, not_before, created_at);
create index if not exists agent_jobs_created_idx on public.agent_jobs (created_at desc);
create index if not exists agent_jobs_fingerprint_idx on public.agent_jobs (fingerprint, created_at desc);

create table if not exists public.agent_messages (
  id         uuid primary key default gen_random_uuid(),
  author     text not null check (author in ('admin', 'agent')),
  agent      text,
  user_id    uuid references auth.users(id) on delete set null,
  user_name  text,
  job_id     uuid references public.agent_jobs(id) on delete set null,
  text       text not null,
  created_at timestamptz not null default now()
);
create index if not exists agent_messages_created_idx on public.agent_messages (created_at desc);

-- "Admin and above": moderators also carry role = 'admin', so admin_role decides.
create or replace function public.is_site_manager(uid uuid default auth.uid())
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = uid
      and not coalesce(suspended, false)
      and (admin_role in ('admin', 'super_admin', 'owner')
           or (role = 'admin' and coalesce(admin_role, 'user') = 'user'))
  );
$$;
revoke all on function public.is_site_manager(uuid) from public, anon;
grant execute on function public.is_site_manager(uuid) to authenticated, service_role;

alter table public.agent_settings enable row level security;
alter table public.agent_jobs     enable row level security;
alter table public.agent_messages enable row level security;
revoke all on public.agent_settings, public.agent_jobs, public.agent_messages from anon, authenticated;
grant select on public.agent_settings, public.agent_jobs, public.agent_messages to authenticated;

create policy agent_settings_read on public.agent_settings for select to authenticated using (public.is_site_manager());
create policy agent_jobs_read     on public.agent_jobs     for select to authenticated using (public.is_site_manager());
create policy agent_messages_read on public.agent_messages for select to authenticated using (public.is_site_manager());

-- Without this a moderator could raise their own rank and reach the agents.
create or replace function public.guard_profile_rank()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_site_manager() then
    new.role        := old.role;
    new.admin_role  := old.admin_role;
    new.permissions := old.permissions;
    new.suspended   := old.suspended;
  end if;
  return new;
end;
$$;
revoke all on function public.guard_profile_rank() from public, anon, authenticated;
create trigger profiles_rank_guard before update on public.profiles
  for each row execute function public.guard_profile_rank();

-- Hand one job to a runner. Service role only.
create or replace function public.agent_claim_job(p_run_id text)
returns setof public.agent_jobs
language plpgsql security definer set search_path = public
as $$
begin
  -- A runner that died gives its job back; three strikes and it is failed.
  update public.agent_jobs
     set status = case when attempts >= 3 then 'failed' else 'queued' end,
         stage = null, error = 'runner_lost', updated_at = now(),
         finished_at = case when attempts >= 3 then now() end
   where status = 'running' and updated_at < now() - interval '45 minutes';

  return query
  update public.agent_jobs j
     set status = 'running', stage = 'thinking', run_id = p_run_id,
         attempts = j.attempts + 1, started_at = now(), updated_at = now(), error = null
   where j.id = (
     select q.id from public.agent_jobs q
      where q.status = 'queued' and q.not_before <= now()
        and (q.kind <> 'incident' or q.requested_by is not null
             or (select s.auto_fix from public.agent_settings s))
      order by (q.kind = 'incident'), q.created_at
      limit 1 for update skip locked)
  returning j.*;
end;
$$;
revoke all on function public.agent_claim_job(text) from public, anon, authenticated;
grant execute on function public.agent_claim_job(text) to service_role;

-- Every new error report is considered at once. Only real code failures become
-- jobs: outages of outside sources cannot be fixed in the site's files.
create or replace function public.agent_enqueue_incident()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare cfg public.agent_settings;
begin
  begin
    select * into cfg from public.agent_settings;
    if not found or not cfg.auto_fix then return new; end if;
    if new.severity not in ('error', 'fatal')
       or new.category in ('network', 'server', 'permission', 'unknown')
       or coalesce(new.url, '') !~ '^https://lordzsx\.github\.io(/|$)'
       or length(coalesce(new.message, '')) < 8
       or length(coalesce(new.fingerprint, '')) not between 1 and 64 then
      return new;
    end if;
    perform pg_advisory_xact_lock(hashtext('agent_enqueue_incident'));
    if exists (select 1 from public.agent_jobs
                where fingerprint = new.fingerprint and created_at > now() - interval '7 days') then
      return new;
    end if;
    -- Caps: total per day, per reporter, and for anonymous reports together.
    if (select count(*) from public.agent_jobs
         where kind = 'incident' and requested_by is null and created_at > now() - interval '1 day') >= cfg.daily_limit
       or (select count(distinct j.id) from public.agent_jobs j
             join public.app_error_reports r on r.fingerprint = j.fingerprint
            where j.kind = 'incident' and j.created_at > now() - interval '1 day'
              and r.user_id is not distinct from new.user_id) >= 3 then
      return new;
    end if;
    insert into public.agent_jobs (kind, agent, title, fingerprint, strict, anonymous)
    values ('incident',
            case when new.triage->>'agent' in ('media-agent','manga-agent','auth-agent','catalog-agent','data-agent','release-agent','frontend-agent')
                 then new.triage->>'agent' else 'frontend-agent' end,
            'عطل جديد في ' || left(split_part(coalesce(new.route, '/'), '?', 1), 60),
            new.fingerprint, true, new.user_id is null);
  exception when others then
    null; -- reporting an error must never fail because of the agents
  end;
  return new;
end;
$$;
revoke all on function public.agent_enqueue_incident() from public, anon, authenticated;
create trigger app_error_reports_agents after insert on public.app_error_reports
  for each row execute function public.agent_enqueue_incident();

-- Wake the runner as soon as a job is queued. The five-minute schedule in
-- .github/workflows/site-agents.yml is the safety net.
create or replace function public.agent_kick()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  begin
    perform net.http_post(
      url := 'https://pamtctbuenukkoratfch.supabase.co/functions/v1/site-agents',
      headers := jsonb_build_object('Content-Type', 'application/json',
        'x-cron-secret', (select value from public.app_secrets where name = 'cron_secret')),
      body := '{"action":"kick"}'::jsonb,
      timeout_milliseconds := 15000);
  exception when others then
    null;
  end;
  return new;
end;
$$;
revoke all on function public.agent_kick() from public, anon, authenticated;
create trigger agent_jobs_kick_insert after insert on public.agent_jobs
  for each row when (new.status = 'queued') execute function public.agent_kick();
create trigger agent_jobs_kick_requeue after update of status on public.agent_jobs
  for each row when (new.status = 'queued' and old.status is distinct from 'queued') execute function public.agent_kick();
