-- Which worker writes a job's patch.
--   gemini    — the specialist that runs inside .github/workflows/site-agents.yml
--   openhands — a runner outside Actions: the job is handed to a GitHub issue,
--               the runner works in its own sandbox and answers with a pull
--               request, which the admin reviews like any other change.
-- Exactly one worker claims a job, so the same file is never edited twice.
alter table public.agent_jobs add column if not exists worker text;
-- The issue that carries an openhands job. Kept so a retry never opens a second one.
alter table public.agent_jobs add column if not exists issue_number integer;

-- Every new job takes the team's current choice, including the jobs the
-- incident trigger inserts on its own (it names no worker).
create or replace function public.agent_worker_of_new_job()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.worker is null then
    new.worker := coalesce((select worker from public.agent_settings), 'gemini');
  end if;
  return new;
end;
$$;
revoke all on function public.agent_worker_of_new_job() from public, anon, authenticated;
drop trigger if exists agent_jobs_worker on public.agent_jobs;
create trigger agent_jobs_worker before insert on public.agent_jobs
  for each row execute function public.agent_worker_of_new_job();

alter table public.agent_jobs drop constraint if exists agent_jobs_worker_check;
alter table public.agent_jobs add constraint agent_jobs_worker_check
  check (worker in ('gemini', 'openhands'));

alter table public.agent_settings add column if not exists worker text not null default 'gemini';
alter table public.agent_settings drop constraint if exists agent_settings_worker_check;
alter table public.agent_settings add constraint agent_settings_worker_check
  check (worker in ('gemini', 'openhands'));

-- Hand a job to the issue that an openhands runner picks up. Service role only.
create or replace function public.agent_bridge_job()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  begin
    perform net.http_post(
      url := 'https://pamtctbuenukkoratfch.supabase.co/functions/v1/site-agents',
      headers := jsonb_build_object('Content-Type', 'application/json',
        'x-cron-secret', (select value from public.app_secrets where name = 'cron_secret')),
      body := jsonb_build_object('action', 'bridge', 'job_id', new.id),
      timeout_milliseconds := 15000);
  exception when others then
    null;
  end;
  return new;
end;
$$;
revoke all on function public.agent_bridge_job() from public, anon, authenticated;
drop trigger if exists agent_jobs_bridge on public.agent_jobs;
create trigger agent_jobs_bridge after insert on public.agent_jobs
  for each row when (new.worker = 'openhands' and new.status = 'queued')
  execute function public.agent_bridge_job();

-- Both claim functions keep their old body; they only skip openhands jobs.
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
        and q.worker = 'gemini'
        and (q.kind <> 'incident' or q.requested_by is not null
             or (select s.auto_fix from public.agent_settings s))
      order by (q.kind = 'incident'), q.created_at
      limit 1 for update skip locked)
  returning j.*;
end;
$$;
revoke all on function public.agent_claim_job(text) from public, anon, authenticated;
grant execute on function public.agent_claim_job(text) to service_role;

create or replace function public.agent_claim_next(p_run_id text, p_slot integer)
returns setof public.agent_jobs
language plpgsql security definer set search_path = public
as $$
begin
  update public.agent_jobs
     set status = case when attempts >= 3 then 'failed' else 'queued' end,
         stage = null, error = 'runner_lost', updated_at = now(),
         finished_at = case when attempts >= 3 then now() end
   where status = 'running' and updated_at < now() - interval '45 minutes';

  return query
  update public.agent_jobs j
     set status = 'running', stage = 'thinking', run_id = p_run_id, slot = p_slot,
         attempts = j.attempts + 1, started_at = now(), updated_at = now(), error = null
   where j.id = (
     select q.id from public.agent_jobs q
      where q.status = 'queued' and q.not_before <= now()
        and q.worker = 'gemini'
        and (q.kind <> 'incident' or q.requested_by is not null
             or (select s.auto_fix from public.agent_settings s))
        -- Work that builds on another change waits until that one is settled.
        and not exists (select 1 from public.agent_jobs a where a.id = q.after_job and a.status in ('queued', 'running', 'review'))
      -- Admins first, finished changes before new ones, and a specialist who is
      -- already busy after the others, so parallel work rarely meets in one file.
      order by (q.kind = 'incident'), (q.approved_by is null and not q.rebase),
               exists (select 1 from public.agent_jobs r where r.status = 'running' and r.agent = q.agent), q.created_at
      limit 1 for update skip locked)
  returning j.*;
end;
$$;
revoke all on function public.agent_claim_next(text, integer) from public, anon, authenticated;
grant execute on function public.agent_claim_next(text, integer) to service_role;
