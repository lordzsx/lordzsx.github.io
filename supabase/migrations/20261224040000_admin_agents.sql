-- The admin page: who may open it, who may manage whom, and the admin actions
-- that agents prepare for a manager to confirm.

-- 1. One definition of "admin". Until now a suspended admin, and a moderator,
--    still passed the older checks used by most tables.
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public
as $$ select public.is_site_manager(auth.uid()); $$;

create or replace function public.is_admin_user(uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public
as $$ select public.is_site_manager(uid); $$;

-- 2. A moderator is a viewer: only what an admin granted, and never a change.
create or replace function public.has_admin_view(p_permission text)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and not coalesce(suspended, false)
      and admin_role = 'moderator' and p_permission = any(coalesce(permissions, '{}')));
$$;
revoke all on function public.has_admin_view(text) from public, anon;
grant execute on function public.has_admin_view(text) to authenticated, service_role;

drop policy if exists profiles_admin_view on public.profiles;
create policy profiles_admin_view on public.profiles for select to authenticated
  using ((select public.has_admin_view('users.view')) or (select public.has_admin_view('analytics.view')));
drop policy if exists audit_log_admin_view on public.audit_log;
create policy audit_log_admin_view on public.audit_log for select to authenticated using ((select public.has_admin_view('audit.view')));
drop policy if exists user_library_admin_view on public.user_library;
create policy user_library_admin_view on public.user_library for select to authenticated using ((select public.has_admin_view('analytics.view')));
drop policy if exists watch_history_admin_view on public.watch_history;
create policy watch_history_admin_view on public.watch_history for select to authenticated using ((select public.has_admin_view('analytics.view')));

-- 3. Rank rules in the database itself. Before this, an admin could make
--    themselves the owner with one request, whatever the page showed.
create or replace function public.profile_rank(p_role text, p_admin_role text)
returns integer language sql immutable set search_path = public
as $$
  select case
    when p_admin_role = 'owner' then 4
    when p_admin_role = 'super_admin' then 3
    when p_admin_role = 'admin' then 2
    when p_admin_role = 'moderator' then 1
    when p_role = 'admin' then 2
    else 0 end;
$$;

create or replace function public.guard_profile_rank()
returns trigger language plpgsql security definer set search_path = public
as $$
declare mine integer;
begin
  if auth.uid() is null then return new; end if; -- the server's own functions check ranks themselves
  if not public.is_site_manager() then
    new.role        := old.role;
    new.admin_role  := old.admin_role;
    new.permissions := old.permissions;
    new.suspended   := old.suspended;
    return new;
  end if;
  if (new.role, new.admin_role, new.permissions, new.suspended)
     is not distinct from (old.role, old.admin_role, old.permissions, old.suspended) then
    return new;
  end if;
  select public.profile_rank(role, admin_role) into mine from public.profiles where id = auth.uid();
  if new.id = auth.uid()
     or mine <= public.profile_rank(old.role, old.admin_role)
     or mine <= public.profile_rank(new.role, new.admin_role) then
    raise exception 'rank' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_profile_rank() from public, anon, authenticated;

-- 4. Actions prepared by agents. Browsers can only read them, and only as a
--    manager; the site-agents function writes them and runs the confirmed ones.
create table if not exists public.agent_actions (
  id           uuid primary key default gen_random_uuid(),
  type         text not null check (type in ('set_role', 'suspend_user', 'unsuspend_user', 'review_request', 'incident_status', 'announce', 'team_settings')),
  params       jsonb not null default '{}'::jsonb,
  target_label text,
  status       text not null default 'proposed' check (status in ('proposed', 'running', 'done', 'failed', 'dismissed')),
  error        text,
  requested_by uuid references auth.users(id) on delete set null,
  decided_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  decided_at   timestamptz
);
create index if not exists agent_actions_created_idx on public.agent_actions (created_at desc);
alter table public.agent_actions enable row level security;
revoke all on public.agent_actions from anon, authenticated;
grant select on public.agent_actions to authenticated;
drop policy if exists agent_actions_read on public.agent_actions;
create policy agent_actions_read on public.agent_actions for select to authenticated using (public.is_site_manager());
