-- A discussion for every episode and chapter, closed until the member has got there.
-- "Got there" is read from the member's own marks (user_preferences, marks:<type>:<work>),
-- so nobody can read ahead by changing the page. Safe to run again.
-- The tables have no policies on purpose: everything goes through the talk_* functions.

create table if not exists public.talk_comments (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('anime', 'manga')),
  work text not null check (length(work) between 1 and 64),
  number numeric(8, 2) not null check (number >= 0),
  user_id uuid not null references public.profiles(id) on delete cascade,
  parent_id uuid references public.talk_comments(id) on delete cascade,
  body text not null check (length(body) between 1 and 1000),
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists talk_comments_place on public.talk_comments (type, work, number, created_at desc);
create index if not exists talk_comments_parent on public.talk_comments (parent_id);
create index if not exists talk_comments_user on public.talk_comments (user_id, created_at desc);

create table if not exists public.talk_likes (
  comment_id uuid not null references public.talk_comments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (comment_id, user_id)
);
create index if not exists talk_likes_user on public.talk_likes (user_id);

create table if not exists public.talk_reports (
  comment_id uuid not null references public.talk_comments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);
create index if not exists talk_reports_user on public.talk_reports (user_id);

alter table public.talk_comments enable row level security;
alter table public.talk_likes enable row level security;
alter table public.talk_reports enable row level security;
revoke all on public.talk_comments, public.talk_likes, public.talk_reports from anon, authenticated;
grant all on public.talk_comments, public.talk_likes, public.talk_reports to service_role;

create schema if not exists talk;
revoke all on schema talk from public;

-- The furthest episode or chapter the caller has marked, or null.
create or replace function talk.reached(p_type text, p_work text) returns numeric
language sql stable security definer set search_path = '' as $$
  select max(m[1]::numeric)
  from public.user_preferences p, regexp_matches(p.value, '(\d{1,6}(?:\.\d{1,3})?)', 'g') m
  where p.user_id = auth.uid() and p.key = 'marks:' || p_type || ':' || p_work;
$$;

create or replace function talk.active() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and not coalesce(suspended, false));
$$;

-- The name shown beside a comment: the chat name, else the account name.
-- Accounts made with an e-mail start with its first part as their name; that is never shown.
create or replace function talk.person(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'user_id', p.id,
    'display_name', coalesce(nullif(trim(s.display_name), ''),
      case when p.full_name not like '%@%' and lower(trim(p.full_name)) <> lower(split_part(coalesce(p.email, ''), '@', 1)) then nullif(trim(p.full_name), '') end),
    'avatar_url', coalesce(s.avatar_url, p.profile_image))
  from public.profiles p left join public.social_profiles s on s.user_id = p.id
  where p.id = p_user;
$$;

-- Can the caller see this comment? A reply goes out of sight with what it answers.
create or replace function talk.visible(c public.talk_comments) returns boolean
language sql stable security definer set search_path = '' as $$
  select (public.is_site_manager(auth.uid()) or (not c.hidden or c.user_id = auth.uid())
      and not exists (select 1 from public.talk_comments q where q.id = c.parent_id and q.hidden and q.user_id <> auth.uid()))
    and not exists (select 1 from public.social_blocks b
      join (select c.user_id u union select q.user_id from public.talk_comments q where q.id = c.parent_id) w
        on (b.blocker_id = auth.uid() and b.blocked_id = w.u) or (b.blocker_id = w.u and b.blocked_id = auth.uid()));
$$;

