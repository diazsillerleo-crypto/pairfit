-- Gyms show weights in lb, and lb is now the app's default for gym equipment.
-- People who set up a commercial gym before that change got kg on every item.
-- Switch those items to lb: untouched kg defaults become the lb defaults, and
-- numbers someone typed themselves are converted (rounded to 0.5 lb).
-- Logged sets are stored in kg, so history is unaffected.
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
