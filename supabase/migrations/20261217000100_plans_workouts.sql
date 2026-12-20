-- M3: plans (starter plan from rules; Claude plans arrive in M6), workout log, PRs, streak stats.
-- Partner read access is added with pairing in M4. Everything here is owner-only for now.

------------------------------------------------------------------ plans
create table public.plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  version int not null default 1,
  status text not null default 'active' check (status in ('draft', 'active', 'archived')),
  source text not null default 'rules' check (source in ('ai', 'rules')),
  basis text not null default 'template' check (basis in ('template', 'routine', 'generated')),
  block_start date not null,
  rationale text,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  unique (id, user_id)
);
create unique index plans_one_active on public.plans (user_id) where status = 'active';
alter table public.plans enable row level security;
create policy "plans: owner all" on public.plans
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.plan_sessions (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null,
  user_id uuid not null default auth.uid(),
  name text not null check (char_length(name) between 1 and 40),
  weekday smallint not null check (weekday between 0 and 6),
  position smallint not null,
  foreign key (plan_id, user_id) references public.plans (id, user_id) on delete cascade,
  unique (id, user_id)
);
alter table public.plan_sessions enable row level security;
create policy "plan_sessions: owner all" on public.plan_sessions
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.plan_exercises (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  user_id uuid not null default auth.uid(),
  position smallint not null,
  exercise_id text not null,
  sets_by_phase smallint[] not null check (array_length(sets_by_phase, 1) = 4),
  rep_min smallint not null check (rep_min between 1 and 50),
  rep_max smallint not null check (rep_max between rep_min and 50),
  rest_s smallint not null default 90 check (rest_s between 15 and 600),
  start_load numeric(7, 2) check (start_load >= 0),
  foreign key (session_id, user_id) references public.plan_sessions (id, user_id) on delete cascade
);
alter table public.plan_exercises enable row level security;
create policy "plan_exercises: owner all" on public.plan_exercises
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

------------------------------------------------------------------ training log
-- Ids come from the phone so offline retries are idempotent upserts.
create table public.workouts (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  plan_session_id uuid references public.plan_sessions (id) on delete set null,
  session_name text not null default '' check (char_length(session_name) <= 40),
  local_date date not null,
  block_week smallint check (block_week between 1 and 12),
  started_at timestamptz not null,
  finished_at timestamptz,
  duration_s int check (duration_s >= 0),
  volume_kg numeric(10, 1) check (volume_kg >= 0),
  unique (id, user_id)
);
create index workouts_user_date on public.workouts (user_id, local_date desc);
alter table public.workouts enable row level security;
create policy "workouts: owner all" on public.workouts
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.workout_sets (
  id uuid primary key,
  workout_id uuid not null,
  user_id uuid not null default auth.uid(),
  exercise_id text not null,
  swapped_from text,
  set_index smallint not null check (set_index between 0 and 30),
  load_kg numeric(7, 3) check (load_kg >= 0 and load_kg <= 1000),
  reps smallint not null check (reps between 0 and 200),
  rir smallint check (rir between 0 and 5),
  logged_at timestamptz not null default now(),
  foreign key (workout_id, user_id) references public.workouts (id, user_id) on delete cascade
);
create index workout_sets_user_exercise on public.workout_sets (user_id, exercise_id, logged_at desc);
alter table public.workout_sets enable row level security;
create policy "workout_sets: owner all" on public.workout_sets
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.personal_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  exercise_id text not null,
  kind text not null check (kind in ('e1rm', 'reps')),
  value numeric(8, 1) not null,
  previous numeric(8, 1) not null,
  load_kg numeric(7, 3),
  reps smallint not null,
  workout_id uuid not null,
  achieved_at timestamptz not null default now(),
  foreign key (workout_id, user_id) references public.workouts (id, user_id) on delete cascade,
  unique (user_id, exercise_id, kind, workout_id)
);
alter table public.personal_records enable row level security;
create policy "personal_records: owner all" on public.personal_records
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Streaks are computed in the app from workouts and planned days, then stored
-- here so the partner feed (M4) and reminders (M5) can read them.
create table public.user_stats (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  current_streak int not null default 0 check (current_streak >= 0),
  best_streak int not null default 0 check (best_streak >= 0),
  updated_at timestamptz not null default now()
);
alter table public.user_stats enable row level security;
create policy "user_stats: owner all" on public.user_stats
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

------------------------------------------------------------------ Data API access
-- New Supabase projects don't grant table access automatically (Oct 2026).
revoke all on public.plans, public.plan_sessions, public.plan_exercises, public.workouts,
  public.workout_sets, public.personal_records, public.user_stats from anon;
grant select, insert, update, delete on public.plans, public.plan_sessions, public.plan_exercises,
  public.workouts, public.workout_sets, public.personal_records, public.user_stats to authenticated;
