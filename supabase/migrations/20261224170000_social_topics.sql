-- Hashtags, the most engaging posts, talks about a title, spoiler covers,
-- reactions to messages and editing them. Run after 20261224070000_social.sql.
-- Safe to run again; nothing is deleted.

alter table public.social_posts add column if not exists tags text[] not null default '{}';
alter table public.social_posts add column if not exists work_key text;
alter table public.social_posts add column if not exists spoiler boolean not null default false;
create index if not exists social_posts_tags_idx on public.social_posts using gin (tags);
create index if not exists social_posts_work_idx on public.social_posts (work_key, created_at desc) where work_key is not null;
alter table public.social_messages add column if not exists reactions jsonb not null default '{}'::jsonb; -- { member id: emoji }
alter table public.social_messages add column if not exists edited_at timestamptz;

-- #word in the text is a tag: Latin, Arabic, Japanese or Chinese letters, digits
-- and _, 2 to 40 long, not digits alone. src/lib/social/format.js reads them the same way.
create or replace function social.tags_in(body text) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(t), '{}') from (
    select t from (
      select lower(m[2]) as t, min(n) as n
        from regexp_matches(coalesce(body, ''), '(^|[^0-9A-Za-z_&/#\u00C0-\u024F\u0621-\u064A\u0660-\u0669\u0671-\u06D3])#([0-9A-Za-z_\u00C0-\u024F\u0621-\u064A\u0660-\u0669\u0671-\u06D3\u3040-\u30FF\u4E00-\u9FFF]{2,40})', 'g') with ordinality r(m, n)
       group by 1) a
     where t !~ '^[0-9_\u0660-\u0669]+$' order by n limit 10) b;
$$;
-- A film is the same title as its anime entry.
create or replace function social.work_key(w jsonb) returns text
language sql immutable set search_path = '' as $$
  select case when w is null then null else case w->>'type' when 'movie' then 'anime' else w->>'type' end || ':' || coalesce(w->>'source', '') || ':' || (w->>'id') end;
$$;
-- Runs after social_post_check, which has cleaned the work by then.
create or replace function social.label_post() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.tags := social.tags_in(new.body);
  new.work_key := social.work_key(new.work);
  return new;
end $$;
create or replace trigger social_post_label before insert on public.social_posts for each row execute function social.label_post();
update public.social_posts set tags = social.tags_in(body), work_key = social.work_key(work)
 where tags is distinct from social.tags_in(body) or work_key is distinct from social.work_key(work);
grant insert (spoiler) on public.social_posts to authenticated;

-- The AI accounts have ids of this shape; what they do never lifts a post.
create or replace function social.is_ai(u uuid) returns boolean
language sql immutable set search_path = '' as $$ select u::text like '00000000-0000-4a1a-8000-%' $$;
-- One like is a point and each person talking is two. The author does not count.
create or replace function social.heat(p uuid, author uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.social_likes where post_id = p and user_id <> author and not social.is_ai(user_id))
       + 2 * (select count(distinct user_id) from public.social_comments where post_id = p and user_id <> author and not social.is_ai(user_id));
$$;

-- Posts and reels under a tag, about a title, or everywhere, newest first or by
-- engagement within a day, a week or since the start (p_sort: new, day, week, all).
create or replace function public.social_browse(p_tag text default null, p_work text default null, p_sort text default 'new', p_skip integer default 0, p_limit integer default 12) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x.j order by x.heat desc, x.created_at desc, x.id), '[]'::jsonb) from (
    select t.id, t.created_at, t.heat, to_jsonb(t) - 'heat' || jsonb_build_object(
      'seen', exists (select 1 from public.social_views v where v.post_id = t.id and v.user_id = auth.uid()),
      'liked', exists (select 1 from public.social_likes l where l.post_id = t.id and l.user_id = auth.uid()),
      'author', jsonb_build_object('user_id', a.user_id, 'handle', a.handle, 'display_name', a.display_name, 'avatar_url', a.avatar_url,
        'i_follow', (select f.status from public.social_follows f where f.follower_id = auth.uid() and f.followee_id = a.user_id))) as j
      from (select s.*, case when p_sort in ('day', 'week', 'all') then social.heat(s.id, s.author_id) else 0 end as heat
              from public.social_posts s
             where s.kind <> 'story'
               and (p_tag is null or s.tags @> array[lower(p_tag)])
               and (p_work is null or s.work_key = p_work)
               and s.created_at > case p_sort when 'day' then now() - interval '1 day' when 'week' then now() - interval '7 days' else '-infinity'::timestamptz end) t
      join public.social_profiles a on a.user_id = t.author_id
     where social.member() and social.can_view(t.author_id)
       and (t.heat > 0 or p_sort = 'new' or p_tag is not null or p_work is not null)
     order by t.heat desc, t.created_at desc, t.id
     offset least(greatest(coalesce(p_skip, 0), 0), 2000) limit least(greatest(coalesce(p_limit, 12), 1), 30)) x;
$$;

