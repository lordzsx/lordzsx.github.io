-- Postponed jobs (AI quota or busy servers) need a second wake-up once they are
-- due, and GitHub's own five-minute schedule is not reliable.
select cron.schedule('site-agents-retry','*/5 * * * *',$c$
  select net.http_post(
    url := 'https://pamtctbuenukkoratfch.supabase.co/functions/v1/site-agents',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',(select value from public.app_secrets where name='cron_secret')),
    body := '{"action":"kick"}'::jsonb, timeout_milliseconds := 15000)
  where exists (select 1 from public.agent_jobs
    where (status='queued' and not_before <= now()) or (status='running' and updated_at < now() - interval '50 minutes'))
    and not exists (select 1 from public.agent_jobs where status='running' and updated_at >= now() - interval '50 minutes');
$c$);
