-- Client incident inbox.
-- Users can submit their own diagnostics; only admins can read or update all
-- reports. Anonymous reports are allowed (user_id null) so a failure on the
-- login screen is still visible to the team.
create table if not exists public.app_error_reports (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid references auth.users(id) on delete set null,
  fingerprint      text not null,
  category         text not null default 'app',
  severity         text not null default 'error',
  message          text not null,
  stack            text,
  component_stack  text,
  route            text,
  url              text,
  app_version      text,
  language         text,
  user_agent       text,
  online           boolean,
  context          jsonb not null default '{}'::jsonb,
  triage           jsonb not null default '{}'::jsonb,
  status           text not null default 'open'
    check (status in ('open', 'acknowledged', 'resolved', 'ignored')),
  occurrences      integer not null default 1,
  last_seen        timestamptz not null default now(),
  created_date     timestamptz not null default now(),
  updated_date     timestamptz not null default now(),
  resolved_at      timestamptz,
  admin_note       text
);

create index if not exists app_error_reports_last_seen_idx
  on public.app_error_reports (last_seen desc);
create index if not exists app_error_reports_fingerprint_idx
  on public.app_error_reports (fingerprint);
create index if not exists app_error_reports_status_idx
  on public.app_error_reports (status, last_seen desc);

alter table public.app_error_reports enable row level security;

-- Security-definer helper avoids a recursive profiles RLS lookup in policies.
create or replace function public.is_admin_user(uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = uid
      and (role = 'admin' or coalesce(admin_role, 'user') <> 'user')
  );
$$;

revoke all on function public.is_admin_user(uuid) from public;
grant execute on function public.is_admin_user(uuid) to authenticated;

drop policy if exists app_error_reports_insert on public.app_error_reports;
create policy app_error_reports_insert
  on public.app_error_reports
  for insert
  to anon, authenticated
  with check (user_id is null or user_id = auth.uid());

drop policy if exists app_error_reports_select on public.app_error_reports;
create policy app_error_reports_select
  on public.app_error_reports
  for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin_user());

drop policy if exists app_error_reports_update on public.app_error_reports;
create policy app_error_reports_update
  on public.app_error_reports
  for update
  to authenticated
  using (public.is_admin_user())
  with check (public.is_admin_user());

drop policy if exists app_error_reports_delete on public.app_error_reports;
create policy app_error_reports_delete
  on public.app_error_reports
  for delete
  to authenticated
  using (public.is_admin_user());
