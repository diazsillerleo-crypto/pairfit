begin;
select plan(12);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'a1@test.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'b1@test.local');

-- B's data, created as service role.
insert into public.training_setups (id, user_id, kind) values
  ('10000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1', 'home_speediance');
insert into public.user_equipment (user_id, setup_id, equipment_id, unit, load_mode, min_load, step)
  values ('00000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-0000000000b1', 'speediance_gym_monster', 'lb', 'per_arm', 8, 1);
insert into public.body_metrics (user_id, weight_kg) values ('00000000-0000-0000-0000-0000000000b1', 60);
insert into public.baseline_routines (user_id, body) values ('00000000-0000-0000-0000-0000000000b1', '{"days":[]}');

-- Act as A.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);

select is((select count(*)::int from public.training_setups), 0, 'A cannot see B''s setups');
select is((select count(*)::int from public.user_equipment), 0, 'A cannot see B''s equipment');
select is((select count(*)::int from public.body_metrics), 0, 'A cannot see B''s weight');
select is((select count(*)::int from public.baseline_routines), 0, 'A cannot see B''s routine');

insert into public.training_setups (id, kind) values ('10000000-0000-0000-0000-0000000000a1', 'commercial_gym');
select is((select count(*)::int from public.training_setups), 1, 'A can create a setup');

select throws_ok(
  $$ insert into public.user_equipment (setup_id, equipment_id) values ('10000000-0000-0000-0000-0000000000b1', 'barbell') $$,
  '23503', null, 'A cannot add equipment to B''s setup'
);
select lives_ok(
  $$ insert into public.user_equipment (setup_id, equipment_id, unit, load_mode, min_load, step) values ('10000000-0000-0000-0000-0000000000a1', 'barbell', 'kg', 'total', 20, 2.5) $$,
  'A can add equipment to their own setup'
);
select throws_ok(
  $$ insert into public.body_metrics (user_id, weight_kg) values ('00000000-0000-0000-0000-0000000000b1', 70) $$,
  '42501', null, 'A cannot write B''s weight'
);

-- BMI guardrail: A is 165 cm, 48 kg → BMI 17.6.
update public.profiles set height_cm = 165 where id = '00000000-0000-0000-0000-0000000000a1';
insert into public.body_metrics (weight_kg) values (48);
select throws_ok(
  $$ update public.profiles set goal = 'fat_loss' where id = '00000000-0000-0000-0000-0000000000a1' $$,
  '23514', 'fat_loss_blocked_low_bmi', 'fat loss blocked when BMI < 18.5'
);

-- Normal BMI: allowed; then a low weight resets the goal.
update public.body_metrics set weight_kg = 60 where user_id = '00000000-0000-0000-0000-0000000000a1';
select lives_ok(
  $$ update public.profiles set goal = 'fat_loss' where id = '00000000-0000-0000-0000-0000000000a1' $$,
  'fat loss allowed at a normal BMI'
);
insert into public.body_metrics (measured_on, weight_kg) values (current_date + 1, 49);
select is((select goal from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'), 'maintenance',
  'logging a low weight switches fat loss to maintenance');

select throws_ok(
  $$ update public.profiles set training_weekdays = '{1,9}' where id = '00000000-0000-0000-0000-0000000000a1' $$,
  '23514', null, 'weekday values must be 0–6'
);

select * from finish();
rollback;