-- What members talk about: tags of the last 30 days by how many people used
-- them, and titles by how many posts and answers they have.
create or replace function public.social_trends() returns jsonb
language sql stable security definer set search_path = '' as $$
  with seen as materialized (
    select s.id, s.author_id, s.tags, s.work_key, s.work, s.comments, s.created_at from public.social_posts s
     where social.member() and s.kind <> 'story' and s.created_at > now() - interval '30 days'
       and (s.work_key is not null or s.tags <> '{}') and social.can_view(s.author_id)
     order by s.created_at desc limit 1000)
  select jsonb_build_object(
    'tags', coalesce((select jsonb_agg(jsonb_build_object('tag', t, 'posts', n) order by people desc, n desc, t) from (
       select t, count(*) as n, count(distinct author_id) as people from seen, unnest(tags) t group by t order by people desc, n desc, t limit 12) a), '[]'::jsonb),
    'works', coalesce((select jsonb_agg(jsonb_build_object('key', work_key, 'work', work, 'posts', n, 'comments', c, 'last_at', last_at) order by n + c desc, last_at desc) from (
       select work_key, (array_agg(work order by created_at desc))[1] as work, count(*) as n, sum(comments) as c, max(created_at) as last_at
         from seen where work_key is not null group by work_key order by count(*) + sum(comments) desc, max(created_at) desc limit 30) b), '[]'::jsonb));
$$;

-- One emoji from each person; null takes it back.
create or replace function public.social_react(p_id uuid, p_emoji text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); m public.social_messages; u uuid;
begin
  if p_emoji is not null and p_emoji not in ('❤️', '😂', '🔥', '😮', '😢', '👍') then raise exception 'not_allowed' using errcode = '42501'; end if;
  select * into m from public.social_messages where id = p_id for update;
  if not found or m.kind = 'call' or m.deleted_at is not null or not social.can_read(m.chat_id, m.created_at) or not social.can_write(m.chat_id)
     or (select status from public.social_chats where id = m.chat_id) <> 'open' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.social_messages set reactions = case when p_emoji is null then reactions - me::text else reactions || jsonb_build_object(me::text, p_emoji) end
   where id = p_id returning * into m;
  for u in select * from social.people_in(m.chat_id) loop
    perform social.tell(u, 'reaction', jsonb_build_object('id', m.id, 'chat_id', m.chat_id, 'reactions', m.reactions, 'by', me, 'emoji', p_emoji));
  end loop;
end $$;

-- A text can be put right for an hour; it is marked as edited.
create or replace function public.social_edit(p_id uuid, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.social_messages; u uuid;
begin
  if btrim(coalesce(p_body, '')) = '' or char_length(p_body) > 4000 then raise exception 'empty' using errcode = '22023'; end if;
  update public.social_messages set body = p_body, edited_at = now()
   where id = p_id and sender_id = auth.uid() and kind = 'text' and deleted_at is null and created_at > now() - interval '1 hour' and social.can_write(chat_id)
   returning * into m;
  if not found then raise exception 'edit_late' using errcode = '42501'; end if;
  for u in select * from social.people_in(m.chat_id) loop
    perform social.tell(u, 'edited', jsonb_build_object('id', m.id, 'chat_id', m.chat_id, 'body', m.body, 'edited_at', m.edited_at));
  end loop;
end $$;

-- A call settled on one device stops ringing on the member's others.
create or replace function public.social_call_set(p_call uuid, p_action text, p_device text default null) returns public.social_calls
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); k public.social_calls;
begin
  select * into k from public.social_calls where id = p_call and me in (caller_id, callee_id) for update;
  if not found then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_action = 'accept' then
    if k.status <> 'ringing' or me <> k.callee_id or k.created_at < now() - interval '1 minute' then raise exception 'call_over' using errcode = '42501'; end if;
    update public.social_calls set status = 'active', answered_at = now() where id = p_call returning * into k;
    perform social.push(k.callee_id, k.caller_id, 'answered', '/social/chat/' || k.chat_id, 'call-' || k.id);
  elsif p_action = 'end' then
    if k.status not in ('ringing', 'active') then return k; end if;
    update public.social_calls set ended_at = now(),
           status = case when k.status = 'active' then 'ended' when me = k.callee_id then 'declined' else 'missed' end
     where id = p_call returning * into k;
    insert into public.social_messages (id, chat_id, sender_id, kind, media, created_at)
    values (gen_random_uuid(), k.chat_id, k.caller_id, 'call', jsonb_build_object('kind', k.kind, 'status', k.status,
      'secs', coalesce(extract(epoch from k.ended_at - k.answered_at)::int, 0)), clock_timestamp());
    if k.status = 'missed' then
      perform social.push(k.callee_id, k.caller_id, 'missed_call', '/social/chat/' || k.chat_id, 'call-' || k.id);
    elsif k.status = 'declined' then
      perform social.push(k.callee_id, k.caller_id, 'declined', '/social/chat/' || k.chat_id, 'call-' || k.id);
    end if;
  else
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  perform social.tell(k.caller_id, 'call_state', to_jsonb(k) || jsonb_build_object('device', p_device));
  perform social.tell(k.callee_id, 'call_state', to_jsonb(k) || jsonb_build_object('device', p_device));
  return k;
end $$;

-- Declining from the notification itself, without opening the app. Only the
-- `social` function may ask, after checking the notification's signature.
create or replace function public.social_call_decline(p_call uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare k public.social_calls;
begin
  select * into k from public.social_calls where id = p_call and status = 'ringing';
  if not found then return; end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', k.callee_id, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', k.callee_id::text, true);
  perform public.social_call_set(p_call, 'end', null);
end $$;
revoke all on function public.social_call_decline(uuid) from public, anon, authenticated;
grant execute on function public.social_call_decline(uuid) to service_role;

do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, n.nspname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where (n.nspname, p.proname) in (('social','tags_in'), ('social','work_key'), ('social','label_post'), ('social','is_ai'), ('social','heat'),
              ('public','social_browse'), ('public','social_trends'), ('public','social_react'), ('public','social_edit')) loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.nspname = 'public' then execute format('grant execute on function %s to authenticated', f.sig); end if;
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;
notify pgrst, 'reload schema';

select 'تم: الوسوم والنقاشات والتفاعلات جاهزة' as result;
