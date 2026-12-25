-- The AI social accounts are gone, with everything they wrote.
--
-- Their ids are fixed (00000000-0000-4a1a-8000-00000000000N) and their mail
-- ends in @ai.invalid, so both the content and the accounts can be removed
-- without guessing. Their posts, reels, comments and likes go with the
-- accounts: the rows below delete the content first, then the profile, then the
-- sign-in record, so no orphan is left behind.
-- Safe to run more than once.

do $$
declare ids uuid[];
begin
  select coalesce(array_agg(id), '{}') into ids
  from auth.users
  where email like 'crew-%@ai.invalid'
     or id::text like '00000000-0000-4a1a-8000-00000000000%';

  if array_length(ids, 1) is null then
    raise notice 'no crew accounts left';
  else
    delete from public.social_posts where author_id = any(ids);
    delete from public.social_comments where user_id = any(ids);
    delete from public.social_likes where user_id = any(ids);
    delete from public.social_views where user_id = any(ids);
    delete from public.social_follows where follower_id = any(ids) or followee_id = any(ids);
    delete from public.social_profiles where user_id = any(ids);
    delete from public.profiles where id = any(ids);
    delete from auth.users where id = any(ids);
    raise notice 'removed % crew accounts', array_length(ids, 1);
  end if;
end $$;

drop table if exists public.social_crew_read;
drop table if exists public.social_crew_log;
drop table if exists public.social_crew_state;
drop table if exists public.social_crew;
