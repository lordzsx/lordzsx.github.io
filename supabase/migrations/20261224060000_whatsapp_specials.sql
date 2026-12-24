-- Special posts for the WhatsApp channel (season calendars, farewells, ...):
-- a slug so nothing is posted twice, and a time after which it is pointless.
alter table public.whatsapp_posts add column if not exists slug text;
alter table public.whatsapp_posts add column if not exists expires_at timestamptz;
create unique index if not exists whatsapp_posts_slug_key on public.whatsapp_posts (slug);
alter table public.whatsapp_posts drop constraint if exists whatsapp_posts_kind_check;
alter table public.whatsapp_posts add constraint whatsapp_posts_kind_check check (kind in ('news', 'announcement', 'special'));