-- How many comments each episode or chapter of a work has. Numbers only, so it spoils nothing.
create or replace function public.talk_counts(p_type text, p_work text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is null then '[]'::jsonb else coalesce((
    select jsonb_agg(jsonb_build_object('n', trim_scale(t.number), 'count', t.c) order by t.number)
    from (select c.number, count(*) c from public.talk_comments c
          where c.type = p_type and c.work = p_work and talk.visible(c) group by c.number) t), '[]'::jsonb) end;
$$;

create or replace function public.talk_list(p_type text, p_work text, p_number numeric) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  total bigint;
begin
  if me is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  select count(*) into total from public.talk_comments c
    where c.type = p_type and c.work = p_work and c.number = p_number and talk.visible(c);
  if coalesce(talk.reached(p_type, p_work), -1) < p_number then
    return jsonb_build_object('locked', true, 'total', total);
  end if;
  return jsonb_build_object('locked', false, 'total', total, 'me', talk.person(me),
    'manager', public.is_site_manager(me),
    'comments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'parent_id', c.parent_id, 'body', c.body, 'created_at', c.created_at, 'hidden', c.hidden,
        'person', talk.person(c.user_id), 'mine', c.user_id = me,
        'likes', (select count(*) from public.talk_likes l where l.comment_id = c.id),
        'liked', exists (select 1 from public.talk_likes l where l.comment_id = c.id and l.user_id = me)
      ) order by c.created_at)
      from (select x.* from public.talk_comments x
            where x.type = p_type and x.work = p_work and x.number = p_number and talk.visible(x)
            order by x.created_at desc limit 300) c), '[]'::jsonb));
end $$;

create or replace function public.talk_add(p_type text, p_work text, p_number numeric, p_body text, p_parent uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  words text := trim(both E' \n\r\t' from coalesce(p_body, ''));
  top public.talk_comments;
  made uuid;
begin
  if me is null or not talk.active() then raise exception 'not_allowed' using errcode = '42501'; end if;
  if coalesce(talk.reached(p_type, p_work), -1) < p_number then raise exception 'talk_locked'; end if;
  if words = '' or length(words) > 1000 then raise exception 'talk_length'; end if;
  -- One at a time for each member, so the limits below cannot be raced.
  perform pg_advisory_xact_lock(hashtextextended('talk:' || me::text, 0));
  if (select count(*) from public.talk_comments where user_id = me and created_at > now() - interval '1 minute') >= 5
    or (select count(*) from public.talk_comments where user_id = me and created_at > now() - interval '1 day') >= 150 then
    raise exception 'talk_slow';
  end if;
  if p_parent is not null then
    select * into top from public.talk_comments where id = p_parent;
    if not found or top.type <> p_type or top.work <> p_work or top.number <> p_number or not talk.visible(top) then raise exception 'talk_gone'; end if;
  end if;
  insert into public.talk_comments (type, work, number, user_id, parent_id, body)
  values (p_type, p_work, p_number, me, coalesce(top.parent_id, top.id), words) returning id into made;
  return made;
end $$;

create or replace function public.talk_like(p_id uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.talk_comments;
begin
  select * into c from public.talk_comments where id = p_id;
  if not found or not talk.active() or not talk.visible(c) or coalesce(talk.reached(c.type, c.work), -1) < c.number then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_on then insert into public.talk_likes (comment_id, user_id) values (p_id, auth.uid()) on conflict do nothing;
  else delete from public.talk_likes where comment_id = p_id and user_id = auth.uid(); end if;
end $$;

-- The writer or a site manager. Replies go with it.
create or replace function public.talk_remove(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.talk_comments where id = p_id and (user_id = auth.uid() or public.is_site_manager(auth.uid()));
  if not found then raise exception 'not_allowed' using errcode = '42501'; end if;
end $$;

-- Three different members hide a comment until a manager looks at it.
create or replace function public.talk_report(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.talk_comments;
begin
  select * into c from public.talk_comments where id = p_id for update;
  if not found or not talk.active() or c.user_id = auth.uid() or not talk.visible(c) or coalesce(talk.reached(c.type, c.work), -1) < c.number then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  insert into public.talk_reports (comment_id, user_id) values (p_id, auth.uid()) on conflict do nothing;
  if (select count(*) from public.talk_reports where comment_id = p_id) >= 3 then
    update public.talk_comments set hidden = true where id = p_id;
  end if;
end $$;

revoke all on all functions in schema talk from public;
revoke all on function public.talk_counts(text, text), public.talk_list(text, text, numeric), public.talk_add(text, text, numeric, text, uuid),
  public.talk_like(uuid, boolean), public.talk_remove(uuid), public.talk_report(uuid) from public, anon;
grant execute on function public.talk_counts(text, text), public.talk_list(text, text, numeric), public.talk_add(text, text, numeric, text, uuid),
  public.talk_like(uuid, boolean), public.talk_remove(uuid), public.talk_report(uuid) to authenticated;

notify pgrst, 'reload schema';
