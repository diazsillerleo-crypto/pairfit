-- M5: web push subscriptions, notification settings, a send log (dedupe, nudge
-- once a day, quiet-hours queue) and the 15-minute Supabase Cron tick.

------------------------------------------------------------------ settings
alter table public.profiles
  add column reminders_on boolean not null default true,
  add column reminder_time time not null default '18:00',
  add column partner_pushes_on boolean not null default true,
  add column nudges_muted boolean not null default false,
  add column quiet_start time not null default '22:00',
  add column quiet_end time not null default '07:00';

------------------------------------------------------------------ push subscriptions
-- One row per phone. Written by the server (service role) after the user taps
-- "Enable notifications"; the owner can see and remove their own devices.
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://'),
  p256dh text not null,
  auth text not null,
  device_label text not null default '' check (char_length(device_label) <= 80),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  last_success_at timestamptz
);
create index push_subscriptions_user on public.push_subscriptions (user_id) where active;
alter table public.push_subscriptions enable row level security;
create policy "push_subscriptions: owner can read" on public.push_subscriptions
  for select to authenticated using (user_id = (select auth.uid()));
create policy "push_subscriptions: owner can delete" on public.push_subscriptions
  for delete to authenticated using (user_id = (select auth.uid()));

------------------------------------------------------------------ notification log
-- Every push goes through here first. The unique dedupe_key makes each send
-- happen once (a reminder per day, a nudge per sender per day, a push per feed
-- event). Rows with sent_at null and send_after in the future are waiting for
-- the recipient's quiet hours to end; the cron tick sends them.
create table public.notification_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('partner_event', 'reaction', 'comment', 'nudge', 'reminder', 'missed_day', 'weekly', 'test')),
  dedupe_key text not null unique check (char_length(dedupe_key) <= 200),
  title text not null check (char_length(title) <= 120),
  body text not null default '' check (char_length(body) <= 300),
  url text not null default '/today' check (url ~ '^/'),
  send_after timestamptz not null default now(),
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index notification_log_waiting on public.notification_log (send_after) where sent_at is null;
alter table public.notification_log enable row level security;
-- No policies: service role only (the server reads and writes it).

------------------------------------------------------------------ Data API access
-- New Supabase projects don't grant table access automatically (Oct 2026).
revoke all on public.push_subscriptions, public.notification_log from anon, authenticated;
grant select, delete on public.push_subscriptions to authenticated;
grant select, insert, update, delete on public.push_subscriptions, public.notification_log to service_role;
-- The server's push and cron code (service role) reads these. New projects
-- don't grant the service role either, so say it explicitly.
grant select on public.profiles, public.plans, public.plan_sessions, public.workouts, public.pair_members,
  public.share_settings, public.feed_events, public.user_stats to service_role;
grant insert, update on public.user_stats to service_role; -- the tick keeps streaks current after missed days

------------------------------------------------------------------ nudge
-- The partner's "Nudge" button: at most once per sender per day (their own
-- local day). Returns false if already nudged today. The push itself is sent
-- by the server right after.
create or replace function public.can_nudge_partner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.my_partner_id() is not null
    and not exists (
      select 1 from public.notification_log l
      where l.dedupe_key = 'nudge:' || (select auth.uid())::text || ':'
        || to_char(now() at time zone coalesce((select p.timezone from public.profiles p where p.id = (select auth.uid())), 'America/Monterrey'), 'YYYY-MM-DD')
    );
$$;
revoke execute on function public.can_nudge_partner() from public, anon;
grant execute on function public.can_nudge_partner() to authenticated;

------------------------------------------------------------------ cron tick
-- Every 15 minutes the database calls the app's /api/cron/tick with a secret.
-- The app URL and the secret live in Supabase Vault (set once in the SQL
-- editor, see README), never in this file. Until both exist, the tick does
-- nothing.
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

create or replace function public.pairfit_cron_tick()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  app_url text;
  secret text;
begin
  select decrypted_secret into app_url from vault.decrypted_secrets where name = 'pairfit_app_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'pairfit_cron_secret';
  if app_url is null or secret is null then
    return null;
  end if;
  return net.http_post(
    url := rtrim(app_url, '/') || '/api/cron/tick',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || secret),
    body := jsonb_build_object('at', now()),
    timeout_milliseconds := 20000
  );
end;
$$;
revoke execute on function public.pairfit_cron_tick() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'pairfit-tick') then
    perform cron.unschedule('pairfit-tick');
  end if;
  perform cron.schedule('pairfit-tick', '*/15 * * * *', 'select public.pairfit_cron_tick()');
end;
$$;
