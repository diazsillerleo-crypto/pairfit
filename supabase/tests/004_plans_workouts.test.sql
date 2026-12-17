begin;
select plan(10);

-- Two users.
insert into auth.users (id, email) values
  ('a0000000-0000-4000-8000-000000000001', 'a@test.local'),
  ('b0000000-0000-4000-8000-000000000002', 'b@test.local');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated"}';

insert into public.plans (id, block_start) values ('c0000000-0000-4000-8000-000000000001', '2026-12-14');
select lives_ok($$ insert into public.plan_sessions (id, plan_id, name, weekday, position)
  values ('d0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', 'Lower A', 1, 0) $$, 'A adds a session to her plan');
select throws_ok($$ insert into public.plans (block_start) values ('2026-12-21') $$, '23505', null, 'only one active plan per person');
select lives_ok($$ insert into public.workouts (id, local_date, started_at, plan_session_id)
  values ('e0000000-0000-4000-8000-000000000001', '2026-12-16', now(), 'd0000000-0000-4000-8000-000000000001') $$, 'A logs a workout');
select lives_ok($$ insert into public.workout_sets (id, workout_id, exercise_id, set_index, load_kg, reps, rir)
  values ('f0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'cable_goblet_squat', 0, 9.07, 10, 3) $$, 'A logs a set');
select lives_ok($$ insert into public.workout_sets (id, workout_id, exercise_id, set_index, load_kg, reps, rir)
  values ('f0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'cable_goblet_squat', 0, 9.07, 11, 3)
  on conflict (id) do update set reps = excluded.reps $$, 'sending the same set again is an idempotent upsert');
select throws_ok($$ insert into public.workout_sets (id, workout_id, exercise_id, set_index, reps, rir)
  values (gen_random_uuid(), 'e0000000-0000-4000-8000-000000000001', 'x', 0, 10, 9) $$, '23514', null, 'RIR must be 0–5');

set local request.jwt.claims = '{"sub":"b0000000-0000-4000-8000-000000000002","role":"authenticated"}';
select is((select count(*) from public.workouts)::int, 0, 'B cannot see A''s workouts');
select is((select count(*) from public.workout_sets)::int, 0, 'B cannot see A''s sets');
select throws_ok($$ insert into public.workout_sets (id, workout_id, user_id, exercise_id, set_index, reps)
  values (gen_random_uuid(), 'e0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000002', 'x', 1, 10) $$,
  '23503', null, 'B cannot attach a set to A''s workout');

reset role;
select ok(not has_table_privilege('anon', 'public.workouts', 'select'), 'signed-out visitors cannot read workouts');

select * from finish();
rollback;
