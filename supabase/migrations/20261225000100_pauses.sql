-- Breaks you take on purpose (holiday, illness, gym closed). Paused days don't
-- count for the streak, the plan week or reminders. end_date is the last
-- paused day; null while the pause is on.
create table public.pauses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  start_date date not null,
  end_date date,
  created_at timestamptz not null default now(),
  constraint pauses_order check (end_date is null or end_date >= start_date)
);
create index pauses_user on public.pauses (user_id, start_date);
-- At most one pause on at a time.
create unique index pauses_one_open on public.pauses (user_id) where end_date is null;

alter table public.pauses enable row level security;
create policy "pauses: owner all" on public.pauses
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- New Supabase projects grant nothing automatically.
revoke all on public.pauses from anon, authenticated, service_role;
grant select, insert, update, delete on public.pauses to authenticated;
-- The cron tick reads pauses to skip reminders and keep streaks right.
grant select on public.pauses to service_role;
