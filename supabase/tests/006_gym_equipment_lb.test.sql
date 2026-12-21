begin;
select plan(6);
-- Re-run the migration's update against seeded rows (migrations already ran on an empty db).
insert into auth.users (id, email) values
  ('a6000000-0000-4000-8000-000000000001', 'gym@test.local'),
  ('a6000000-0000-4000-8000-000000000002', 'home@test.local');
insert into public.training_setups (id, user_id, kind, is_primary) values
  ('e6000000-0000-4000-8000-000000000001', 'a6000000-0000-4000-8000-000000000001', 'commercial_gym', true),
  ('e6000000-0000-4000-8000-000000000002', 'a6000000-0000-4000-8000-000000000002', 'home_other', true);
insert into public.user_equipment (user_id, setup_id, equipment_id, unit, load_mode, min_load, step, max_load) values
  ('a6000000-0000-4000-8000-000000000001', 'e6000000-0000-4000-8000-000000000001', 'dumbbells', 'kg', 'per_dumbbell', 2, 2, null),
  ('a6000000-0000-4000-8000-000000000001', 'e6000000-0000-4000-8000-000000000001', 'barbell', 'kg', 'total', 15, 1.25, 150),
  ('a6000000-0000-4000-8000-000000000001', 'e6000000-0000-4000-8000-000000000001', 'flat_bench', null, null, null, null, null),
  ('a6000000-0000-4000-8000-000000000002', 'e6000000-0000-4000-8000-000000000002', 'dumbbells', 'kg', 'per_dumbbell', 2, 2, null);

-- Same statement as supabase/migrations/20261221000100_gym_equipment_lb.sql
with defaults (equipment_id, kg_min, kg_step, lb_min, lb_step) as (
  values
    ('barbell', 20, 2.5, 45, 5),
    ('ez_bar', 10, 2.5, 20, 5),
    ('dumbbells', 2, 2, 5, 5),
    ('kettlebells', 8, 4, 10, 5),
    ('cable_stack', 2.5, 2.5, 5, 5),
    ('lat_pulldown_machine', 5, 5, 10, 10),
    ('seated_row_machine', 5, 5, 10, 10),
    ('chest_press_machine', 5, 5, 10, 10),
    ('shoulder_press_machine', 5, 5, 10, 10),
    ('pec_deck', 5, 5, 10, 10),
    ('lateral_raise_machine', 5, 2.5, 5, 5),
    ('leg_press', 0, 5, 0, 10),
    ('hack_squat', 0, 5, 0, 10),
    ('smith_machine', 0, 2.5, 0, 5),
    ('leg_extension_machine', 5, 5, 10, 10),
    ('leg_curl_machine', 5, 5, 10, 10),
    ('lying_leg_curl', 5, 5, 10, 10),
    ('hip_thrust_machine', 0, 5, 0, 10),
    ('hip_abduction_machine', 5, 5, 10, 10),
    ('hip_adduction_machine', 5, 5, 10, 10),
    ('calf_raise_machine', 5, 5, 10, 10),
    ('assisted_pullup', 5, 5, 10, 10),
    ('dip_belt', 0, 2.5, 0, 5)
)
update public.user_equipment ue
set
  unit = 'lb',
  min_load = case when ue.min_load = d.kg_min and ue.step = d.kg_step then d.lb_min
                  else round(ue.min_load / 0.45359237 * 2) / 2 end,
  step = case when ue.min_load = d.kg_min and ue.step = d.kg_step then d.lb_step
              when ue.step is null then null
              else greatest(0.5, round(ue.step / 0.45359237 * 2) / 2) end,
  max_load = round(ue.max_load / 0.45359237 * 2) / 2
from defaults d, public.training_setups ts
where d.equipment_id = ue.equipment_id
  and ts.id = ue.setup_id
  and ts.kind = 'commercial_gym'
  and ue.unit = 'kg';

select results_eq($$ select unit, min_load, step from public.user_equipment where equipment_id = 'dumbbells' and user_id = 'a6000000-0000-4000-8000-000000000001' $$,
  $$ values ('lb'::text, 5::numeric, 5::numeric) $$, 'untouched kg dumbbell defaults become lb defaults');
select results_eq($$ select unit, min_load, step, max_load from public.user_equipment where equipment_id = 'barbell' $$,
  $$ values ('lb'::text, 33::numeric, 3::numeric, 330.5::numeric) $$, 'own numbers are converted to lb');
select is((select unit from public.user_equipment where equipment_id = 'flat_bench'), null, 'unloaded items untouched');
select is((select step from public.user_equipment where equipment_id = 'flat_bench'), null, 'no step invented for unloaded items');
select is((select unit from public.user_equipment where user_id = 'a6000000-0000-4000-8000-000000000002'), 'kg', 'home setups keep their unit');
-- Second run must change nothing.
with defaults (equipment_id, kg_min, kg_step, lb_min, lb_step) as (
  values
    ('barbell', 20, 2.5, 45, 5),
    ('ez_bar', 10, 2.5, 20, 5),
    ('dumbbells', 2, 2, 5, 5),
    ('kettlebells', 8, 4, 10, 5),
    ('cable_stack', 2.5, 2.5, 5, 5),
    ('lat_pulldown_machine', 5, 5, 10, 10),
    ('seated_row_machine', 5, 5, 10, 10),
    ('chest_press_machine', 5, 5, 10, 10),
    ('shoulder_press_machine', 5, 5, 10, 10),
    ('pec_deck', 5, 5, 10, 10),
    ('lateral_raise_machine', 5, 2.5, 5, 5),
    ('leg_press', 0, 5, 0, 10),
    ('hack_squat', 0, 5, 0, 10),
    ('smith_machine', 0, 2.5, 0, 5),
    ('leg_extension_machine', 5, 5, 10, 10),
    ('leg_curl_machine', 5, 5, 10, 10),
    ('lying_leg_curl', 5, 5, 10, 10),
    ('hip_thrust_machine', 0, 5, 0, 10),
    ('hip_abduction_machine', 5, 5, 10, 10),
    ('hip_adduction_machine', 5, 5, 10, 10),
    ('calf_raise_machine', 5, 5, 10, 10),
    ('assisted_pullup', 5, 5, 10, 10),
    ('dip_belt', 0, 2.5, 0, 5)
)
update public.user_equipment ue
set
  unit = 'lb',
  min_load = case when ue.min_load = d.kg_min and ue.step = d.kg_step then d.lb_min
                  else round(ue.min_load / 0.45359237 * 2) / 2 end,
  step = case when ue.min_load = d.kg_min and ue.step = d.kg_step then d.lb_step
              when ue.step is null then null
              else greatest(0.5, round(ue.step / 0.45359237 * 2) / 2) end,
  max_load = round(ue.max_load / 0.45359237 * 2) / 2
from defaults d, public.training_setups ts
where d.equipment_id = ue.equipment_id
  and ts.id = ue.setup_id
  and ts.kind = 'commercial_gym'
  and ue.unit = 'kg';
select is((select min_load from public.user_equipment where equipment_id = 'barbell'), 33::numeric, 'running it twice changes nothing');
select * from finish();
rollback;
