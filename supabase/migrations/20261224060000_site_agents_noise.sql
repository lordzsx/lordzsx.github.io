-- Outages, lost connections and cancelled requests have no cause in the site's
-- files, so no AI request is spent on them, whoever queued the job.
create or replace function public.agent_skip_noise()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare rep record;
begin
  select category, message into rep from public.app_error_reports
   where fingerprint = new.fingerprint order by last_seen desc limit 1;
  if found and (rep.category in ('network', 'server', 'permission')
     or coalesce(rep.message, '') ~* 'abort|failed to fetch|load failed|networkerror|network error|timed? ?out') then
    if new.requested_by is null then return null; end if; -- nobody asked: no card either
    new.status := 'answered';
    new.finished_at := now();
    new.summary := 'هذا انقطاع في الاتصال أو في مصدر خارجي، وليس خطأ في ملفات الموقع، فلا يوجد ما يعدّله الفريق.';
  end if;
  return new;
end;
$$;
revoke all on function public.agent_skip_noise() from public, anon, authenticated;
create or replace trigger agent_jobs_skip_noise before insert on public.agent_jobs
  for each row when (new.kind = 'incident' and new.status = 'queued') execute function public.agent_skip_noise();

-- When the free AI runs out for one job it is out for all: the others wait too
-- instead of failing one by one. Approved jobs need no AI and are left alone.
create or replace function public.agent_pause_queue()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  update public.agent_jobs set not_before = new.not_before
   where status = 'queued' and approved_by is null and id <> new.id and not_before < new.not_before;
  return null;
end;
$$;
revoke all on function public.agent_pause_queue() from public, anon, authenticated;
create or replace trigger agent_jobs_pause_queue after update of status on public.agent_jobs
  for each row when (new.status = 'queued' and old.status = 'running' and new.error in ('ai_quota', 'ai_busy'))
  execute function public.agent_pause_queue();

-- A postponed job must not wake the runner before it is due (site-agents-retry does it then).
create or replace trigger agent_jobs_kick_requeue after update of status on public.agent_jobs
  for each row when (new.status = 'queued' and old.status is distinct from 'queued' and new.not_before <= now() + interval '5 seconds')
  execute function public.agent_kick();

-- Close what is already waiting for the same reason.
update public.agent_jobs j
   set status = 'answered', stage = null, error = null, finished_at = now(), updated_at = now(),
       summary = 'هذا انقطاع في الاتصال أو في مصدر خارجي، وليس خطأ في ملفات الموقع، فلا يوجد ما يعدّله الفريق.'
 where j.kind = 'incident' and j.status = 'queued'
   and exists (select 1 from public.app_error_reports r where r.fingerprint = j.fingerprint
     and (r.category in ('network', 'server', 'permission')
          or r.message ~* 'abort|failed to fetch|load failed|networkerror|network error|timed? ?out'));
