begin;
select plan(4);

insert into auth.users (id, email) values ('a5000000-0000-4000-8000-000000000001', 'hold@test.local');
set local role authenticated;
set local request.jwt.claims = '{"sub":"a5000000-0000-4000-8000-000000000001","role":"authenticated"}';

insert into public.plans (id, block_start) values ('c5000000-0000-4000-8000-000000000001', '2026-12-21');
insert into public.plan_sessions (id, plan_id, name, weekday, position)
  values ('d5000000-0000-4000-8000-000000000001', 'c5000000-0000-4000-8000-000000000001', 'Pull', 2, 0);

select lives_ok($$ insert into public.plan_exercises (session_id, position, exercise_id, sets_by_phase, rep_min, rep_max)
  values ('d5000000-0000-4000-8000-000000000001', 0, 'dead_hang', '{2,2,3,3}', 45, 90) $$, 'a 45–90 s dead hang fits');
select lives_ok($$ insert into public.plan_exercises (session_id, position, exercise_id, sets_by_phase, rep_min, rep_max)
  values ('d5000000-0000-4000-8000-000000000001', 1, 'weighted_pull_up', '{3,3,3,3}', 5, 60) $$, 'up to 60 reps fits, as the routine screen allows');
select throws_ok($$ insert into public.plan_exercises (session_id, position, exercise_id, sets_by_phase, rep_min, rep_max)
  values ('d5000000-0000-4000-8000-000000000001', 2, 'dead_hang', '{2,2,3,3}', 30, 181) $$, '23514', null, 'over 3 minutes is refused');
select throws_ok($$ insert into public.plan_exercises (session_id, position, exercise_id, sets_by_phase, rep_min, rep_max)
  values ('d5000000-0000-4000-8000-000000000001', 3, 'dead_hang', '{2,2,3,3}', 60, 30) $$, '23514', null, 'max below min is refused');

select * from finish();
rollback;
