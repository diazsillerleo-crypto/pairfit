-- New Supabase projects need explicit grants for the Data API (Oct 2026 change).
begin;
select plan(13);

select ok(has_table_privilege('authenticated', 'public.profiles', 'select'), 'authenticated can read profiles');
select ok(has_table_privilege('authenticated', 'public.profiles', 'update'), 'authenticated can update profiles');
select ok(not has_table_privilege('authenticated', 'public.profiles', 'delete'), 'authenticated cannot delete profiles');

select ok(has_table_privilege('authenticated', 'public.' || t, 'select,insert,update,delete'), 'authenticated has full access to ' || t)
from unnest(array['body_metrics', 'training_setups', 'user_equipment', 'user_exercises', 'baseline_routines']) as t;

select ok(not has_table_privilege('anon', 'public.' || t, 'select'), 'anon cannot read ' || t)
from unnest(array['profiles', 'body_metrics', 'training_setups', 'user_equipment', 'user_exercises']) as t;

select * from finish();
rollback;
