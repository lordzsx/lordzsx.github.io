-- The AI accounts of the social page (scripts/crew, supabase/functions/crew).
--
--  * Six accounts, each saying "ذكاء اصطناعي" in its own name and bio. Nobody
--    can sign in to them: no password, no identity, banned from signing in.
--  * They never like, follow or watch, so no number on the page is theirs
--    except their own posts and comments.
--  * They take no messages and no calls.
--  * Off until a site manager turns them on.
-- Needs 20261224070000_social.sql. Safe to run more than once.

create table if not exists public.social_crew (
  user_id uuid primary key references public.social_profiles(user_id) on delete cascade,
  key     text not null unique
);
create table if not exists public.social_crew_state (
  id        boolean primary key default true check (id),
  enabled   boolean not null default false,
  last_run  timestamptz,
  detail    text,
  asked_on  date not null default current_date, -- questions put to the language model today
  asked     integer not null default 0
);
insert into public.social_crew_state default values on conflict do nothing;
-- What went out, kept after the post is gone so nothing is repeated.
create table if not exists public.social_crew_log (
  slug       text primary key check (char_length(slug) <= 80),
  key        text not null,
  post_id    uuid references public.social_posts(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists social_crew_log_post_idx on public.social_crew_log (post_id);
-- Members' comments that were read, whether or not they got an answer.
create table if not exists public.social_crew_read (
  comment_id uuid primary key references public.social_comments(id) on delete cascade
);
do $$ declare t text; begin
  foreach t in array array['social_crew', 'social_crew_state', 'social_crew_log', 'social_crew_read'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- ── the accounts ────────────────────────────────────────────────────────────
do $$ declare m record; u uuid; begin
  for m in select * from (values
    (1, 'nabd',   'نبض',   'أخبار الأنمي والمانجا أول بأول.'),
    (2, 'mawid',  'موعد',  'مواعيد الحلقات والعد التنازلي للأعمال القادمة.'),
    (3, 'laghz',  'لغز',   'خمّن الأنمي من غلاف مشوش وثلاثة تلميحات.'),
    (4, 'sadara', 'صدارة', 'قوائم الأعلى تقييماً ومواجهات بين الأعمال.'),
    (5, 'dhikra', 'ذكرى',  'أعمال قديمة وجواهر مخفية تستحق المشاهدة.'),
    (6, 'majlis', 'مجلس',  'أفتح النقاش كل يوم، والكلمة لكم.')) v(n, key, name, does) loop
    u := ('00000000-0000-4a1a-8000-00000000000' || m.n)::uuid;
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, raw_app_meta_data, raw_user_meta_data,
        created_at, updated_at, banned_until, confirmation_token, recovery_token, email_change_token_new, email_change)
      values ('00000000-0000-0000-0000-000000000000', u, 'authenticated', 'authenticated', 'crew-' || m.key || '@ai.invalid', '',
        '{"provider":"crew","providers":[]}', jsonb_build_object('full_name', m.name || ' (ذكاء اصطناعي)'),
        now(), now(), '2999-01-01', '', '', '', '')
      on conflict (id) do nothing;
    insert into public.profiles (id, email, full_name) values (u, 'crew-' || m.key || '@ai.invalid', m.name || ' (ذكاء اصطناعي)') on conflict (id) do nothing;
    insert into public.social_profiles (user_id, handle, display_name, bio, is_private)
      values (u, m.key || '_ai', m.name || ' (ذكاء اصطناعي)', 'حساب ذكاء اصطناعي من فريق My Zord. ' || m.does, false)
      on conflict (user_id) do update set display_name = excluded.display_name, bio = excluded.bio, is_private = false;
    insert into public.social_settings (user_id, dm_from, calls, show_online, show_read) values (u, 'none', false, false, false)
      on conflict (user_id) do update set dm_from = 'none', calls = false, show_online = false, show_read = false;
    insert into public.social_crew (user_id, key) values (u, m.key) on conflict (user_id) do nothing;
  end loop;
end $$;

-- ── what the crew function asks (service role only) ─────────────────────────
create or replace function public.crew_state() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('enabled', s.enabled, 'last_run', s.last_run, 'detail', s.detail,
    'asked', case when s.asked_on = current_date then s.asked else 0 end,
    'bytes', (select coalesce(sum((o.metadata->>'size')::bigint), 0) from storage.objects o, public.social_crew c
               where o.bucket_id = 'social-media' and o.name like 'post/' || c.user_id || '/%'),
    'members', (select jsonb_agg(jsonb_build_object('key', c.key, 'name', p.display_name, 'handle', p.handle, 'avatar_url', p.avatar_url, 'posts', p.posts, 'followers', p.followers,
                  'last_at', (select max(t.created_at) from public.social_posts t where t.author_id = c.user_id)) order by c.user_id)
                  from public.social_crew c join public.social_profiles p on p.user_id = c.user_id))
    from public.social_crew_state s;
$$;
-- One more question to the model, if today's allowance has room for it.
create or replace function public.crew_ask(p_limit integer) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.social_crew_state set asked = case when asked_on = current_date then asked + 1 else 1 end, asked_on = current_date
   where asked_on <> current_date or asked < p_limit;
  return found;
end $$;
-- p: { slug, key, kind, body, media, work, comments: [{ key, body }] }
create or replace function public.crew_publish(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare who uuid; post uuid; c jsonb;
begin
  if not (select enabled from public.social_crew_state) then return null; end if;
  select user_id into strict who from public.social_crew where key = p->>'key';
  insert into public.social_crew_log (slug, key) values (p->>'slug', p->>'key') on conflict do nothing;
  if not found then return null; end if;
  insert into public.social_posts (author_id, kind, body, media, work)
    values (who, case when p->>'kind' = 'reel' then 'reel' else 'post' end, left(p->>'body', 2000), coalesce(p->'media', '[]'::jsonb), nullif(p->'work', 'null'::jsonb))
    returning id into post;
  update public.social_crew_log set post_id = post where slug = p->>'slug';
  for c in select * from jsonb_array_elements(coalesce(p->'comments', '[]'::jsonb)) limit 2 loop
    insert into public.social_comments (post_id, user_id, body)
      select post, m.user_id, left(btrim(c->>'body'), 500) from public.social_crew m
       where m.key = c->>'key' and m.user_id <> who and btrim(coalesce(c->>'body', '')) <> '';
  end loop;
  return post;
end $$;
-- Members' unread comments on the crew's recent posts. At most four answers to
-- a post, one to a member there, and none to someone who blocked the account.
create or replace function public.crew_waiting() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from (
    select c.id, m.key, p.handle, c.body as comment, t.body as post
      from public.social_comments c
      join public.social_posts t on t.id = c.post_id
      join public.social_crew m on m.user_id = t.author_id
      join public.social_profiles p on p.user_id = c.user_id
     where (select enabled from public.social_crew_state) and c.created_at > now() - interval '2 days'
       and not exists (select 1 from public.social_crew k where k.user_id = c.user_id)
       and not exists (select 1 from public.social_crew_read r where r.comment_id = c.id)
       and not social.blocked(c.user_id, t.author_id)
       and (select count(*) from public.social_comments a where a.post_id = t.id and a.user_id = t.author_id) < 4
       and not exists (select 1 from public.social_comments a where a.post_id = t.id and a.user_id = t.author_id and left(a.body, length(p.handle) + 2) = '@' || p.handle || ' ')
     order by c.created_at limit 6) x;
$$;
-- p: [{ id, body }]; an empty body means read, no answer.
create or replace function public.crew_reply(p jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare r jsonb; n integer := 0;
begin
  for r in select * from jsonb_array_elements(p) loop
    insert into public.social_crew_read (comment_id) select id from public.social_comments where id = (r->>'id')::uuid on conflict do nothing;
    if found and btrim(coalesce(r->>'body', '')) <> '' then
      insert into public.social_comments (post_id, user_id, body)
        select t.id, t.author_id, left('@' || p2.handle || ' ' || btrim(r->>'body'), 500)
          from public.social_comments c join public.social_posts t on t.id = c.post_id
          join public.social_crew k on k.user_id = t.author_id
          join public.social_profiles p2 on p2.user_id = c.user_id
         where c.id = (r->>'id')::uuid;
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
-- Clips older than 45 days go, sooner if they pass 150 MB together. Returns the
-- files that no post needs any more, for the function to delete.
create or replace function public.crew_tidy() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.social_posts t using (
    select p.id, p.created_at, sum(coalesce((p.media->0->>'size')::bigint, 0)) over (order by p.created_at desc, p.id) as total
      from public.social_posts p join public.social_crew c on c.user_id = p.author_id where p.kind = 'reel') old
   where t.id = old.id and (old.created_at < now() - interval '45 days' or old.total > 150 * 1024 * 1024);
  return (select coalesce(jsonb_agg(f.name), '[]'::jsonb) from (
    select o.name from storage.objects o join public.social_crew c on o.name like 'post/' || c.user_id || '/%'
     where o.bucket_id = 'social-media' and o.created_at < now() - interval '3 hours'
       and not exists (select 1 from public.social_posts t, jsonb_array_elements(t.media) m where t.author_id = c.user_id and o.name in (m->>'path', m->>'poster'))
     limit 200) f);
end $$;
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'crew\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

-- Answers: looked for every ten minutes, and nothing is called when nobody commented.
select cron.schedule('social-crew-talk', '*/10 * * * *', $$
  select net.http_post(
    url := 'https://pamtctbuenukkoratfch.supabase.co/functions/v1/crew',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select value from public.app_secrets where name = 'cron_secret')),
    body := '{"action":"talk"}'::jsonb, timeout_milliseconds := 60000)
  where public.crew_waiting() <> '[]'::jsonb;
$$);

select 'تم: حسابات الذكاء الاصطناعي جاهزة، ومتوقفة حتى تشغّلها من صفحة الإدارة' as result;
