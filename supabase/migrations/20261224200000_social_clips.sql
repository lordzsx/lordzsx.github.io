-- Long reels, videos (sent files or YouTube links), names for sounds, saving,
-- and searching clips. Run after 20261224170000_social_topics.sql.
-- Safe to run again; nothing is deleted.

alter table public.social_posts drop constraint if exists social_posts_kind_check;
alter table public.social_posts add constraint social_posts_kind_check check (kind in ('post', 'reel', 'story', 'video'));
alter table public.social_posts add column if not exists title text not null default '' check (char_length(title) <= 100);
alter table public.social_posts add column if not exists sound text not null default '' check (char_length(sound) <= 80);
alter table public.social_posts add column if not exists can_save boolean not null default true; -- does its author offer the file?
create index if not exists social_posts_sound_idx on public.social_posts (lower(sound), created_at desc) where sound <> '';
grant insert (title, sound, can_save) on public.social_posts to authenticated;

create or replace function social.before_post() returns trigger
language plpgsql security definer set search_path = '' as $$
declare m jsonb;
begin
  new.title := btrim(regexp_replace(new.title, '\s+', ' ', 'g'));
  new.sound := btrim(regexp_replace(new.sound, '\s+', ' ', 'g'));
  if jsonb_typeof(new.media) <> 'array' or jsonb_array_length(new.media) > 4 or length(new.media::text) > 4000 then
    raise exception 'bad_media' using errcode = '22023';
  end if;
  for m in select * from jsonb_array_elements(new.media) loop
    if m->>'type' = 'youtube' then
      if new.kind <> 'video' or coalesce(m->>'id', '') !~ '^[A-Za-z0-9_-]{11}$' or m - 'type' - 'id' <> '{}'::jsonb then
        raise exception 'bad_media' using errcode = '22023';
      end if;
    elsif coalesce(m->>'path', '') not like 'post/' || new.author_id || '/%'
       or (m ? 'poster' and m->>'poster' not like 'post/' || new.author_id || '/%') then
      raise exception 'bad_media' using errcode = '22023';
    end if;
  end loop;
  new.work := social.clean_work(new.work);
  if new.kind in ('reel', 'story', 'video') and jsonb_array_length(new.media) <> 1 then raise exception 'bad_media' using errcode = '22023'; end if;
  if new.kind = 'video' and (new.title = '' or coalesce(new.media->0->>'type', '') not in ('video', 'youtube')) then raise exception 'bad_media' using errcode = '22023'; end if;
  if btrim(new.body) = '' and jsonb_array_length(new.media) = 0 and new.work is null then raise exception 'empty' using errcode = '22023'; end if;
  if (select count(*) from public.social_posts where author_id = new.author_id and created_at > now() - interval '1 day') >= 30 then
    raise exception 'too_fast' using errcode = '54000';
  end if;
  return new;
end $$;

