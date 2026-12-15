-- M2: coaching profile, body metrics, training setups, equipment, custom exercises, baseline routine.

------------------------------------------------------------------ profiles
alter table public.profiles
  add column sex text check (sex in ('female', 'male')),
  add column birth_date date check (birth_date between date '1920-01-01' and date '2015-12-31'),
  add column height_cm numeric(5, 1) check (height_cm between 100 and 250),
  add column experience text check (experience in ('none', 'lt1', '1to3', '3plus')),
  add column activity_level text check (activity_level in ('sedentary', 'light', 'moderate', 'very', 'extra')),
  add column injuries text not null default '' check (char_length(injuries) <= 1000),
  add column training_weekdays smallint[] not null default '{}'
    check (training_weekdays <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]),
  add column max_sessions smallint check (max_sessions between 1 and 7),
  add column session_minutes smallint check (session_minutes between 20 and 150),
  add column goal text check (goal in ('muscle_gain', 'maintenance', 'fat_loss')),
  add column focus text[] not null default '{}' check (cardinality(focus) <= 6),
  add column priority_muscles text[] not null default '{}' check (cardinality(priority_muscles) <= 3),
  add column diet_pattern text check (diet_pattern in ('omnivore', 'vegetarian', 'vegan', 'pescatarian', 'other')),
  add column diet_restrictions text[] not null default '{}' check (cardinality(diet_restrictions) <= 20),
  add column diet_notes text not null default '' check (char_length(diet_notes) <= 500),
  add column works_with_clinician boolean not null default false,
  add column dietitian_kcal integer check (dietitian_kcal between 800 and 6000),
  add column onboarding_step smallint not null default 0,
  add column onboarded_at timestamptz;

------------------------------------------------------------------ body metrics (private; partner sharing comes in M4)
create table public.body_metrics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  measured_on date not null default current_date,
  weight_kg numeric(5, 2) check (weight_kg between 25 and 350),
  waist_cm numeric(5, 1) check (waist_cm between 30 and 250),
  hip_cm numeric(5, 1) check (hip_cm between 30 and 250),
  created_at timestamptz not null default now(),
  unique (user_id, measured_on)
);
create index body_metrics_user_date on public.body_metrics (user_id, measured_on desc);
alter table public.body_metrics enable row level security;
create policy "body_metrics: owner all" on public.body_metrics
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

------------------------------------------------------------------ BMI guardrail (enforced in the database too)
create or replace function public.latest_bmi(p_user uuid)
returns numeric
language sql
stable
set search_path = ''
as $$
  select bm.weight_kg / ((p.height_cm / 100.0) ^ 2)
  from public.profiles p
  join lateral (
    select weight_kg from public.body_metrics
    where user_id = p.id and weight_kg is not null
    order by measured_on desc limit 1
  ) bm on true
  where p.id = p_user and p.height_cm is not null;
$$;

-- A fat-loss goal can't be saved while BMI is under 18.5.
create or replace function public.guard_profile_goal()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_bmi numeric;
begin
  if new.goal = 'fat_loss' then
    select bm.weight_kg / ((new.height_cm / 100.0) ^ 2) into v_bmi
    from public.body_metrics bm
    where bm.user_id = new.id and bm.weight_kg is not null
    order by bm.measured_on desc limit 1;
    if v_bmi is not null and v_bmi < 18.5 then
      raise exception 'fat_loss_blocked_low_bmi' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;
create trigger profiles_guard_goal before insert or update of goal, height_cm on public.profiles
  for each row execute function public.guard_profile_goal();

-- Logging a weight that puts BMI under 18.5 switches a fat-loss goal to maintenance.
create or replace function public.guard_weight_goal()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.latest_bmi(new.user_id) < 18.5 then
    update public.profiles set goal = 'maintenance' where id = new.user_id and goal = 'fat_loss';
  end if;
  return null;
end;
$$;
create trigger body_metrics_guard_goal after insert or update on public.body_metrics
  for each row execute function public.guard_weight_goal();

------------------------------------------------------------------ training setups and equipment
create table public.training_setups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('commercial_gym', 'home_speediance', 'home_other')),
  name text not null default '' check (char_length(name) <= 40),
  is_primary boolean not null default true,
  details jsonb not null default '{}'::jsonb,   -- answers from the setup interview
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create unique index training_setups_one_primary on public.training_setups (user_id) where is_primary;
alter table public.training_setups enable row level security;
create policy "training_setups: owner all" on public.training_setups
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create trigger training_setups_touch before update on public.training_setups
  for each row execute function public.touch_updated_at();

create table public.user_equipment (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  setup_id uuid not null,
  equipment_id text not null check (equipment_id ~ '^[a-z0-9_]{2,40}$'),
  unit text check (unit in ('kg', 'lb')),
  load_mode text check (load_mode in ('per_arm', 'total', 'per_dumbbell', 'bodyweight')),
  min_load numeric(6, 2) check (min_load >= 0),
  step numeric(5, 2) check (step > 0),
  max_load numeric(6, 2) check (max_load > 0),
  details jsonb not null default '{}'::jsonb,
  unique (setup_id, equipment_id),
  -- the setup must belong to the same user
  foreign key (setup_id, user_id) references public.training_setups (id, user_id) on delete cascade,
  check (max_load is null or min_load is null or max_load >= min_load)
);
alter table public.user_equipment enable row level security;
create policy "user_equipment: owner all" on public.user_equipment
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

------------------------------------------------------------------ custom exercises (for anything not in the library)
create table public.user_exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 60),
  equipment_id text,
  compound boolean not null default false,
  pattern text not null default 'other',
  muscles jsonb not null check (jsonb_typeof(muscles) = 'object'),
  created_at timestamptz not null default now()
);
alter table public.user_exercises enable row level security;
create policy "user_exercises: owner all" on public.user_exercises
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

------------------------------------------------------------------ baseline routine (what you already do)
create table public.baseline_routines (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  name text not null default 'My routine' check (char_length(name) <= 60),
  source text not null default 'manual' check (source in ('manual', 'pasted')),
  mode text not null default 'baseline' check (mode in ('baseline', 'keep_as_is')),
  body jsonb not null check (jsonb_typeof(body -> 'days') = 'array'),
  updated_at timestamptz not null default now()
);
alter table public.baseline_routines enable row level security;
create policy "baseline_routines: owner all" on public.baseline_routines
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create trigger baseline_routines_touch before update on public.baseline_routines
  for each row execute function public.touch_updated_at();