-- What a member saved for later. Only they can see it.
create table if not exists public.social_saves (
  post_id    uuid not null references public.social_posts(id) on delete cascade,
  user_id    uuid not null default auth.uid() references public.social_profiles(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index if not exists social_saves_user_idx on public.social_saves (user_id, created_at desc);
alter table public.social_saves enable row level security;
revoke all on public.social_saves from anon, authenticated;
grant select, delete on public.social_saves to authenticated;
grant insert (post_id) on public.social_saves to authenticated;
drop policy if exists social_saves_read on public.social_saves;
drop policy if exists social_saves_add on public.social_saves;
drop policy if exists social_saves_drop on public.social_saves;
create policy social_saves_read on public.social_saves for select to authenticated using (user_id = (select auth.uid()));
create policy social_saves_add on public.social_saves for insert to authenticated with check (user_id = (select auth.uid()) and social.can_view_post(post_id));
create policy social_saves_drop on public.social_saves for delete to authenticated using (user_id = (select auth.uid()));

-- Clips by words in the title, text or sound name; or only by one sound's exact
-- name; or, with p_saved, the ones this member saved, latest saved first.
create or replace function public.social_clips(p_q text default null, p_sound text default null, p_saved boolean default false, p_kind text default null, p_skip integer default 0, p_limit integer default 12) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x.j order by x.at desc, x.id), '[]'::jsonb) from (
    select t.id, case when p_saved then s.created_at else t.created_at end as at, to_jsonb(t) || jsonb_build_object(
      'seen', exists (select 1 from public.social_views v where v.post_id = t.id and v.user_id = auth.uid()),
      'liked', exists (select 1 from public.social_likes l where l.post_id = t.id and l.user_id = auth.uid()),
      'author', jsonb_build_object('user_id', a.user_id, 'handle', a.handle, 'display_name', a.display_name, 'avatar_url', a.avatar_url,
        'i_follow', (select f.status from public.social_follows f where f.follower_id = auth.uid() and f.followee_id = a.user_id))) as j
      from public.social_posts t join public.social_profiles a on a.user_id = t.author_id
      left join public.social_saves s on s.post_id = t.id and s.user_id = auth.uid()
     where social.member() and social.can_view(t.author_id) and t.kind <> 'story'
       and (p_kind is null or t.kind = p_kind)
       and case when p_saved then s.post_id is not null
                when p_sound is not null then t.kind in ('reel', 'video') and p_sound <> '' and lower(t.sound) = lower(p_sound)
                else t.kind in ('reel', 'video') and char_length(btrim(coalesce(p_q, ''))) >= 2
                 and strpos(lower(t.title || ' ' || t.body || ' ' || t.sound), lower(btrim(p_q))) > 0 end
     order by at desc, t.id
     offset least(greatest(coalesce(p_skip, 0), 0), 2000) limit least(greatest(coalesce(p_limit, 12), 1), 30)) x;
$$;
-- Named sounds, the most used first.
create or replace function public.social_sounds(p_q text default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('sound', name, 'clips', n) order by n desc, last_at desc), '[]'::jsonb) from (
    select (array_agg(t.sound order by t.created_at))[1] as name, count(*) as n, max(t.created_at) as last_at from public.social_posts t
     where social.member() and t.sound <> '' and t.kind in ('reel', 'video') and social.can_view(t.author_id)
       and (coalesce(btrim(p_q), '') = '' or strpos(lower(t.sound), lower(btrim(p_q))) > 0)
     group by lower(t.sound) order by n desc, last_at desc limit 20) x;
$$;

-- A 20 minute clip is made to fit in 36 MB; a member has 200 MB in all, and the
-- whole free gigabyte is still never filled.
update storage.buckets set file_size_limit = 40 * 1024 * 1024 where id = 'social-media';
create or replace function social.member_limit() returns bigint language sql immutable set search_path = '' as $$ select 200::bigint * 1024 * 1024 $$;
create or replace function social.has_room() returns boolean
language sql stable security definer set search_path = '' as $$
  select social.used_bytes((select auth.uid())) < social.member_limit()
     and (select coalesce(sum((metadata->>'size')::bigint), 0) from storage.objects) < 950::bigint * 1024 * 1024;
$$;
create or replace function public.social_storage() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('used', social.used_bytes(auth.uid()), 'limit', social.member_limit(),
    'stale', coalesce((select jsonb_agg(o.name) from (
      select f.name from storage.objects f
       where f.bucket_id = 'social-media' and f.created_at < now() - interval '1 hour'
         and (f.name like 'post/' || auth.uid() || '/%' or f.name like 'chat/%/' || auth.uid() || '/%')
         and not exists (select 1 from public.social_posts t, jsonb_array_elements(t.media) m
                          where t.author_id = auth.uid() and f.name in (m->>'path', m->>'poster'))
         and not exists (select 1 from public.social_messages t where t.sender_id = auth.uid() and t.media is not null
                            and (t.expires_at is null or t.expires_at > now()) and f.name in (t.media->>'path', t.media->>'poster'))
       limit 100) o), '[]'::jsonb));
$$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, n.nspname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where (n.nspname, p.proname) in (('social','before_post'), ('social','member_limit'), ('social','has_room'),
              ('public','social_clips'), ('public','social_sounds'), ('public','social_storage')) loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.nspname = 'public' then execute format('grant execute on function %s to authenticated', f.sig); end if;
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;
notify pgrst, 'reload schema';

select 'تم: الفيديو والريلز الطويلة والأصوات والحفظ جاهزة' as result;
